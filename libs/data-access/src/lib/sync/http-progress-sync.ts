import {
  type EnvironmentProviders,
  inject,
  InjectionToken,
  makeEnvironmentProviders,
  provideEnvironmentInitializer,
} from '@angular/core';
import { isResumeCode, parseSyncedProgress, type SyncedProgress } from '@jic/shared';
import {
  PROGRESS_SYNC,
  type ProgressSync,
  SYNC_STATE,
  type SyncLoadResult,
  SyncRestingError,
  SyncUnknownCodeError,
} from '../progress/progress-sync';
import { ProgressAutosave, providePassClaim } from './progress-autosave';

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
  const post = (to: string, progress: SyncedProgress) =>
    doFetch(to, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // Lesson ids, and settings and avatar when there are some, whatever else the object carries.
      body: JSON.stringify({
        finishedIds: progress.finishedIds,
        lastLessonId: progress.lastLessonId,
        ...(progress.settings && {
          settings: {
            calmMotion: progress.settings.calmMotion,
            textSize: progress.settings.textSize,
            theme: progress.settings.theme,
            readAloud: progress.settings.readAloud,
            updatedAt: progress.settings.updatedAt,
          },
        }),
        ...(progress.avatarId && { avatarId: progress.avatarId }),
      }),
    });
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
    async claim(progress) {
      const response = await post(url, progress);
      if (response.status === 429) throw new SyncRestingError();
      if (response.status !== 201) throw new Error(`No code issued (${response.status}).`);
      const code = ((await response.json()) as { code?: unknown } | null)?.code;
      if (!isResumeCode(code)) throw new Error('The server sent something that is not a code.');
      return code;
    },
    async save(code, progress) {
      const response = await post(at(code), progress);
      if (response.status === 429) throw new SyncRestingError();
      if (response.status === 404) throw new SyncUnknownCodeError();
      if (!response.ok) throw new Error(`Progress not saved (${response.status}).`);
    },
  };
}

/** Turns resume-code sync on (the `live` build, where apps/api runs) and starts autosave. */
export function provideProgressSync(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: PROGRESS_SYNC, useFactory: () => httpProgressSync(inject(SYNC_API_URL), inject(SYNC_FETCH)) },
    { provide: SYNC_STATE, useFactory: () => inject(ProgressAutosave).state },
    providePassClaim(),
    provideEnvironmentInitializer(() => inject(ProgressAutosave).start()),
  ]);
}
