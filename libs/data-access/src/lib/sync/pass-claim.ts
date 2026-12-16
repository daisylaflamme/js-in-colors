import { InjectionToken } from '@angular/core';

/** What "Save my progress" gave: a new pass, or why there is none yet. */
export type CreatePassResult = 'created' | 'resting' | 'offline';

/**
 * Asks the progress server for a new pass (ADR 0021). Only provideProgressSync() provides it
 * (bound to ProgressAutosave.createPass), so `PassAccount` reaches autosave through this token and
 * builds without sync never ship autosave.
 */
export const PASS_CLAIM = new InjectionToken<() => Promise<CreatePassResult>>('PASS_CLAIM');
