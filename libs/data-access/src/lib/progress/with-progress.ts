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
import { parseProgress, PROGRESS_STORAGE, type SavedProgress } from './progress-storage';
import { PROGRESS_SYNC } from './progress-sync';

export interface ProgressState {
  /** Shown on Home and in the menu. Where the progress server runs, it brings progress back (ADR 0018). */
  readonly resumeCode: string;
  readonly finishedIds: readonly string[];
  /** The last ready lesson the child opened. */
  readonly lastLessonId: string | null;
  /** The progress server issued `resumeCode` (see SavedProgress). */
  readonly codeOnServer: boolean;
}

/** How a lesson looks on the color path. */
export type PathState = 'finished' | 'current' | 'todo' | 'soon';

export interface PathLesson extends CourseLesson {
  readonly state: PathState;
}

/**
 * Progress on this device, for a store that has `lessons`: loaded on init (or started fresh with
 * a new resume code) and saved after every change. Storage failures only mean "not remembered".
 */
export function withProgress() {
  return signalStoreFeature(
    { state: type<{ lessons: readonly CourseLesson[] }>() },
    withState<ProgressState>({ resumeCode: '', finishedIds: [], lastLessonId: null, codeOnServer: false }),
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
      return {
        /**
         * This build has a progress server, so a resume code can bring progress back (ADR 0018).
         * The sync code itself lives in `@jic/data-access/sync`, out of builds without it.
         */
        syncAvailable: computed(() => !!sync),
        /**
         * The code to show the child. With sync, only the server issues codes, so a code made on
         * this device is not shown until the first save swaps it for the real one: a child could
         * otherwise write down a code that is about to change. Without sync, the device's code.
         */
        shownResumeCode: computed(() => (sync && !codeOnServer() ? '' : resumeCode())),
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
    withMethods((store) => ({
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
        // Prerendering (ADR 0014): no device, so no progress and no resume code. A code made here
        // would be baked into the HTML and shown to every visitor until the app starts.
        if (isPlatformServer(inject(PLATFORM_ID))) return;
        const storage = inject(PROGRESS_STORAGE);
        const saved = parseProgress(
          storage.read(),
          store.lessons().map((l) => l.id),
        );
        patchState(
          store,
          saved ?? {
            resumeCode: createResumeCode(),
            finishedIds: [],
            lastLessonId: null,
            codeOnServer: false,
          },
        );
        // watchState runs now and synchronously after every patch, so a new code is saved at once.
        watchState(store, ({ resumeCode, finishedIds, lastLessonId, codeOnServer }) =>
          storage.write({ resumeCode, finishedIds, lastLessonId, codeOnServer }),
        );
      },
    }),
  );
}
