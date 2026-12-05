import { DatabaseSync } from 'node:sqlite';
import { mergeSyncedProgress, parseSyncedProgress, type SyncedProgress } from '@jic/shared';
import type { ProgressRepository } from './repository';

interface Row {
  readonly finished: string;
  readonly last: string | null;
}

/**
 * Progress in one SQLite file, with Node's built-in `node:sqlite` (no dependency, ADR 0017).
 * One table: the code, the finished lesson ids (JSON), the last lesson, and when it last changed.
 * Nothing else: no address, no device, no name.
 */
export class SqliteProgressRepository implements ProgressRepository {
  private readonly db: DatabaseSync;
  private readonly now: () => number;

  /** `path` is a file, or ':memory:' in tests. */
  constructor(path: string, now: () => number = Date.now) {
    this.db = new DatabaseSync(path);
    this.now = now;
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS progress (
        code TEXT PRIMARY KEY,
        finished TEXT NOT NULL,
        last TEXT,
        updated_at INTEGER NOT NULL
      ) STRICT;
    `);
  }

  get(code: string): SyncedProgress | null {
    const row = this.db.prepare('SELECT finished, last FROM progress WHERE code = ?').get(code) as
      Row | undefined;
    if (!row) return null;
    let finishedIds: unknown;
    try {
      finishedIds = JSON.parse(row.finished);
    } catch {
      return null;
    }
    return parseSyncedProgress({ finishedIds, lastLessonId: row.last });
  }

  merge(code: string, progress: SyncedProgress): SyncedProgress {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const saved = this.get(code);
      const merged = saved ? mergeSyncedProgress(saved, progress) : progress;
      this.db
        .prepare(
          `INSERT INTO progress (code, finished, last, updated_at) VALUES (?, ?, ?, ?)
           ON CONFLICT(code) DO UPDATE SET finished = excluded.finished, last = excluded.last,
           updated_at = excluded.updated_at`,
        )
        .run(code, JSON.stringify(merged.finishedIds), merged.lastLessonId, this.now());
      this.db.exec('COMMIT');
      return merged;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  prune(before: number): number {
    return Number(this.db.prepare('DELETE FROM progress WHERE updated_at < ?').run(before).changes);
  }

  close(): void {
    this.db.close();
  }
}
