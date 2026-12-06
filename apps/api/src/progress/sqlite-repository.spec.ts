import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SqliteProgressRepository } from './sqlite-repository';

/** A code maker that hands out the given codes in turn, then repeats the last one. */
const codes =
  (...list: string[]) =>
  () =>
    list.length > 1 ? (list.shift() as string) : list[0];

describe('SqliteProgressRepository', () => {
  it('knows nothing about a new code', () => {
    expect(new SqliteProgressRepository(':memory:').get('blue-fox-42')).toBeNull();
  });

  it('issues a new code with the first progress, and never one that is taken', () => {
    const repo = new SqliteProgressRepository(':memory:');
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
    const repo = new SqliteProgressRepository(':memory:');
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
    const repo = new SqliteProgressRepository(':memory:');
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
    const repo = new SqliteProgressRepository(':memory:');
    expect(repo.merge('red-owl-17', { finishedIds: ['hello'], lastLessonId: null })).toBeNull();
    expect(repo.get('red-owl-17')).toBeNull();
  });

  it('forgets codes nobody used for a long time', () => {
    let now = 1_000;
    const repo = new SqliteProgressRepository(':memory:', () => now);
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
      const first = new SqliteProgressRepository(path);
      first.create({ finishedIds: ['hello'], lastLessonId: 'output' }, codes('blue-fox-42'));
      first.close();
      const second = new SqliteProgressRepository(path);
      expect(second.get('blue-fox-42')).toEqual({ finishedIds: ['hello'], lastLessonId: 'output' });
      second.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
