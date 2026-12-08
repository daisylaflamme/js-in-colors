import { createApp, loggedPath } from '../app';
import { DemoProvider } from '../providers/demo';
import { MissLockout, RateLimiter } from '../rate-limit';
import { SqliteProgressRepository } from './sqlite-repository';

const SECRET = 'test-secret-that-is-only-for-tests';

const ORIGIN = 'http://localhost:4200';

function setup(
  lookupsPerMinute = 5,
  claimsPerMinute = 3,
  makeCode?: () => string,
  misses = new MissLockout({ misses: 10, windowMs: 3_600_000, lockMs: 3_600_000 }),
) {
  const lines: string[] = [];
  const repository = new SqliteProgressRepository(':memory:', { secret: SECRET });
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
      claims: new RateLimiter({ perMinute: claimsPerMinute, perDay: 20, dailyCap: 500 }),
      misses,
      makeCode,
    },
  });
  const load = (code: string) => app.request(`/api/progress/${code}`, { headers: { Origin: ORIGIN } });
  const save = (code: string, body: unknown) =>
    app.request(`/api/progress/${code}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
  const claim = (body: unknown) =>
    app.request('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
  return { app, load, save, claim, lines, repository };
}

describe('the progress API (resume-code sync)', () => {
  it('says not found for a code nobody saved', async () => {
    const response = await setup().load('blue-fox-42');
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'not-found' });
  });

  it('issues a new code with the first progress', async () => {
    const { claim, load } = setup();
    const response = await claim({ finishedIds: ['hello'], lastLessonId: 'output' });
    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const { code } = (await response.json()) as { code: string };
    expect(code).toMatch(/^[a-z]+-[a-z]+-\d\d$/);
    expect(await (await load(code)).json()).toEqual({ finishedIds: ['hello'], lastLessonId: 'output' });
  });

  it('never hands out a code twice', async () => {
    const { claim } = setup(5, 3, () => 'blue-fox-42');
    expect((await claim({ finishedIds: ['hello'], lastLessonId: null })).status).toBe(201);
    const second = await claim({ finishedIds: ['loops'], lastLessonId: null });
    expect(second.status).toBe(503);
    expect(await second.json()).toMatchObject({ error: 'full' });
  });

  it('slows down anyone asking for many codes', async () => {
    const { claim } = setup(5, 1);
    expect((await claim({ finishedIds: ['hello'], lastLessonId: null })).status).toBe(201);
    const second = await claim({ finishedIds: ['hello'], lastLessonId: null });
    expect(second.status).toBe(429);
    expect(Number(second.headers.get('retry-after'))).toBeGreaterThan(0);
  });

  it('adds to an issued code and gives it back, adding and never erasing', async () => {
    const { claim, load, save } = setup();
    const { code } = (await (
      await claim({ finishedIds: ['hello', 'output'], lastLessonId: 'variables' })
    ).json()) as { code: string };
    const saved = await save(code, { finishedIds: ['loops'], lastLessonId: null });
    expect(saved.status).toBe(204);
    expect(await saved.text()).toBe(''); // write-only: saving never reveals what is kept

    const loaded = await load(code);
    expect(loaded.status).toBe(200);
    expect(loaded.headers.get('cache-control')).toBe('no-store');
    expect(await loaded.json()).toEqual({
      finishedIds: ['hello', 'output', 'loops'],
      lastLessonId: 'variables',
    });
  });

  it('never creates a code by saving to it, and a miss costs a lookup', async () => {
    const { save, load, claim, repository } = setup(1, 3, () => 'blue-fox-42');
    expect((await claim({ finishedIds: ['hello'], lastLessonId: null })).status).toBe(201);
    const progress = { finishedIds: ['loops'], lastLessonId: null };
    expect((await save('blue-fox-42', progress)).status).toBe(204); // an issued code costs no lookup
    const missed = await save('red-owl-17', progress);
    expect(missed.status).toBe(404);
    expect(repository.get('red-owl-17')).toBeNull();
    // That miss used the only lookup. Now every save waits, issued code or not, so the answer
    // says nothing about which codes exist: saving is no faster way to find codes than GET.
    expect((await load('blue-fox-43')).status).toBe(429);
    expect((await save('blue-fox-43', progress)).status).toBe(429);
    expect((await save('blue-fox-42', progress)).status).toBe(429);
    expect(repository.get('blue-fox-42')?.finishedIds).toEqual(['hello', 'loops']);
  });

  it('refuses codes and bodies that are not shaped right', async () => {
    const { load, save, claim } = setup();
    // A code that is not shaped like one gets exactly the answer an unknown code gets.
    for (const code of ['Blue-Fox-42', 'blue-fox', 'robert%27);DROP%20TABLE%20progress;--']) {
      const response = await load(code);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: 'not-found' });
    }
    expect((await save('BLUE', { finishedIds: ['hello'], lastLessonId: null })).status).toBe(404);
    expect((await save('BLUE', { finishedIds: [], lastLessonId: null })).status).toBe(400);
    for (const body of [
      '{oops',
      { finishedIds: ['<b>'], lastLessonId: null },
      { name: 'Sam' },
      [],
      { finishedIds: [], lastLessonId: null }, // empty: nothing worth a code
    ]) {
      expect((await save('blue-fox-42', body)).status).toBe(400);
      expect((await claim(body)).status).toBe(400);
    }
    const huge = { finishedIds: ['hello'], lastLessonId: null, padding: 'x'.repeat(5000) };
    expect((await save('blue-fox-42', huge)).status).toBe(413);
    expect((await claim(huge)).status).toBe(413);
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
    const { claim, load, save, lines } = setup(5, 3, () => 'blue-fox-42');
    await claim({ finishedIds: ['hello'], lastLessonId: null });
    await save('blue-fox-42', { finishedIds: ['loops'], lastLessonId: null });
    await load('blue-fox-42');
    await load('red-owl-17');
    expect(lines).toHaveLength(4);
    expect(lines[0]).toMatch(/^POST \/api\/progress 201 \d+ms demo$/);
    for (const line of lines.slice(1)) {
      expect(line).toMatch(/^(GET|POST) \/api\/progress\/:code \d{3} \d+ms demo$/);
    }
    for (const line of lines) expect(line).not.toMatch(/fox|owl/);
    expect(loggedPath('/api/progress/blue-fox-42')).toBe('/api/progress/:code');
    expect(loggedPath('/api/chat')).toBe('/api/chat');
  });

  it('keeps the settings changed last and the avatar with the pass (ADR 0020)', async () => {
    const { claim, load, save } = setup();
    const first = { calmMotion: true, textSize: 'large', theme: 'dark', readAloud: false, updatedAt: 2_000 };
    const { code } = (await (
      await claim({ finishedIds: ['hello'], lastLessonId: null, settings: first, avatarId: 'fox' })
    ).json()) as { code: string };
    // Older settings from another device do not win; newer ones do.
    const stale = { ...first, theme: 'light', updatedAt: 1_000 };
    expect((await save(code, { finishedIds: ['loops'], lastLessonId: null, settings: stale })).status).toBe(
      204,
    );
    expect(await (await load(code)).json()).toEqual({
      finishedIds: ['hello', 'loops'],
      lastLessonId: null,
      settings: first,
      avatarId: 'fox',
    });
    const fresh = { ...first, textSize: 'larger', readAloud: true, updatedAt: 3_000 };
    await save(code, { finishedIds: [], lastLessonId: 'loops', settings: fresh });
    expect(((await (await load(code)).json()) as { settings: unknown }).settings).toEqual(fresh);
  });

  it('refuses settings that are not whole, and an avatar that is not a preset', async () => {
    const { claim } = setup();
    for (const extra of [{ settings: { theme: 'dark' } }, { avatarId: 'my-photo' }]) {
      expect((await claim({ finishedIds: ['hello'], lastLessonId: null, ...extra })).status).toBe(400);
    }
  });

  it('makes a client that tries many unknown codes wait before trying any code', async () => {
    let now = 0;
    const misses = new MissLockout({ misses: 3, windowMs: 60_000, lockMs: 600_000 }, () => now);
    const { claim, load, save } = setup(100, 3, () => 'blue-fox-42', misses);
    expect((await claim({ finishedIds: ['hello'], lastLessonId: null })).status).toBe(201);
    expect((await load('red-owl-17')).status).toBe(404);
    expect((await save('red-owl-18', { finishedIds: ['hello'], lastLessonId: null })).status).toBe(404);
    expect((await load('not a code')).status).toBe(404);
    // Three misses: even the real code waits now, so the answer gives nothing away.
    const locked = await load('blue-fox-42');
    expect(locked.status).toBe(429);
    expect(Number(locked.headers.get('retry-after'))).toBe(600);
    expect((await save('blue-fox-42', { finishedIds: ['loops'], lastLessonId: null })).status).toBe(429);
    now = 600_001;
    expect((await load('blue-fox-42')).status).toBe(200);
  });

  it('gives the same 404 for every code that leads nowhere', async () => {
    const { load, save } = setup(100);
    const responses = [
      await load('red-owl-17'),
      await load('RED'),
      await save('red-owl-17', { finishedIds: ['hello'], lastLessonId: null }),
    ];
    const answers = await Promise.all(
      responses.map(async (r) => [r.status, r.headers.get('content-type'), await r.text()]),
    );
    for (const answer of answers) expect(answer).toEqual(answers[0]);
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
