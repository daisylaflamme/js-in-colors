import { isPlatformServer } from '@angular/common';
import { DestroyRef, inject, Injectable, Injector, PLATFORM_ID, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { watchState } from '@ngrx/signals';
import {
  catchError,
  debounceTime,
  defer,
  distinctUntilChanged,
  filter,
  map,
  of,
  retry,
  Subject,
  switchMap,
  tap,
  throwError,
  timer,
} from 'rxjs';
import { CourseStore } from '../course.store';
import type { SavedProgress } from '../progress/progress-storage';
import { PROGRESS_SYNC, SyncRestingError } from '../progress/progress-sync';

/** Wait this long after the last change before saving, so a burst of changes is one request. */
export const SYNC_DEBOUNCE_MS = 1_000;
/** First retry after a failed save; each next one waits twice as long (3 retries). */
export const SYNC_RETRY_MS = 2_000;

/**
 * `off`: not started, or nothing worth saving yet. `offline`: the last save failed (after a few
 * tries, or the server asked to wait); the next change tries again.
 */
export type SyncState = 'off' | 'saving' | 'saved' | 'offline';

/**
 * Autosave of progress to the progress server (ADR 0017). Started by provideProgressSync(), so
 * builds without sync never ship it. Saves after changes settle, only once the child has opened
 * or finished a lesson, and retries a failed save a few times with growing waits.
 */
@Injectable({ providedIn: 'root' })
export class ProgressAutosave {
  private readonly stateSignal = signal<SyncState>('off');
  readonly state = this.stateSignal.asReadonly();
  private started = false;

  private readonly course = inject(CourseStore);
  private readonly sync = inject(PROGRESS_SYNC);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly server = isPlatformServer(inject(PLATFORM_ID));

  start(): void {
    const sync = this.sync;
    // Prerendering (ADR 0014) has no device and no progress.
    if (this.started || !sync || this.server) return;
    this.started = true;

    const changes = new Subject<SavedProgress>();
    changes
      .pipe(
        map((progress) => ({ progress, key: JSON.stringify(progress) })),
        distinctUntilChanged((a, b) => a.key === b.key),
        map(({ progress }) => progress),
        // Nothing done yet: nothing worth keeping on a server.
        filter((p) => p.finishedIds.length > 0 || p.lastLessonId !== null),
        debounceTime(SYNC_DEBOUNCE_MS),
        tap(() => this.stateSignal.set('saving')),
        switchMap(({ resumeCode, finishedIds, lastLessonId }) =>
          defer(() => sync.save(resumeCode, { finishedIds, lastLessonId })).pipe(
            retry({
              count: 3,
              delay: (error: unknown, attempt) =>
                error instanceof SyncRestingError
                  ? throwError(() => error)
                  : timer(SYNC_RETRY_MS * 2 ** (attempt - 1)),
            }),
            map(() => 'saved' as const),
            catchError(() => of('offline' as const)),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((state) => this.stateSignal.set(state));

    // Runs now (the progress loaded at start) and after every change.
    watchState(
      this.course,
      ({ resumeCode, finishedIds, lastLessonId }) => changes.next({ resumeCode, finishedIds, lastLessonId }),
      { injector: this.injector },
    );
  }
}
