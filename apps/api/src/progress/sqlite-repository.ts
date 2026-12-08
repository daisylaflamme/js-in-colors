import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mergeSyncedProgress, parseSyncedProgress, type SyncedProgress } from '@jic/shared';
import type { ProgressRepository } from './repository';

/** How many fresh codes `create` tries before saying no code is free. */
const CREATE_ATTEMPTS = 20;

interface Row {
  readonly finished: string;
  readonly last: string | null;
  readonly settings: string | null;
  readonly avatar: string | null;
}

export interface SqliteProgressOptions {
  /**
   * The key codes are hashed with (PASS_CODE_SECRET, ADR 0020). Changing it makes every saved pass
   * unreachable: set it once.
   */
  readonly secret: string;
  readonly now?: () => number;
}

/**
 * Progress in one SQLite file, with Node's built-in `node:sqlite` (no dependency, ADR 0018).
 * One table, `passes`: an HMAC-SHA256 of the code (never the code itself, ADR 0020), the finished
 * lesson ids (JSON), the last lesson, the comfort settings (JSON), a preset avatar id, and when it
 * last changed. Nothing else: no address, no device, no name.
 */
export class SqliteProgressRepository implements ProgressRepository {
  private readonly db: DatabaseSync;
  private readonly now: () => number;
  private readonly secret: string;

  /** `path` is a file, or ':memory:' in tests. */
  constructor(path: string, options: SqliteProgressOptions) {
    if (!options.secret) throw new Error('SqliteProgressRepository needs a secret to hash codes with.');
    this.db = new DatabaseSync(path);
    this.now = options.now ?? Date.now;
    this.secret = options.secret;
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS passes (
        code_hash TEXT PRIMARY KEY,
        finished TEXT NOT NULL,
        last TEXT,
        settings TEXT,
        avatar TEXT,
        updated_at INTEGER NOT NULL
      ) STRICT;
    `);
    this.migratePlainCodes();
  }

  /** The key a code is kept under. */
  private hash(code: string): string {
    return createHmac('sha256', this.secret).update(code).digest('hex');
  }

  /**
   * Before ADR 0020, codes were kept as they are in a `progress` table. Moves each row to
   * `passes` under its hash, then drops the old table, in one transaction (so a crash halfway
   * leaves the old table whole, and the next start tries again).
   */
  private migratePlainCodes(): void {
    const old = this.db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'progress'")
      .get();
    if (!old) return;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const rows = this.db.prepare('SELECT code, finished, last, updated_at FROM progress').all() as {
        code: string;
        finished: string;
        last: string | null;
        updated_at: number;
      }[];
      const insert = this.db.prepare(
        `INSERT INTO passes (code_hash, finished, last, settings, avatar, updated_at)
         VALUES (?, ?, ?, NULL, NULL, ?) ON CONFLICT(code_hash) DO NOTHING`,
      );
      for (const row of rows) insert.run(this.hash(row.code), row.finished, row.last, row.updated_at);
      this.db.exec('DROP TABLE progress');
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  get(code: string): SyncedProgress | null {
    const row = this.db
      .prepare('SELECT finished, last, settings, avatar FROM passes WHERE code_hash = ?')
      .get(this.hash(code)) as Row | undefined;
    if (!row) return null;
    try {
      return parseSyncedProgress({
        finishedIds: JSON.parse(row.finished),
        lastLessonId: row.last,
        ...(row.settings !== null && { settings: JSON.parse(row.settings) }),
        ...(row.avatar !== null && { avatarId: row.avatar }),
      });
    } catch {
      return null;
    }
  }

  create(progress: SyncedProgress, makeCode: () => string): string | null {
    const insert = this.db.prepare(
      `INSERT INTO passes (code_hash, finished, last, settings, avatar, updated_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(code_hash) DO NOTHING`,
    );
    for (let attempt = 0; attempt < CREATE_ATTEMPTS; attempt++) {
      const code = makeCode();
      const { changes } = insert.run(this.hash(code), ...this.columns(progress), this.now());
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
        .prepare(
          'UPDATE passes SET finished = ?, last = ?, settings = ?, avatar = ?, updated_at = ? WHERE code_hash = ?',
        )
        .run(...this.columns(merged), this.now(), this.hash(code));
      this.db.exec('COMMIT');
      return merged;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  prune(before: number): number {
    return Number(this.db.prepare('DELETE FROM passes WHERE updated_at < ?').run(before).changes);
  }

  close(): void {
    this.db.close();
  }

  /** finished, last, settings, avatar, as stored. */
  private columns(progress: SyncedProgress): [string, string | null, string | null, string | null] {
    return [
      JSON.stringify(progress.finishedIds),
      progress.lastLessonId,
      progress.settings ? JSON.stringify(progress.settings) : null,
      progress.avatarId ?? null,
    ];
  }
}
