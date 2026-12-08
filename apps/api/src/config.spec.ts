import { DEV_PASS_CODE_SECRET, passCodeKey, readConfig } from './config';

describe('the key codes are hashed with (PASS_CODE_SECRET, ADR 0020)', () => {
  const long = 'k'.repeat(64);

  it('is required, and long, in production', () => {
    expect(passCodeKey(readConfig({ NODE_ENV: 'production' }))).toMatchObject({
      problem: expect.stringContaining('PASS_CODE_SECRET is not set'),
    });
    expect(passCodeKey(readConfig({ NODE_ENV: 'production', PASS_CODE_SECRET: 'short' }))).toMatchObject({
      problem: expect.stringContaining('too short'),
    });
    expect(passCodeKey(readConfig({ NODE_ENV: 'production', PASS_CODE_SECRET: long }))).toEqual({
      key: long,
    });
  });

  it('falls back to a development key on a developer machine', () => {
    expect(passCodeKey(readConfig({}))).toEqual({ key: DEV_PASS_CODE_SECRET });
    expect(passCodeKey(readConfig({ PASS_CODE_SECRET: 'mine' }))).toEqual({ key: 'mine' });
  });

  it('never puts the key in a problem message', () => {
    const result = passCodeKey(readConfig({ NODE_ENV: 'production', PASS_CODE_SECRET: 'short-secret' }));
    expect(JSON.stringify(result)).not.toContain('short-secret');
  });

  it('reads the miss lockout from the environment', () => {
    expect(readConfig({}).syncMisses).toEqual({ misses: 10, windowMs: 3_600_000, lockMs: 3_600_000 });
    expect(readConfig({ SYNC_MISSES_PER_HOUR: '4' }).syncMisses.misses).toBe(4);
  });
});
