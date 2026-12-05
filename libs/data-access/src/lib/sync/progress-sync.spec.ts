import { TestBed } from '@angular/core/testing';
import type { Course, SyncedProgress } from '@jic/shared';
import { CourseStore } from '../course.store';
import { LESSON_SOURCE } from '../lesson-source';
import {
  PROGRESS_SYNC,
  type ProgressSync,
  type SyncLoadResult,
  SyncRestingError,
} from '../progress/progress-sync';
import { memoryProgressStorage } from '../testing/memory-progress-storage';
import { httpProgressSync } from './http-progress-sync';
import { ProgressAutosave, SYNC_DEBOUNCE_MS, SYNC_RETRY_MS } from './progress-autosave';
import { ResumeCodeRestore } from './resume-code-restore';

const course: Course = {
  lessons: [
    { id: 'hello', title: 'Hello', topic: 'Intro', concept: 'intro', status: 'ready' },
    { id: 'output', title: 'Say it', topic: 'Output', concept: 'string', status: 'ready' },
    { id: 'jars', title: 'Jars', topic: 'Variables', concept: 'variable', status: 'ready' },
    { id: 'loops', title: 'Loops', topic: 'Loops', concept: 'number', status: 'ready' },
  ],
};

const here = (finishedIds: string[], lastLessonId: string | null = null) => ({
  v: 1,
  resumeCode: 'brave-otter-37',
  finishedIds,
  lastLessonId,
});

/** A fake progress server: records saves, answers loads from `answer`. */
function fakeSync(answer: SyncLoadResult = { kind: 'not-found' }) {
  const saves: { code: string; progress: SyncedProgress }[] = [];
  const fail = { times: 0, resting: false };
  const sync: ProgressSync = {
    load: vi.fn(async () => answer),
    save: vi.fn(async (code: string, progress: SyncedProgress) => {
      if (fail.resting) throw new SyncRestingError();
      if (fail.times > 0) {
        fail.times--;
        throw new Error('down');
      }
      saves.push({ code, progress });
    }),
  };
  return { sync, saves, fail };
}

function setup(initial: unknown, sync: ProgressSync | null) {
  const memory = memoryProgressStorage(initial);
  TestBed.configureTestingModule({
    providers: [
      { provide: LESSON_SOURCE, useValue: { course, loaders: {} } },
      memory.provider,
      { provide: PROGRESS_SYNC, useValue: sync },
    ],
  });
  const store = TestBed.inject(CourseStore);
  const autosave = TestBed.inject(ProgressAutosave);
  autosave.start(); // what provideProgressSync() does at start-up
  return { store, autosave, box: memory.box, restore: TestBed.inject(ResumeCodeRestore) };
}

