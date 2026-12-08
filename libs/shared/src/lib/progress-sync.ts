import { type AvatarId, isAvatarId } from './avatars';
import { isResumeCode } from './resume-code';

/** The Text size and Colors choices (the settings store in data-access uses the same lists). */
export const TEXT_SIZES = ['normal', 'large', 'larger'] as const;
export type TextSize = (typeof TEXT_SIZES)[number];
/** `auto` follows the device (prefers-color-scheme, prefers-contrast); the others win over it (ADR 0005). */
export const THEMES = ['auto', 'light', 'dark', 'high-contrast'] as const;
export type Theme = (typeof THEMES)[number];

/**
 * The comfort settings a pass carries to other devices (ADR 0020). `updatedAt` is when the child
 * last changed one (ms since the epoch, the device's clock): the newer copy wins.
 */
export interface SyncedSettings {
  readonly calmMotion: boolean;
  readonly textSize: TextSize;
  readonly theme: Theme;
  readonly readAloud: boolean;
  readonly updatedAt: number;
}

/**
 * What travels between the browser and the progress server under a resume code (ADR 0018,
 * 0020): lesson ids, the comfort settings and a preset avatar id. Never anything about the child.
 */
export interface SyncedProgress {
  readonly finishedIds: readonly string[];
  readonly lastLessonId: string | null;
  /** Absent until the child changes a setting. */
  readonly settings?: SyncedSettings;
  readonly avatarId?: AvatarId;
}

/** More than any course will have; keeps a request small and a stored row bounded. */
export const SYNC_MAX_LESSONS = 50;

const LESSON_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;

const isLessonId = (value: unknown): value is string => typeof value === 'string' && LESSON_ID.test(value);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Settings exactly as they must be (every field, nothing else of note), or null. */
export function parseSyncedSettings(data: unknown): SyncedSettings | null {
  if (!isRecord(data)) return null;
  const { calmMotion, textSize, theme, readAloud, updatedAt } = data;
  if (typeof calmMotion !== 'boolean' || typeof readAloud !== 'boolean') return null;
  if (!TEXT_SIZES.includes(textSize as TextSize) || !THEMES.includes(theme as Theme)) return null;
  if (typeof updatedAt !== 'number' || !Number.isSafeInteger(updatedAt) || updatedAt < 0) return null;
  return { calmMotion, textSize: textSize as TextSize, theme: theme as Theme, readAloud, updatedAt };
}

/**
 * Anything received (a request body, a server answer) as SyncedProgress, or null when it is not
 * one. Duplicates are dropped; too many ids, an id that is not shaped like one, broken settings
 * or an unknown avatar reject it. Other fields are ignored (and never kept).
 */
export function parseSyncedProgress(data: unknown): SyncedProgress | null {
  if (!isRecord(data)) return null;
  const { finishedIds, lastLessonId, settings, avatarId } = data;
  if (!Array.isArray(finishedIds) || finishedIds.length > SYNC_MAX_LESSONS) return null;
  if (!finishedIds.every(isLessonId)) return null;
  if (lastLessonId !== null && !isLessonId(lastLessonId)) return null;
  const parsedSettings = settings === undefined ? undefined : parseSyncedSettings(settings);
  if (parsedSettings === null) return null;
  if (avatarId !== undefined && !isAvatarId(avatarId)) return null;
  return {
    finishedIds: [...new Set(finishedIds)],
    lastLessonId,
    ...(parsedSettings && { settings: parsedSettings }),
    ...(avatarId !== undefined && { avatarId }),
  };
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
 * Two copies of progress as one: every finished lesson from both (nothing is ever lost), the
 * newer copy's last lesson and avatar when it has them, and whichever settings were changed last
 * (a tie goes to the newer copy).
 */
export function mergeSyncedProgress(older: SyncedProgress, newer: SyncedProgress): SyncedProgress {
  const settings =
    older.settings && (!newer.settings || older.settings.updatedAt > newer.settings.updatedAt)
      ? older.settings
      : newer.settings;
  const avatarId = newer.avatarId ?? older.avatarId;
  return {
    finishedIds: [...new Set([...older.finishedIds, ...newer.finishedIds])].slice(0, SYNC_MAX_LESSONS),
    lastLessonId: newer.lastLessonId ?? older.lastLessonId,
    ...(settings && { settings }),
    ...(avatarId && { avatarId }),
  };
}
