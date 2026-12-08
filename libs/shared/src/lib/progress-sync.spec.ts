import {
  mergeSyncedProgress,
  normalizeResumeCode,
  parseSyncedProgress,
  SYNC_MAX_LESSONS,
} from './progress-sync';

describe('parseSyncedProgress', () => {
  it('accepts lesson ids and drops duplicates', () => {
    expect(
      parseSyncedProgress({ finishedIds: ['hello', 'data-types', 'hello'], lastLessonId: 'loops' }),
    ).toEqual({ finishedIds: ['hello', 'data-types'], lastLessonId: 'loops' });
    expect(parseSyncedProgress({ finishedIds: [], lastLessonId: null })).toEqual({
      finishedIds: [],
      lastLessonId: null,
    });
  });

  it('rejects anything else', () => {
    for (const bad of [
      null,
      'hello',
      [],
      {},
      { finishedIds: 'hello', lastLessonId: null },
      { finishedIds: ['Hello World'], lastLessonId: null },
      { finishedIds: ['<script>'], lastLessonId: null },
      { finishedIds: [42], lastLessonId: null },
      { finishedIds: [], lastLessonId: 42 },
      { finishedIds: [], lastLessonId: 'x'.repeat(41) },
      { finishedIds: [] },
      { finishedIds: Array.from({ length: SYNC_MAX_LESSONS + 1 }, (_, i) => `l${i}`), lastLessonId: null },
    ]) {
      expect(parseSyncedProgress(bad)).toBeNull();
    }
  });
});

describe('normalizeResumeCode', () => {
  it('forgives spaces, capitals and stray dashes', () => {
    expect(normalizeResumeCode('blue-fox-42')).toBe('blue-fox-42');
    expect(normalizeResumeCode('  Blue Fox 42 ')).toBe('blue-fox-42');
    expect(normalizeResumeCode('BLUE--FOX_42')).toBe('blue-fox-42');
  });

  it('says null when it is not a code', () => {
    for (const bad of ['', 'blue fox', 'blue-fox-4', 'blue-fox-420', 'my name is Sam', 'blue-fox-07']) {
      expect(normalizeResumeCode(bad)).toBeNull();
    }
  });
});

describe('mergeSyncedProgress', () => {
  it('keeps every finished lesson and the newer last lesson', () => {
    expect(
      mergeSyncedProgress(
        { finishedIds: ['hello', 'output'], lastLessonId: 'variables' },
        { finishedIds: ['output', 'loops'], lastLessonId: 'arrays' },
      ),
    ).toEqual({ finishedIds: ['hello', 'output', 'loops'], lastLessonId: 'arrays' });
  });

  it('keeps the older last lesson when the newer copy has none', () => {
    expect(
      mergeSyncedProgress({ finishedIds: [], lastLessonId: 'loops' }, { finishedIds: [], lastLessonId: null })
        .lastLessonId,
    ).toBe('loops');
  });
});

describe('settings and avatar on a pass (ADR 0020)', () => {
  const settings = { calmMotion: true, textSize: 'large', theme: 'dark', readAloud: false, updatedAt: 1000 };

  it('accepts whole settings and a preset avatar, and drops anything else sent along', () => {
    expect(
      parseSyncedProgress({
        finishedIds: ['hello'],
        lastLessonId: null,
        settings: { ...settings, name: 'Sam' },
        avatarId: 'fox',
        nickname: 'Sam',
      }),
    ).toEqual({ finishedIds: ['hello'], lastLessonId: null, settings, avatarId: 'fox' });
  });

  it('rejects broken settings or an avatar that is not a preset', () => {
    for (const bad of [
      { settings: { ...settings, theme: 'neon' } },
      { settings: { ...settings, textSize: 'huge' } },
      { settings: { ...settings, calmMotion: 'yes' } },
      { settings: { ...settings, updatedAt: -1 } },
      { settings: { ...settings, updatedAt: 1.5 } },
      { settings: { calmMotion: true } },
      { settings: null },
      { avatarId: 'photo.png' },
      { avatarId: null },
    ]) {
      expect(parseSyncedProgress({ finishedIds: [], lastLessonId: null, ...bad })).toBeNull();
    }
  });

  it('keeps the settings changed last, whichever side they are on', () => {
    const older = { ...settings, theme: 'light', updatedAt: 500 } as const;
    const newer = { ...settings, updatedAt: 2000 } as const;
    const base = { finishedIds: [], lastLessonId: null };
    expect(mergeSyncedProgress({ ...base, settings: newer }, { ...base, settings: older }).settings).toEqual(
      newer,
    );
    expect(mergeSyncedProgress({ ...base, settings: older }, { ...base, settings: newer }).settings).toEqual(
      newer,
    );
    expect(mergeSyncedProgress({ ...base, settings: older }, base).settings).toEqual(older);
    expect(mergeSyncedProgress(base, base)).toEqual(base);
  });

  it('keeps an avatar unless the newer copy has another', () => {
    const base = { finishedIds: [], lastLessonId: null };
    expect(mergeSyncedProgress({ ...base, avatarId: 'fox' }, base).avatarId).toBe('fox');
  });
});
