import { isResumeCode } from './resume-code';

/**
 * What travels between the browser and the progress server under a resume code (ADR 0017):
 * lesson ids only. Never anything about the child.
 */
export interface SyncedProgress {
  readonly finishedIds: readonly string[];
  readonly lastLessonId: string | null;
}

/** More than any course will have; keeps a request small and a stored row bounded. */
export const SYNC_MAX_LESSONS = 50;

const LESSON_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;

const isLessonId = (value: unknown): value is string => typeof value === 'string' && LESSON_ID.test(value);

/**
 * Anything received (a request body, a server answer) as SyncedProgress, or null when it is not
 * one. Duplicates are dropped; too many ids, or an id that is not shaped like one, rejects it.
 */
export function parseSyncedProgress(data: unknown): SyncedProgress | null {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
  const { finishedIds, lastLessonId } = data as Record<string, unknown>;
  if (!Array.isArray(finishedIds) || finishedIds.length > SYNC_MAX_LESSONS) return null;
  if (!finishedIds.every(isLessonId)) return null;
  if (lastLessonId !== null && !isLessonId(lastLessonId)) return null;
  return { finishedIds: [...new Set(finishedIds)], lastLessonId };
}

/**
 * What a child types, as a resume code: spaces, capitals and stray dashes are forgiven
 * ("Blue Fox 42" → "blue-fox-42"). Returns null when it still is not shaped like a code.
 */
export function normalizeResumeCode(input: string): string | null {
  const code = input
    .trim()
    .toLowerCase()
    .replace(/[\s_–—-]+/g, '-');
  return isResumeCode(code) ? code : null;
}

/**
 * Two copies of progress as one: every finished lesson from both (nothing is ever lost), and
 * the newer copy's last lesson when it has one.
 */
export function mergeSyncedProgress(older: SyncedProgress, newer: SyncedProgress): SyncedProgress {
  return {
    finishedIds: [...new Set([...older.finishedIds, ...newer.finishedIds])].slice(0, SYNC_MAX_LESSONS),
    lastLessonId: newer.lastLessonId ?? older.lastLessonId,
  };
}
