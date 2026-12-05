import { isResumeCode, parseSyncedProgress } from '@jic/shared';
import { cleanQuestion } from '@jic/shared/chat';
import { type Context, Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { streamSSE } from 'hono/streaming';
import type { ApiConfig } from './config';
import { answer } from './pipeline';
import type { ProgressRepository } from './progress/repository';
import type { ChatProvider } from './providers/provider';
import type { RateLimiter } from './rate-limit';

export const RESTING_MESSAGE = 'Dot is resting for a little while. Try again later!';

/** Resume-code sync (ADR 0018): where progress is kept, and separate limits for looking up and saving. */
export interface SyncDeps {
  readonly repository: ProgressRepository;
  /** Strict: looking up codes one after another is how someone would guess one. */
  readonly lookups: RateLimiter;
  readonly saves: RateLimiter;
}

/** The path as logged: a resume code is a key, so it never reaches a log line. */
export function loggedPath(path: string): string {
  return path.replace(/^\/api\/progress\/[^/]*/, '/api/progress/:code');
}

export interface AppDeps {
  readonly config: Pick<ApiConfig, 'allowedOrigin'>;
  readonly provider: ChatProvider;
  readonly limiter: RateLimiter;
  /** The caller's address, only ever used (hashed) for rate limits. */
  readonly clientAddress: (c: Context) => string;
  /** One line per request: method, path, status, time, provider. Never a question or an answer. */
  readonly log?: (line: string) => void;
  readonly firstWordTimeoutMs?: number;
  /** Resume-code sync. Without it, the progress routes do not exist. */
  readonly sync?: SyncDeps;
}

/**
 * The Ask Dot API (ADR 0012).
 * - POST /api/chat { question } streams Server-Sent Events: `data: {"text":…}` chunks, maybe a
 *   `data: {"link":…}`, then `event: done`. Too many requests: 429 with a kind message.
 * - GET /api/health says which provider answers.
 * - GET /api/progress/:code gives the progress saved under a resume code (404 when there is none);
 *   POST /api/progress/:code { finishedIds, lastLessonId } adds to it (204). Write-only: it never
 *   says what was saved, so looking up codes always goes through GET and its strict limit.
 */
export function createApp(deps: AppDeps): Hono {
  const { provider, limiter, clientAddress } = deps;
  const log = deps.log ?? ((line: string) => console.log(line));
  const app = new Hono();

  app.use(
    '/api/*',
    cors({
      origin: deps.config.allowedOrigin,
      allowMethods: ['GET', 'POST'],
      allowHeaders: ['Content-Type'],
    }),
  );
  app.use('*', async (c, next) => {
    const start = Date.now();
    await next();
    log(`${c.req.method} ${loggedPath(c.req.path)} ${c.res.status} ${Date.now() - start}ms ${provider.name}`);
  });

  app.get('/api/health', (c) => c.json({ ok: true, provider: provider.name }));

  if (deps.sync) addProgressRoutes(app, deps.sync, clientAddress);

  app.post('/api/chat', async (c) => {
    let question: unknown;
    try {
      question = ((await c.req.json()) as { question?: unknown } | null)?.question;
    } catch {
      question = undefined;
    }
    if (typeof question !== 'string' || !cleanQuestion(question)) {
      return c.json({ error: 'bad-request', message: 'Send { "question": "…" }.' }, 400);
    }

    const limit = limiter.take(clientAddress(c));
    if (!limit.ok) {
      c.header('Retry-After', String(limit.retryAfterSeconds));
      return c.json({ error: 'resting', message: RESTING_MESSAGE }, 429);
    }

    return streamSSE(
      c,
      async (stream) => {
        const controller = new AbortController();
        stream.onAbort(() => controller.abort());
        const options = {
          signal: controller.signal,
          firstWordTimeoutMs: deps.firstWordTimeoutMs,
          onFallback: (reason: string) => log(`fallback to canned answers: ${reason}`),
        };
        for await (const chunk of answer(question, provider, options)) {
          await stream.writeSSE({ data: JSON.stringify(chunk) });
        }
        await stream.writeSSE({ event: 'done', data: '' });
      },
      // Never log the error itself: it could contain the question. End the stream cleanly.
      async (_error, stream) => {
        await stream.writeSSE({ event: 'done', data: '' });
      },
    );
  });

  return app;
}

function addProgressRoutes(app: Hono, sync: SyncDeps, clientAddress: (c: Context) => string): void {
  const resting = (c: Context, retryAfterSeconds: number) => {
    c.header('Retry-After', String(retryAfterSeconds));
    return c.json({ error: 'resting', message: 'Too many tries. Wait a little and try again.' }, 429);
  };
  const badCode = (c: Context) =>
    c.json({ error: 'bad-request', message: 'A resume code looks like blue-fox-42.' }, 400);

  app.get('/api/progress/:code', (c) => {
    const code = c.req.param('code');
    if (!isResumeCode(code)) return badCode(c);
    const limit = sync.lookups.take(clientAddress(c));
    if (!limit.ok) return resting(c, limit.retryAfterSeconds);
    const progress = sync.repository.get(code);
    c.header('Cache-Control', 'no-store');
    return progress ? c.json(progress) : c.json({ error: 'not-found' }, 404);
  });

  app.post(
    '/api/progress/:code',
    bodyLimit({ maxSize: 4 * 1024, onError: (c) => c.json({ error: 'too-large' }, 413) }),
    async (c) => {
      const code = c.req.param('code');
      if (!isResumeCode(code)) return badCode(c);
      let body: unknown;
      try {
        body = await c.req.json();
      } catch {
        body = undefined;
      }
      const progress = parseSyncedProgress(body);
      // Empty progress is nothing worth keeping (and would only make a row for a guessed code).
      if (!progress || (progress.finishedIds.length === 0 && progress.lastLessonId === null)) {
        return c.json(
          { error: 'bad-request', message: 'Send { "finishedIds": [], "lastLessonId": null }.' },
          400,
        );
      }
      const limit = sync.saves.take(clientAddress(c));
      if (!limit.ok) return resting(c, limit.retryAfterSeconds);
      sync.repository.merge(code, progress);
      return c.body(null, 204);
    },
  );
}
