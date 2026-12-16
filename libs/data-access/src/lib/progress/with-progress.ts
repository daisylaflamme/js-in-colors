import { isPlatformServer } from '@angular/common';
import { computed, inject, PLATFORM_ID } from '@angular/core';
import {
  patchState,
  signalStoreFeature,
  type,
  watchState,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';
import { createResumeCode, type CourseLesson } from '@jic/shared';
import { type ParkedPass, parseProgress, PROGRESS_STORAGE, type SavedProgress } from './progress-storage';
import { PROGRESS_SYNC } from './progress-sync';

export interface ProgressState {
  /**
   * The child's pass code: empty for a guest, who has not saved their progress yet (ADR 0021).
   * Where the progress server runs, it brings progress back on any device (ADR 0018).
   */
  readonly resumeCode: string;
  readonly finishedIds: readonly string[];
  /** The last ready lesson the child opened. */
  readonly lastLessonId: string | null;
  /** The progress server issued `resumeCode` (see SavedProgress). */
  readonly codeOnServer: boolean;
  /** Without sync: the pass logged out of on this device, so logging in again brings it back. */
  readonly parkedPass: ParkedPass | null;
}

/** How a lesson looks on the color path. */
export type PathState = 'finished' | 'current' | 'todo' | 'soon';

export interface PathLesson extends CourseLesson {
  readonly state: PathState;
}

/**
 * Progress on this device, for a store that has `lessons`: loaded on init (or started fresh as a
 * guest, with no code) and saved after every change. Storage failures only mean "not remembered".
 */
export function withProgress() {
  return signalStoreFeature(
    { state: type<{ lessons: readonly CourseLesson[] }>() },
    withState<ProgressState>({
      resumeCode: '',
      finishedIds: [],
      lastLessonId: null,
      codeOnServer: false,
      parkedPass: null,
    }),
    withComputed(({ lessons, finishedIds, lastLessonId, resumeCode, codeOnServer }) => {
      const continueLesson = computed<CourseLesson | undefined>(() => {
        const all = lessons();
        const done = new Set(finishedIds());
        const open = (l: CourseLesson) => l.status === 'ready' && !done.has(l.id);
        const lastIndex = all.findIndex((l) => l.id === lastLessonId());
        if (lastIndex >= 0 && open(all[lastIndex])) return all[lastIndex];
        return all.slice(lastIndex + 1).find(open) ?? all.slice(0, lastIndex + 1).find(open);
      });
      const sync = inject(PROGRESS_SYNC);
      const shownResumeCode = computed(() => (sync && !codeOnServer() ? '' : resumeCode()));
      return {
        /**
         * This build has a progress server, so a resume code can bring progress back (ADR 0018).
         * The sync code itself lives in `@jic/data-access/sync`, out of builds without it.
         */
        syncAvailable: computed(() => !!sync),
        /**
         * The code to show the child, empty for a guest. With sync, only the server issues codes,
         * so a code an older version made on this device is never shown (the child is a guest until
         * "Save my progress"). Without sync, the device's code.
         */
        shownResumeCode,
        /**
         * The child saved their progress to a pass (or logged in with one): the pretend account
         * (ADR 0021). False for a guest.
         */
        signedIn: computed(() => shownResumeCode() !== ''),
        continueLesson,
        /** Nothing opened and nothing finished yet: Home says "Start" instead of "Continue". */
        isNewVisitor: computed(() => finishedIds().length === 0 && lastLessonId() === null),
        finishedCount: computed(() => finishedIds().length),
        /** Every lesson in the course is finished, so the certificate is earned (ADR 0010). */
        certificateEarned: computed(() => {
          const done = new Set(finishedIds());
          return lessons().length > 0 && lessons().every((l) => done.has(l.id));
        }),
        pathLessons: computed<readonly PathLesson[]>(() => {
          const done = new Set(finishedIds());
          const current = continueLesson()?.id;
          return lessons().map((l) => ({
            ...l,
            state: done.has(l.id)
              ? 'finished'
              : l.id === current
                ? 'current'
                : l.status === 'soon'
                  ? 'soon'
                  : 'todo',
          }));
        }),
      };
    }),
    withMethods((store, sync = inject(PROGRESS_SYNC)) => ({
      /**
       * Use this progress from now on (a resume code restored from the server). Lessons that are
       * not in this course are dropped, as when loading from storage.
       */
      adoptProgress(progress: Omit<SavedProgress, 'codeOnServer'>): void {
        const known = new Set(store.lessons().map((l) => l.id));
        patchState(store, {
          resumeCode: progress.resumeCode,
          codeOnServer: true,
          finishedIds: [...new Set(progress.finishedIds)].filter((id) => known.has(id)),
          lastLessonId:
            progress.lastLessonId && known.has(progress.lastLessonId) ? progress.lastLessonId : null,
        });
      },
      /** The progress server issued this code for this device's progress: use it from now on. */
      adoptServerCode(code: string): void {
        patchState(store, { resumeCode: code, codeOnServer: true });
      },
      /**
       * The server no longer knows this device's code (a year unused): the child is a guest again,
       * keeping the progress on this device, and can save it to a new pass.
       */
      forgetServerCode(): void {
        patchState(store, { resumeCode: '', codeOnServer: false });
      },
      /** "Save my progress" in a build without sync: a pass made and kept on this device. */
      createLocalPass(): string {
        const code = createResumeCode();
        patchState(store, { resumeCode: code, codeOnServer: false });
        return code;
      },
      /**
       * Log out: this device goes back to a guest with no progress. Settings stay (they are this
       * device's comfort). With sync, the progress is kept by the server; without, it is parked on
       * this device so logging in again with the code brings it back.
       */
      signOut(): void {
        const code = store.resumeCode();
        patchState(store, {
          parkedPass:
            !sync && code
              ? { resumeCode: code, finishedIds: store.finishedIds(), lastLessonId: store.lastLessonId() }
              : store.parkedPass(),
          resumeCode: '',
          codeOnServer: false,
          finishedIds: [],
          lastLessonId: null,
        });
      },
      /**
       * Log in, without sync: only the pass parked on this device can come back. This device's
       * lessons are kept too, as when restoring from the server. A pass the child was logged in to
       * is parked in its place, so its code still works here. False when `code` is not that pass.
       */
      restoreParkedPass(code: string): boolean {
        const parked = store.parkedPass();
        if (parked?.resumeCode !== code) return false;
        patchState(store, (s) => ({
          resumeCode: parked.resumeCode,
          codeOnServer: false,
          finishedIds: [...new Set([...parked.finishedIds, ...s.finishedIds])],
          lastLessonId: s.lastLessonId ?? parked.lastLessonId,
          parkedPass: s.resumeCode
            ? { resumeCode: s.resumeCode, finishedIds: s.finishedIds, lastLessonId: s.lastLessonId }
            : null,
        }));
        return true;
      },
      isFinished(id: string): boolean {
        return store.finishedIds().includes(id);
      },
      markFinished(id: string): void {
        if (store.finishedIds().includes(id)) return;
        patchState(store, (s) => ({ finishedIds: [...s.finishedIds, id] }));
      },
      /** Remember the lesson the child is in, so Home can offer to continue it. */
      markOpened(id: string): void {
        const lesson = store.lessons().find((l) => l.id === id);
        if (lesson?.status !== 'ready' || store.lastLessonId() === id) return;
        patchState(store, { lastLessonId: id });
      },
    })),
    withHooks({
      onInit(store) {
        // Prerendering (ADR 0014): no device, so no progress, and every visitor starts as a guest.
        if (isPlatformServer(inject(PLATFORM_ID))) return;
        const storage = inject(PROGRESS_STORAGE);
        const saved = parseProgress(
          storage.read(),
          store.lessons().map((l) => l.id),
        );
        patchState(
          store,
          // A first visit is a guest: a code only comes with "Save my progress" (ADR 0021).
          saved ?? {
            resumeCode: '',
            finishedIds: [],
            lastLessonId: null,
            codeOnServer: false,
            parkedPass: null,
          },
        );
        // watchState runs now and synchronously after every patch, so every change is saved at once.
        watchState(store, ({ resumeCode, finishedIds, lastLessonId, codeOnServer, parkedPass }) =>
          storage.write({ resumeCode, finishedIds, lastLessonId, codeOnServer, parkedPass }),
        );
      },
    }),
  );
}
