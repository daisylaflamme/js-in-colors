import {
  type EnvironmentProviders,
  inject,
  InjectionToken,
  makeEnvironmentProviders,
  provideEnvironmentInitializer,
} from '@angular/core';
import { parseSyncedProgress, type SyncedProgress } from '@jic/shared';
import {
  PROGRESS_SYNC,
  type ProgressSync,
  type SyncLoadResult,
  SyncRestingError,
} from '../progress/progress-sync';
import { ProgressAutosave } from './progress-autosave';

/** Where the progress server listens. Same origin by default (the dev proxy routes /api to apps/api). */
export const SYNC_API_URL = new InjectionToken<string>('SyncApiUrl', {
  providedIn: 'root',
  factory: () => '/api/progress',
});

/** The fetch used for sync (tests replace it). */
export const SYNC_FETCH = new InjectionToken<typeof fetch>('SyncFetch', {
  providedIn: 'root',
  factory: () => (input, init) => fetch(input, init),
});

/** The progress server over HTTP (apps/api, ADR 0018). Never throws on load; save rejects on failure. */
export function httpProgressSync(url: string, doFetch: typeof fetch): ProgressSync {
  const at = (code: string) => `${url}/${encodeURIComponent(code)}`;
  return {
    async load(code): Promise<SyncLoadResult> {
      try {
        const response = await doFetch(at(code), {
          headers: { Accept: 'application/json' },
          cache: 'no-store',
        });
        if (response.status === 404) return { kind: 'not-found' };
        if (response.status === 429) return { kind: 'resting' };
        if (!response.ok) return { kind: 'offline' };
        const progress = parseSyncedProgress(await response.json());
        return progress ? { kind: 'found', progress } : { kind: 'offline' };
      } catch {
        return { kind: 'offline' };
      }
    },
    async save(code, progress: SyncedProgress) {
      const response = await doFetch(at(code), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ finishedIds: progress.finishedIds, lastLessonId: progress.lastLessonId }),
      });
      if (response.status === 429) throw new SyncRestingError();
      if (!response.ok) throw new Error(`Progress not saved (${response.status}).`);
    },
  };
}

/** Turns resume-code sync on (the `live` build, where apps/api runs) and starts autosave. */
export function provideProgressSync(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: PROGRESS_SYNC, useFactory: () => httpProgressSync(inject(SYNC_API_URL), inject(SYNC_FETCH)) },
    provideEnvironmentInitializer(() => inject(ProgressAutosave).start()),
  ]);
}
