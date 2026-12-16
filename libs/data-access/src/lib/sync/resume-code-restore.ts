import { inject, Injectable } from '@angular/core';
import { mergeSyncedProgress, normalizeResumeCode } from '@jic/shared';
import { Store } from '@ngrx/store';
import { CourseStore } from '../course.store';
import { PROGRESS_SYNC } from '../progress/progress-sync';
import { SettingsActions } from '../settings/settings.feature';

/**
 * What "use my resume code" gave. Only `restored` changed anything. `elsewhere`: a build without
 * sync, where only the pass logged out of on this device can come back (ADR 0021).
 */
export type RestoreResult = 'restored' | 'invalid' | 'not-found' | 'elsewhere' | 'resting' | 'offline';

/**
 * Log in with a pass: "I have a pass" and "Use a different pass" (ADR 0018, 0020, 0021): brings back the progress saved under a code the child
 * typed, and keeps this device's too (every finished lesson from both, the server's last lesson).
 * The pass's settings, if it has some, win over this device's. This device then uses that code;
 * autosave sends the combined progress back.
 */
@Injectable({ providedIn: 'root' })
export class ResumeCodeRestore {
  private readonly course = inject(CourseStore);
  private readonly sync = inject(PROGRESS_SYNC);
  /** The settings store (absent in tests that do not need it). */
  private readonly store = inject(Store, { optional: true });

  async restore(input: string): Promise<RestoreResult> {
    const code = normalizeResumeCode(input);
    if (!code) return 'invalid';
    if (!this.sync) {
      // The pass the child is already logged in to: nothing to change.
      if (code === this.course.resumeCode()) return 'restored';
      return this.course.restoreParkedPass(code) ? 'restored' : 'elsewhere';
    }
    const result = await this.sync.load(code);
    if (result.kind !== 'found') return result.kind;
    const merged = mergeSyncedProgress(
      { finishedIds: this.course.finishedIds(), lastLessonId: this.course.lastLessonId() },
      result.progress,
    );
    this.course.adoptProgress({
      resumeCode: code,
      finishedIds: merged.finishedIds,
      lastLessonId: merged.lastLessonId,
    });
    const settings = result.progress.settings;
    if (settings) this.store?.dispatch(SettingsActions.passSettingsApplied({ settings: { ...settings } }));
    return 'restored';
  }
}
