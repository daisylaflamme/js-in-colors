import { inject, Injectable } from '@angular/core';
import { mergeSyncedProgress, normalizeResumeCode } from '@jic/shared';
import { CourseStore } from '../course.store';
import { PROGRESS_SYNC } from '../progress/progress-sync';

/** What "use my resume code" gave. Only `restored` changed anything. */
export type RestoreResult = 'restored' | 'invalid' | 'not-found' | 'resting' | 'offline';

/**
 * "Use my code" (ADR 0017): brings back the progress saved under a code the child typed, and
 * keeps this device's too (every finished lesson from both, the server's last lesson). This
 * device then uses that code; autosave sends the combined progress back.
 */
@Injectable({ providedIn: 'root' })
export class ResumeCodeRestore {
  private readonly course = inject(CourseStore);
  private readonly sync = inject(PROGRESS_SYNC);

  async restore(input: string): Promise<RestoreResult> {
    const code = normalizeResumeCode(input);
    if (!code) return 'invalid';
    if (!this.sync) return 'offline';
    const result = await this.sync.load(code);
    if (result.kind !== 'found') return result.kind;
    const merged = mergeSyncedProgress(
      { finishedIds: this.course.finishedIds(), lastLessonId: this.course.lastLessonId() },
      result.progress,
    );
    this.course.adoptProgress({ resumeCode: code, ...merged });
    return 'restored';
  }
}
