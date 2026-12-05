import { InjectionToken } from '@angular/core';
import type { SyncedProgress } from '@jic/shared';

/** What looking up a resume code on the server gave. */
export type SyncLoadResult =
  | { readonly kind: 'found'; readonly progress: SyncedProgress }
  | { readonly kind: 'not-found' | 'resting' | 'offline' };

/**
 * Resume-code sync (ADR 0017): the progress server, behind an interface so tests (and a future
 * host) can swap it. Lesson ids travel; nothing about the child does.
 */
export interface ProgressSync {
  load(code: string): Promise<SyncLoadResult>;
  /**
   * Adds this progress to what the server keeps under `code`. Rejects when it could not; with a
   * SyncRestingError when the server asked to wait (do not retry that).
   */
  save(code: string, progress: SyncedProgress): Promise<void>;
}

/** The server said too many saves: wait for the next change rather than retrying now. */
export class SyncRestingError extends Error {
  constructor() {
    super('The progress server asked to wait.');
  }
}

/**
 * Null (the default) means no sync: progress stays on this device, as on the public site.
 * The `live` build provides it with provideProgressSync() from `@jic/data-access/sync`,
 * which also starts autosave.
 */
export const PROGRESS_SYNC = new InjectionToken<ProgressSync | null>('ProgressSync', {
  providedIn: 'root',
  factory: () => null,
});
