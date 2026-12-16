import { inject, Injectable } from '@angular/core';
import { CourseStore } from '../course.store';
import { PROGRESS_SYNC } from '../progress/progress-sync';
import { type CreatePassResult, ProgressAutosave } from './progress-autosave';
import { type RestoreResult, ResumeCodeRestore } from './resume-code-restore';

/**
 * The pretend account (ADR 0021): a guest saves their progress to a pass, logs in with a pass
 * code, and logs out. Nothing about the child: the code is the username and password in one.
 * With sync the server issues and keeps the pass; without (the public demo), it stays on this
 * device.
 */
@Injectable({ providedIn: 'root' })
export class PassAccount {
  private readonly course = inject(CourseStore);
  private readonly sync = inject(PROGRESS_SYNC);
  private readonly autosave = inject(ProgressAutosave);
  private readonly restorer = inject(ResumeCodeRestore);

  /** "Save my progress": a new pass holding this device's progress. */
  async create(): Promise<CreatePassResult> {
    if (this.course.signedIn()) return 'created';
    if (!this.sync) {
      this.course.createLocalPass();
      return 'created';
    }
    return this.autosave.createPass();
  }

  /** Log in with a code the child typed. */
  logIn(code: string): Promise<RestoreResult> {
    return this.restorer.restore(code);
  }

  /** Log out: this device becomes a guest again (see CourseStore.signOut). */
  logOut(): void {
    this.course.signOut();
  }
}
