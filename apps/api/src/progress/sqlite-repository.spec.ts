import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SqliteProgressRepository } from './sqlite-repository';

describe('SqliteProgressRepository', () => {
  it('knows nothing about a new code', () => {
    expect(new SqliteProgressRepository(':memory:').get('blue-fox-42')).toBeNull();
  });

  it('saves progress and only ever adds finished lessons', () => {
    const repo = new SqliteProgressRepository(':memory:');
    expect(
      repo.merge('blue-fox-42', { finishedIds: ['hello', 'output'], lastLessonId: 'variables' }),
    ).toEqual({
      finishedIds: ['hello', 'output'],
      lastLessonId: 'variables',
    });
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
    expect(repo.get('red-owl-17')).toBeNull();
  });

  it('forgets codes nobody used for a long time', () => {
    let now = 1_000;
    const repo = new SqliteProgressRepository(':memory:', () => now);
    repo.merge('blue-fox-42', { finishedIds: ['hello'], lastLessonId: null });
    now = 5_000;
    repo.merge('red-owl-17', { finishedIds: ['hello'], lastLessonId: null });
    expect(repo.prune(2_000)).toBe(1);
    expect(repo.get('blue-fox-42')).toBeNull();
    expect(repo.get('red-owl-17')).not.toBeNull();
  });

  it('keeps progress in its file across restarts', () => {
    const dir = mkdtempSync(join(tmpdir(), 'jic-progress-'));
    try {
      const path = join(dir, 'progress.db');
      const first = new SqliteProgressRepository(path);
      first.merge('blue-fox-42', { finishedIds: ['hello'], lastLessonId: 'output' });
      first.close();
      const second = new SqliteProgressRepository(path);
      expect(second.get('blue-fox-42')).toEqual({ finishedIds: ['hello'], lastLessonId: 'output' });
      second.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
