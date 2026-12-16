import { DOCUMENT } from '@angular/common';
import { inject, InjectionToken } from '@angular/core';
import { isResumeCode } from '@jic/shared';
import { browserLocalStorage } from '../browser-storage';

/** What is saved on this device (ADR 0008). Never anything about the child. */
export interface SavedProgress {
  readonly resumeCode: string;
  readonly finishedIds: readonly string[];
  readonly lastLessonId: string | null;
  /**
   * The progress server issued `resumeCode` (or it was restored from there), so it is the
   * child's real code (ADR 0018). False for a code made on this device, which is only a label
   * until the first save: builds without sync never set it.
   */
  readonly codeOnServer: boolean;
  /**
   * Builds without sync only (ADR 0021): the pass the child logged out of, kept on this device so
   * logging in again with its code brings it back. Absent when there is none.
   */
  readonly parkedPass?: ParkedPass | null;
}

/** A pass logged out of on a device without sync: its code and progress (ADR 0021). */
export interface ParkedPass {
  readonly resumeCode: string;
  readonly finishedIds: readonly string[];
  readonly lastLessonId: string | null;
}

/** Bump when the saved shape changes; older data is then ignored (a fresh start). */
export const PROGRESS_VERSION = 1;
export const PROGRESS_KEY = 'jic.progress';

/** Reads and writes progress. Storage can be missing or blocked: both methods must never throw. */
export interface ProgressStorage {
  read(): unknown;
  write(progress: SavedProgress): void;
}

export const PROGRESS_STORAGE = new InjectionToken<ProgressStorage>('ProgressStorage', {
  providedIn: 'root',
  factory: () => localProgressStorage(browserLocalStorage(inject(DOCUMENT).defaultView)),
});

/** localStorage, wrapped: private mode or strict settings can make every access throw. */
export function localProgressStorage(storage: Storage | undefined): ProgressStorage {
  return {
    read() {
      try {
        const raw = storage?.getItem(PROGRESS_KEY);
        return raw ? (JSON.parse(raw) as unknown) : null;
      } catch {
        return null;
      }
    },
    write(progress) {
      try {
        storage?.setItem(PROGRESS_KEY, JSON.stringify({ v: PROGRESS_VERSION, ...progress }));
      } catch {
        /* storage full or blocked: progress simply is not remembered */
      }
    },
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Finished lessons and the last lesson, keeping only lessons in the course. */
function parseLessons(data: Record<string, unknown>, known: ReadonlySet<string>) {
  const finished = Array.isArray(data['finishedIds']) ? data['finishedIds'] : [];
  const last = data['lastLessonId'];
  return {
    finishedIds: [...new Set(finished.filter((id): id is string => typeof id === 'string' && known.has(id)))],
    lastLessonId: typeof last === 'string' && known.has(last) ? last : null,
  };
}

/**
 * Turns whatever was in storage into progress we can trust, or null for a fresh start.
 * Lesson ids that are not in the course (renamed or removed lessons) are dropped.
 * An empty code is a guest: the child has not saved their progress to a pass yet (ADR 0021).
 */
export function parseProgress(data: unknown, knownIds: readonly string[]): SavedProgress | null {
  if (!isRecord(data) || data['v'] !== PROGRESS_VERSION) return null;
  const stored = data['resumeCode'];
  const code = stored === '' ? '' : isResumeCode(stored) ? stored : null;
  if (code === null) return null;
  const known = new Set(knownIds);
  const parked = data['parkedPass'];
  const parkedPass: ParkedPass | null =
    isRecord(parked) && isResumeCode(parked['resumeCode'])
      ? { resumeCode: parked['resumeCode'], ...parseLessons(parked, known) }
      : null;
  return {
    resumeCode: code,
    ...parseLessons(data, known),
    // Older saves have no such field: their code was made on the device.
    codeOnServer: code !== '' && data['codeOnServer'] === true,
    parkedPass,
  };
}
