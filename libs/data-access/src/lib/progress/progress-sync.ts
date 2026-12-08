import { InjectionToken, type Signal, signal } from '@angular/core';
import type { SyncedProgress } from '@jic/shared';

/** What looking up a resume code on the server gave. */
export type SyncLoadResult =
  | { readonly kind: 'found'; readonly progress: SyncedProgress }
  | { readonly kind: 'not-found' | 'resting' | 'offline' };

/**
 * Resume-code sync (ADR 0018, 0020): the progress server, behind an interface so tests (and a
 * future host) can swap it. Lesson ids and comfort settings travel; nothing about the child does.
 */
export interface ProgressSync {
  load(code: string): Promise<SyncLoadResult>;
  /**
   * Saves a device's first progress and resolves with the new code the server issued for it
   * (only the server makes codes, so no two devices share one). Rejects like `save`.
   */
  claim(progress: SyncedProgress): Promise<string>;
  /**
   * Adds this progress to what the server keeps under `code`. Rejects when it could not; with a
   * SyncRestingError when the server asked to wait (do not retry that), and with a
   * SyncUnknownCodeError when the server has no such code (claim a new one).
   */
  save(code: string, progress: SyncedProgress): Promise<void>;
}

/** The server said too many saves: wait for the next change rather than retrying now. */
export class SyncRestingError extends Error {
  constructor() {
    super('The progress server asked to wait.');
  }
}

/** The server has no such code (forgotten after a year unused): the device needs a new one. */
export class SyncUnknownCodeError extends Error {
  constructor() {
    super('The progress server does not know this code.');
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

/**
 * Where autosave is: `off` (no sync, not started, or nothing worth saving yet), `saving`,
 * `saved`, or `offline` (the last save failed; it tries again on the next change, or when the
 * device is back online).
 */
export type SyncState = 'off' | 'saving' | 'saved' | 'offline';

/**
 * Autosave's state, for the UI ("Saved to your pass"). Always `off` unless provideProgressSync()
 * provides it, so the main bundle never needs the sync code to read it.
 */
export const SYNC_STATE = new InjectionToken<Signal<SyncState>>('SyncState', {
  providedIn: 'root',
  factory: () => signal<SyncState>('off').asReadonly(),
});
