import { createApp, loggedPath } from '../app';
import { DemoProvider } from '../providers/demo';
import { RateLimiter } from '../rate-limit';
import { SqliteProgressRepository } from './sqlite-repository';

const ORIGIN = 'http://localhost:4200';

function setup(lookupsPerMinute = 5) {
  const lines: string[] = [];
  const repository = new SqliteProgressRepository(':memory:');
  const app = createApp({
    config: { allowedOrigin: ORIGIN },
    provider: new DemoProvider(0),
    limiter: new RateLimiter({ perMinute: 5, perDay: 30, dailyCap: 500 }),
    clientAddress: () => '203.0.113.7',
    log: (line) => lines.push(line),
    sync: {
      repository,
      lookups: new RateLimiter({ perMinute: lookupsPerMinute, perDay: 30, dailyCap: 500 }),
      saves: new RateLimiter({ perMinute: 30, perDay: 1000, dailyCap: 5000 }),
    },
  });
  const load = (code: string) => app.request(`/api/progress/${code}`, { headers: { Origin: ORIGIN } });
  const save = (code: string, body: unknown) =>
    app.request(`/api/progress/${code}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
  return { app, load, save, lines, repository };
}

describe('the progress API (resume-code sync)', () => {
  it('says not found for a code nobody saved', async () => {
    const response = await setup().load('blue-fox-42');
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'not-found' });
  });

  it('saves progress under a code and gives it back, adding and never erasing', async () => {
    const { load, save } = setup();
    const first = await save('blue-fox-42', { finishedIds: ['hello', 'output'], lastLessonId: 'variables' });
    expect(first.status).toBe(204);
    expect(await first.text()).toBe(''); // write-only: saving never reveals what is kept

    expect((await save('blue-fox-42', { finishedIds: ['loops'], lastLessonId: null })).status).toBe(204);

    const loaded = await load('blue-fox-42');
    expect(loaded.status).toBe(200);
    expect(loaded.headers.get('cache-control')).toBe('no-store');
    expect(await loaded.json()).toEqual({
      finishedIds: ['hello', 'output', 'loops'],
      lastLessonId: 'variables',
    });
  });

  it('refuses codes and bodies that are not shaped right', async () => {
    const { load, save } = setup();
    for (const code of ['Blue-Fox-42', 'blue-fox', 'robert%27);DROP%20TABLE%20progress;--']) {
      expect((await load(code)).status).toBe(400);
    }
    expect((await save('BLUE', { finishedIds: [], lastLessonId: null })).status).toBe(400);
    for (const body of [
      '{oops',
      { finishedIds: ['<b>'], lastLessonId: null },
      { name: 'Sam' },
      [],
      { finishedIds: [], lastLessonId: null }, // empty: would only make a row for a guessed code
    ]) {
      expect((await save('blue-fox-42', body)).status).toBe(400);
    }
    const huge = { finishedIds: ['hello'], lastLessonId: null, padding: 'x'.repeat(5000) };
    expect((await save('blue-fox-42', huge)).status).toBe(413);
  });

  it('slows down anyone looking up many codes', async () => {
    const { load } = setup(2);
    expect((await load('blue-fox-42')).status).toBe(404);
    expect((await load('blue-fox-43')).status).toBe(404);
    const third = await load('blue-fox-44');
    expect(third.status).toBe(429);
    expect(Number(third.headers.get('retry-after'))).toBeGreaterThan(0);
  });

  it('never logs a resume code', async () => {
    const { load, save, lines } = setup();
    await save('blue-fox-42', { finishedIds: ['hello'], lastLessonId: null });
    await load('blue-fox-42');
    await load('red-owl-17');
    expect(lines).toHaveLength(3);
    for (const line of lines) {
      expect(line).toMatch(/^(GET|POST) \/api\/progress\/:code \d{3} \d+ms demo$/);
      expect(line).not.toMatch(/fox|owl/);
    }
    expect(loggedPath('/api/progress/blue-fox-42')).toBe('/api/progress/:code');
    expect(loggedPath('/api/chat')).toBe('/api/chat');
  });

  it('lets only the web app origin call it (CORS)', async () => {
    const { app } = setup();
    const response = await app.request('/api/progress/blue-fox-42', {
      headers: { Origin: 'https://evil.example' },
    });
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('has no progress routes when sync is not configured', async () => {
    const app = createApp({
      config: { allowedOrigin: ORIGIN },
      provider: new DemoProvider(0),
      limiter: new RateLimiter({ perMinute: 5, perDay: 30, dailyCap: 500 }),
      clientAddress: () => '203.0.113.7',
      log: () => undefined,
    });
    expect((await app.request('/api/progress/blue-fox-42')).status).toBe(404);
  });
});