describe('resume-code sync: autosave and restore', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('does nothing without a progress server (the public site)', async () => {
    const { store, autosave, restore } = setup(here(['hello']), null);
    expect(store.syncAvailable()).toBe(false);
    store.markFinished('output');
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS * 5);
    expect(autosave.state()).toBe('off');
    expect(await restore.restore('blue-fox-42')).toBe('offline');
  });

  it('saves once after changes settle, including what was loaded at start', async () => {
    const { sync, saves } = fakeSync();
    const { store, autosave } = setup(here(['hello']), sync);
    expect(store.syncAvailable()).toBe(true);
    store.markFinished('output');
    store.markOpened('jars');
    expect(saves).toEqual([]);
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS);
    expect(saves).toEqual([
      { code: 'brave-otter-37', progress: { finishedIds: ['hello', 'output'], lastLessonId: 'jars' } },
    ]);
    expect(autosave.state()).toBe('saved');
  });

  it('keeps a brand-new visitor off the server until they do something', async () => {
    const { sync, saves } = fakeSync();
    const { store } = setup(null, sync);
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS * 2);
    expect(saves).toEqual([]);
    store.markOpened('hello');
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS);
    expect(saves).toHaveLength(1);
  });

  it('retries a failed save with growing waits, then says offline', async () => {
    const { sync, saves, fail } = fakeSync();
    fail.times = 10;
    const { store, autosave } = setup(here(['hello']), sync);
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS);
    expect(autosave.state()).toBe('saving');
    await vi.advanceTimersByTimeAsync(SYNC_RETRY_MS * (1 + 2 + 4));
    expect(sync.save).toHaveBeenCalledTimes(4);
    expect(autosave.state()).toBe('offline');
    expect(saves).toEqual([]);

    fail.times = 1;
    store.markFinished('output');
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS + SYNC_RETRY_MS);
    expect(autosave.state()).toBe('saved');
    expect(saves).toHaveLength(1);
  });

  it('does not retry when the server asks to wait', async () => {
    const { sync, fail } = fakeSync();
    fail.resting = true;
    const { autosave } = setup(here(['hello']), sync);
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS + SYNC_RETRY_MS * 8);
    expect(sync.save).toHaveBeenCalledTimes(1);
    expect(autosave.state()).toBe('offline');
  });

  it('brings progress back under a typed code and keeps this device’s too', async () => {
    const { sync, saves } = fakeSync({
      kind: 'found',
      progress: { finishedIds: ['output', 'jars', 'gone-lesson'], lastLessonId: 'loops' },
    });
    const { store, box, restore } = setup(here(['hello'], 'output'), sync);
    expect(await restore.restore('  Blue Fox 42 ')).toBe('restored');
    expect(sync.load).toHaveBeenCalledWith('blue-fox-42');
    expect(store.resumeCode()).toBe('blue-fox-42');
    expect(store.finishedIds()).toEqual(['hello', 'output', 'jars']);
    expect(store.lastLessonId()).toBe('loops');
    expect(box.saved).toMatchObject({ resumeCode: 'blue-fox-42', finishedIds: ['hello', 'output', 'jars'] });

    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS);
    expect(saves.at(-1)).toEqual({
      code: 'blue-fox-42',
      progress: { finishedIds: ['hello', 'output', 'jars'], lastLessonId: 'loops' },
    });
  });

  it('changes nothing when the code is wrong, unknown, or the server is busy or away', async () => {
    for (const [answer, expected] of [
      [{ kind: 'not-found' }, 'not-found'],
      [{ kind: 'resting' }, 'resting'],
      [{ kind: 'offline' }, 'offline'],
    ] as const) {
      TestBed.resetTestingModule();
      const { store, restore } = setup(here(['hello']), fakeSync(answer).sync);
      expect(await restore.restore('blue-fox-42')).toBe(expected);
      expect(store.resumeCode()).toBe('brave-otter-37');
      expect(store.finishedIds()).toEqual(['hello']);
    }
    TestBed.resetTestingModule();
    const { sync } = fakeSync();
    const { restore } = setup(here([]), sync);
    expect(await restore.restore('my name is Sam')).toBe('invalid');
    expect(sync.load).not.toHaveBeenCalled();
  });
});

describe('httpProgressSync', () => {
  const respond = (status: number, body?: unknown) =>
    vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status }));

  it('loads progress and tells apart not found, busy and away', async () => {
    const ok = respond(200, { finishedIds: ['hello'], lastLessonId: null });
    expect(await httpProgressSync('/api/progress', ok).load('blue-fox-42')).toEqual({
      kind: 'found',
      progress: { finishedIds: ['hello'], lastLessonId: null },
    });
    expect(ok).toHaveBeenCalledWith(
      '/api/progress/blue-fox-42',
      expect.objectContaining({ cache: 'no-store' }),
    );
    expect(await httpProgressSync('/p', respond(404)).load('blue-fox-42')).toEqual({ kind: 'not-found' });
    expect(await httpProgressSync('/p', respond(429)).load('blue-fox-42')).toEqual({ kind: 'resting' });
    expect(await httpProgressSync('/p', respond(500)).load('blue-fox-42')).toEqual({ kind: 'offline' });
    expect(await httpProgressSync('/p', respond(200, { name: 'Sam' })).load('blue-fox-42')).toEqual({
      kind: 'offline',
    });
    const down = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await httpProgressSync('/p', down).load('blue-fox-42')).toEqual({ kind: 'offline' });
  });

  it('saves lesson ids only, and says when the server did not keep them', async () => {
    const ok = respond(204);
    await httpProgressSync('/api/progress', ok).save('blue-fox-42', {
      finishedIds: ['hello'],
      lastLessonId: 'output',
    });
    const [url, init] = ok.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/progress/blue-fox-42');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ finishedIds: ['hello'], lastLessonId: 'output' });
    const empty = { finishedIds: [], lastLessonId: null };
    await expect(httpProgressSync('/p', respond(429)).save('blue-fox-42', empty)).rejects.toBeInstanceOf(
      SyncRestingError,
    );
    await expect(httpProgressSync('/p', respond(500)).save('blue-fox-42', empty)).rejects.toThrow();
  });
});
