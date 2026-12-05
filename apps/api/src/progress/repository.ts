import type { SyncedProgress } from '@jic/shared';

/**
 * Where synced progress lives, keyed by resume code (ADR 0018). Today SQLite; a hosted store
 * (for example Supabase Postgres) is one more adapter that must pass the same tests.
 * Implementations never log codes or progress.
 */
export interface ProgressRepository {
  /** The progress saved under `code`, or null when there is none. */
  get(code: string): SyncedProgress | null;
  /** Adds `progress` to what is saved under `code` (never removes a finished lesson) and returns the result (for tests and adapters; the API never sends it back). */
  merge(code: string, progress: SyncedProgress): SyncedProgress;
  /** Forgets codes untouched since `before` (ms since the epoch). Returns how many. */
  prune(before: number): number;
}
