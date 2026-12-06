import { DatabaseSync } from 'node:sqlite';
import { mergeSyncedProgress, parseSyncedProgress, type SyncedProgress } from '@jic/shared';
import type { ProgressRepository } from './repository';

/** How many fresh codes `create` tries before saying no code is free. */
const CREATE_ATTEMPTS = 20;

interface Row {
  readonly finished: string;
  readonly last: string | null;
}

/**
 * Progress in one SQLite file, with Node's built-in `node:sqlite` (no dependency, ADR 0018).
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

  create(progress: SyncedProgress, makeCode: () => string): string | null {
    const insert = this.db.prepare(
      `INSERT INTO progress (code, finished, last, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(code) DO NOTHING`,
    );
    for (let attempt = 0; attempt < CREATE_ATTEMPTS; attempt++) {
      const code = makeCode();
      const { changes } = insert.run(
        code,
        JSON.stringify(progress.finishedIds),
        progress.lastLessonId,
        this.now(),
      );
      if (Number(changes) === 1) return code;
    }
    return null;
  }

  merge(code: string, progress: SyncedProgress): SyncedProgress | null {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const saved = this.get(code);
      if (!saved) {
        this.db.exec('ROLLBACK');
        return null;
      }
      const merged = mergeSyncedProgress(saved, progress);
      this.db
        .prepare('UPDATE progress SET finished = ?, last = ?, updated_at = ? WHERE code = ?')
        .run(JSON.stringify(merged.finishedIds), merged.lastLessonId, this.now(), code);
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
