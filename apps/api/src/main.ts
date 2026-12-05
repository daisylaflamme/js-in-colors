// The Ask Dot API server (ADR 0012) and resume-code sync (ADR 0018). Run it with `npm run api` (reads apps/api/.env if present).
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { createApp } from './app';
import { readConfig } from './config';
import { DemoProvider } from './providers/demo';
import { availableModels, GroqProvider } from './providers/groq';
import type { ChatProvider } from './providers/provider';
import { SqliteProgressRepository } from './progress/sqlite-repository';
import { RateLimiter } from './rate-limit';

/** Codes nobody used for this long are forgotten at start-up (ADR 0018). */
const KEEP_PROGRESS_MS = 365 * 24 * 60 * 60 * 1000;

const config = readConfig(process.env);
const provider: ChatProvider =
  config.provider === 'groq' && config.groqApiKey
    ? new GroqProvider({ apiKey: config.groqApiKey, model: config.groqModel })
    : new DemoProvider();

if (config.progressDbPath !== ':memory:') mkdirSync(dirname(config.progressDbPath), { recursive: true });
const repository = new SqliteProgressRepository(config.progressDbPath);
const forgotten = repository.prune(Date.now() - KEEP_PROGRESS_MS);
if (forgotten > 0) console.log(`Forgot ${forgotten} resume codes unused for a year.`);

const app = createApp({
  config,
  provider,
  limiter: new RateLimiter(config),
  clientAddress: (c) => getConnInfo(c).remote.address ?? 'unknown',
  sync: {
    repository,
    lookups: new RateLimiter(config.syncLookups),
    saves: new RateLimiter(config.syncSaves),
    claims: new RateLimiter(config.syncClaims),
  },
});

// Say so loudly if the model can't be used: otherwise every answer quietly falls back to canned.
if (provider.name === 'groq' && config.groqApiKey) {
  void availableModels(config.groqApiKey).then((models) => {
    if (!models) console.warn('Could not list Groq models: check GROQ_API_KEY and the network.');
    else if (!models.includes(config.groqModel)) {
      console.warn(
        `GROQ_MODEL "${config.groqModel}" is not available to this key. Available: ${models.join(', ')}`,
      );
    }
  });
}

serve({ fetch: app.fetch, port: config.port }, (info) => {
  const how =
    provider.name === 'groq'
      ? `Groq (${config.groqModel})`
      : 'canned demo answers (set CHAT_PROVIDER=groq and GROQ_API_KEY for live AI)';
  console.log(`Ask Dot API on http://localhost:${info.port}, answering with ${how}.`);
  console.log(`Resume-code progress is kept in ${config.progressDbPath}.`);
});
