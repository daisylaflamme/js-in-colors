import { DOCUMENT, isPlatformServer } from '@angular/common';
import { DestroyRef, inject, Injectable, Injector, PLATFORM_ID, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { SyncedProgress, SyncedSettings } from '@jic/shared';
import { watchState } from '@ngrx/signals';
import { Store } from '@ngrx/store';
import {
  catchError,
  concatMap,
  debounceTime,
  defer,
  distinctUntilChanged,
  EMPTY,
  filter,
  fromEvent,
  map,
  merge,
  of,
  retry,
  Subject,
  tap,
  throwError,
  timer,
} from 'rxjs';
import { CourseStore } from '../course.store';
import {
  PROGRESS_SYNC,
  type ProgressSync,
  SyncRestingError,
  type SyncState,
  SyncUnknownCodeError,
} from '../progress/progress-sync';
import { selectSettingsState, type SettingsState } from '../settings/settings.feature';

/** Wait this long after the last change before saving, so a burst of changes is one request. */
export const SYNC_DEBOUNCE_MS = 1_000;
/** First retry after a failed save; each next one waits twice as long (3 retries). */
export const SYNC_RETRY_MS = 2_000;

export type { SyncState };

/** What decides whether there is something new to send. */
type Snapshot = SyncedProgress & { readonly resumeCode: string };
const keyOf = (s: Snapshot) =>
  JSON.stringify([s.resumeCode, s.finishedIds, s.lastLessonId, s.settings ?? null]);

/**
 * Autosave of progress to the progress server (ADR 0018, 0020). Started by provideProgressSync(),
 * so builds without sync never ship it. Saves after changes settle (lessons, or a setting the
 * child changed), only once the child has opened or finished a lesson, and retries a failed save
 * a few times with growing waits. A save that still failed is tried again when the device comes
 * back online (the progress waits in memory and on the device until then).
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
  private readonly window = inject(DOCUMENT).defaultView;
  /** The settings store (absent in tests that do not need it). */
  private readonly store = inject(Store, { optional: true });
  /** The settings as the store last gave them. */
  private settings: SettingsState | undefined;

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
        // Back online after a failed save: send what is there now.
        (saves) => merge(saves, this.backOnline()),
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

    // Runs now (the progress loaded at start) and after every change, of lessons or settings.
    watchState(this.course, () => changes.next(this.snapshot()), { injector: this.injector });
    this.store
      ?.select(selectSettingsState)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((settings) => {
        this.settings = settings;
        changes.next(this.snapshot());
      });
  }

  /** Each time the device comes back online while the last save had failed. */
  private backOnline() {
    const window = this.window;
    if (!window) return EMPTY;
    return fromEvent(window, 'online').pipe(filter(() => this.stateSignal() === 'offline'));
  }

  /** The settings worth sending: only once the child has changed one (ADR 0020). */
  private syncedSettings(): SyncedSettings | undefined {
    const settings = this.settings;
    if (!settings || settings.updatedAt === 0) return undefined;
    const { calmMotion, textSize, theme, readAloud, updatedAt } = settings;
    return { calmMotion, textSize, theme, readAloud, updatedAt };
  }

  private snapshot(): Snapshot {
    return { resumeCode: this.course.resumeCode(), ...this.progress() };
  }

  private progress(): SyncedProgress {
    const settings = this.syncedSettings();
    return {
      finishedIds: this.course.finishedIds(),
      lastLessonId: this.course.lastLessonId(),
      ...(settings && { settings }),
    };
  }

  /** Sends the current progress: added to the code the server issued, or with a claim for one. */
  private async push(sync: ProgressSync): Promise<void> {
    const progress = this.progress();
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
