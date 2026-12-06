import { isPlatformServer } from '@angular/common';
import { DestroyRef, inject, Injectable, Injector, PLATFORM_ID, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { watchState } from '@ngrx/signals';
import {
  catchError,
  concatMap,
  debounceTime,
  defer,
  distinctUntilChanged,
  filter,
  map,
  of,
  retry,
  Subject,
  tap,
  throwError,
  timer,
} from 'rxjs';
import { CourseStore } from '../course.store';
import type { SavedProgress } from '../progress/progress-storage';
import {
  PROGRESS_SYNC,
  type ProgressSync,
  SyncRestingError,
  SyncUnknownCodeError,
} from '../progress/progress-sync';

/** Wait this long after the last change before saving, so a burst of changes is one request. */
export const SYNC_DEBOUNCE_MS = 1_000;
/** First retry after a failed save; each next one waits twice as long (3 retries). */
export const SYNC_RETRY_MS = 2_000;

/**
 * `off`: not started, or nothing worth saving yet. `offline`: the last save failed (after a few
 * tries, or the server asked to wait); the next change tries again.
 */
export type SyncState = 'off' | 'saving' | 'saved' | 'offline';

/** What decides whether there is something new to send. */
type Snapshot = Pick<SavedProgress, 'resumeCode' | 'finishedIds' | 'lastLessonId'>;
const keyOf = (s: Snapshot) => JSON.stringify([s.resumeCode, s.finishedIds, s.lastLessonId]);

/**
 * Autosave of progress to the progress server (ADR 0018). Started by provideProgressSync(), so
 * builds without sync never ship it. Saves after changes settle, only once the child has opened
 * or finished a lesson, and retries a failed save a few times with growing waits.
 *
 * Only the server issues codes: the first save asks for one (`claim`) and the device switches to
 * it. If the server has forgotten a code (a year unused), the next save claims a new one.
 */
@Injectable({ providedIn: 'root' })
export class ProgressAutosave {
  private readonly stateSignal = signal<SyncState>('off');
  readonly state = this.stateSignal.asReadonly();
  private started = false;
  /** The progress a claim just sent, under its new code: already on the server. */
  private claimedKey = '';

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

    const changes = new Subject<Snapshot>();
    changes
      .pipe(
        map((snapshot) => ({ snapshot, key: keyOf(snapshot) })),
        distinctUntilChanged((a, b) => a.key === b.key),
        // Taking on a newly issued code changes nothing on the server.
        // Skipped once: the claimedKey is set just before that change, which comes at once.
        filter(({ key }) => {
          const adopted = key === this.claimedKey;
          this.claimedKey = '';
          return !adopted;
        }),
        // Nothing done yet: nothing worth keeping on a server.
        filter(({ snapshot: s }) => s.finishedIds.length > 0 || s.lastLessonId !== null),
        debounceTime(SYNC_DEBOUNCE_MS),
        tap(() => this.stateSignal.set('saving')),
        // One at a time, each sending the progress as it is then: a second claim can never
        // start while the first is still on its way.
        concatMap(() =>
          defer(() => this.push(sync)).pipe(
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

  /** Sends the current progress: added to the code the server issued, or with a claim for one. */
  private async push(sync: ProgressSync): Promise<void> {
    const progress = { finishedIds: this.course.finishedIds(), lastLessonId: this.course.lastLessonId() };
    if (this.course.codeOnServer()) {
      try {
        await sync.save(this.course.resumeCode(), progress);
        return;
      } catch (error) {
        if (!(error instanceof SyncUnknownCodeError)) throw error;
      }
    }
    const asked = this.course.resumeCode();
    const code = await sync.claim(progress);
    // The child restored a code while this claim was on its way: keep that one. (The code just
    // issued is left unused and forgotten after a year.)
    if (this.course.resumeCode() !== asked) return;
    this.claimedKey = keyOf({ resumeCode: code, ...progress });
    this.course.adoptServerCode(code);
  }
}
