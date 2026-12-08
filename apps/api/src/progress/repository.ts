import type { SyncedProgress } from '@jic/shared';

/**
 * Where synced progress lives, keyed by resume code (ADR 0018). Today SQLite; a hosted store
 * (for example Supabase Postgres) is one more adapter that must pass the same tests.
 * Implementations keep only a keyed hash of each code, never the code (ADR 0020), and never log
 * codes or progress.
 */
export interface ProgressRepository {
  /** The progress saved under `code`, or null when there is none. */
  get(code: string): SyncedProgress | null;
  /**
   * Saves `progress` under a new code nobody has, made by `makeCode`, and returns that code.
   * Only the server issues codes, so two devices can never share one by chance. Gives up and
   * returns null after a few tries if every code it made was taken.
   */
  create(progress: SyncedProgress, makeCode: () => string): string | null;
  /**
   * Adds `progress` to what is saved under `code` (never removes a finished lesson) and returns
   * the result (for tests and adapters; the API never sends it back). Returns null, and saves
   * nothing, when no code `code` was ever issued: saving never creates a code.
   */
  merge(code: string, progress: SyncedProgress): SyncedProgress | null;
  /** Forgets codes untouched since `before` (ms since the epoch). Returns how many. */
  prune(before: number): number;
}
