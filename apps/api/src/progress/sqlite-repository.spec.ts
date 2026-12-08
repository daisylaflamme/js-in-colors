import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SqliteProgressRepository } from './sqlite-repository';

const SECRET = 'test-secret-that-is-only-for-tests';

/** A code maker that hands out the given codes in turn, then repeats the last one. */
const codes =
  (...list: string[]) =>
  () =>
    list.length > 1 ? (list.shift() as string) : list[0];

describe('SqliteProgressRepository', () => {
  it('knows nothing about a new code', () => {
    expect(new SqliteProgressRepository(':memory:', { secret: SECRET }).get('blue-fox-42')).toBeNull();
  });

  it('issues a new code with the first progress, and never one that is taken', () => {
    const repo = new SqliteProgressRepository(':memory:', { secret: SECRET });
    const progress = { finishedIds: ['hello'], lastLessonId: 'output' };
    expect(repo.create(progress, codes('blue-fox-42'))).toBe('blue-fox-42');
    expect(repo.get('blue-fox-42')).toEqual(progress);
    // The next device happens to make the same code first: it is skipped, nothing is shared.
    const other = { finishedIds: [], lastLessonId: 'loops' };
    expect(repo.create(other, codes('blue-fox-42', 'red-owl-17'))).toBe('red-owl-17');
    expect(repo.get('blue-fox-42')).toEqual(progress);
    expect(repo.get('red-owl-17')).toEqual(other);
  });

  it('gives up when every code it tries is taken', () => {
    const repo = new SqliteProgressRepository(':memory:', { secret: SECRET });
    repo.create({ finishedIds: ['hello'], lastLessonId: null }, codes('blue-fox-42'));
    let tries = 0;
    const always = () => {
      tries++;
      return 'blue-fox-42';
    };
    expect(repo.create({ finishedIds: ['loops'], lastLessonId: null }, always)).toBeNull();
    expect(tries).toBe(20);
    expect(repo.get('blue-fox-42')?.finishedIds).toEqual(['hello']);
  });

  it('adds to a code it issued and only ever adds finished lessons', () => {
    const repo = new SqliteProgressRepository(':memory:', { secret: SECRET });
    repo.create({ finishedIds: ['hello', 'output'], lastLessonId: 'variables' }, codes('blue-fox-42'));
    // A device (or someone who guessed the code) sends less: nothing is erased.
    expect(repo.merge('blue-fox-42', { finishedIds: [], lastLessonId: null })).toEqual({
      finishedIds: ['hello', 'output'],
      lastLessonId: 'variables',
    });
    repo.merge('blue-fox-42', { finishedIds: ['loops'], lastLessonId: 'arrays' });
    expect(repo.get('blue-fox-42')).toEqual({
      finishedIds: ['hello', 'output', 'loops'],
      lastLessonId: 'arrays',
    });
  });

  it('never creates a code by saving to it', () => {
    const repo = new SqliteProgressRepository(':memory:', { secret: SECRET });
    expect(repo.merge('red-owl-17', { finishedIds: ['hello'], lastLessonId: null })).toBeNull();
    expect(repo.get('red-owl-17')).toBeNull();
  });

  it('forgets codes nobody used for a long time', () => {
    let now = 1_000;
    const repo = new SqliteProgressRepository(':memory:', { secret: SECRET, now: () => now });
    repo.create({ finishedIds: ['hello'], lastLessonId: null }, codes('blue-fox-42'));
    now = 5_000;
    repo.create({ finishedIds: ['hello'], lastLessonId: null }, codes('red-owl-17'));
    expect(repo.prune(2_000)).toBe(1);
    expect(repo.get('blue-fox-42')).toBeNull();
    expect(repo.get('red-owl-17')).not.toBeNull();
  });

  it('keeps progress in its file across restarts', () => {
    const dir = mkdtempSync(join(tmpdir(), 'jic-progress-'));
    try {
      const path = join(dir, 'progress.db');
      const first = new SqliteProgressRepository(path, { secret: SECRET });
      first.create({ finishedIds: ['hello'], lastLessonId: 'output' }, codes('blue-fox-42'));
      first.close();
      const second = new SqliteProgressRepository(path, { secret: SECRET });
      expect(second.get('blue-fox-42')).toEqual({ finishedIds: ['hello'], lastLessonId: 'output' });
      second.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('keeps settings and the avatar, with the settings changed last', () => {
    const repo = new SqliteProgressRepository(':memory:', { secret: SECRET });
    const settings = {
      calmMotion: true,
      textSize: 'large',
      theme: 'dark',
      readAloud: true,
      updatedAt: 5,
    } as const;
    repo.create(
      { finishedIds: ['hello'], lastLessonId: null, settings, avatarId: 'fox' },
      codes('blue-fox-42'),
    );
    repo.merge('blue-fox-42', {
      finishedIds: [],
      lastLessonId: 'loops',
      settings: { ...settings, theme: 'light', updatedAt: 1 },
    });
    expect(repo.get('blue-fox-42')).toEqual({
      finishedIds: ['hello'],
      lastLessonId: 'loops',
      settings,
      avatarId: 'fox',
    });
  });

  it('never keeps a code itself, only a keyed hash, so a copy of the file reveals no code', () => {
    const dir = mkdtempSync(join(tmpdir(), 'jic-progress-'));
    try {
      const path = join(dir, 'progress.db');
      const repo = new SqliteProgressRepository(path, { secret: SECRET });
      repo.create({ finishedIds: ['hello'], lastLessonId: null }, codes('blue-fox-42'));
      repo.close();
      const raw = readFileSync(path).toString('latin1') + readWal(path);
      expect(raw).not.toContain('blue-fox-42');
      // Another key cannot find it either.
      const other = new SqliteProgressRepository(path, { secret: 'another-secret-entirely-for-tests' });
      expect(other.get('blue-fox-42')).toBeNull();
      other.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('moves codes saved before ADR 0020 to their hash, once, keeping their progress', () => {
    const dir = mkdtempSync(join(tmpdir(), 'jic-progress-'));
    try {
      const path = join(dir, 'progress.db');
      const old = new DatabaseSync(path);
      old.exec(`CREATE TABLE progress (code TEXT PRIMARY KEY, finished TEXT NOT NULL, last TEXT,
        updated_at INTEGER NOT NULL) STRICT`);
      old
        .prepare('INSERT INTO progress VALUES (?, ?, ?, ?)')
        .run('blue-fox-42', '["hello","loops"]', 'arrays', 7);
      old.close();

      let now = 10;
      const repo = new SqliteProgressRepository(path, { secret: SECRET, now: () => now });
      expect(repo.get('blue-fox-42')).toEqual({ finishedIds: ['hello', 'loops'], lastLessonId: 'arrays' });
      // Its last change keeps its old time, so a year unused still counts from then.
      now = 20;
      expect(repo.prune(8)).toBe(1);
      repo.close();

      const check = new DatabaseSync(path);
      const tables = check.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
      expect(tables.map((t) => (t as { name: string }).name)).toEqual(['passes']);
      check.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

/** The write-ahead log, if SQLite left one. */
function readWal(path: string): string {
  try {
    return readFileSync(`${path}-wal`).toString('latin1');
  } catch {
    return '';
  }
}
