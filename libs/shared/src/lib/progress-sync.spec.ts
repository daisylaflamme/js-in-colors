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
