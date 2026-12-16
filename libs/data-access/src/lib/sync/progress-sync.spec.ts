import { TestBed } from '@angular/core/testing';
import type { Course, SyncedProgress } from '@jic/shared';
import { provideStore, Store } from '@ngrx/store';
import { CourseStore } from '../course.store';
import { LESSON_SOURCE } from '../lesson-source';
import {
  PROGRESS_SYNC,
  type ProgressSync,
  type SyncLoadResult,
  SyncRestingError,
  SyncUnknownCodeError,
} from '../progress/progress-sync';
import { provideSettings } from '../settings/settings.effects';
import { SETTINGS_STORAGE } from '../settings/settings-storage';
import {
  initialSettings,
  selectSettingsState,
  SettingsActions,
  type SettingsState,
} from '../settings/settings.feature';
import { memoryProgressStorage } from '../testing/memory-progress-storage';
import { httpProgressSync } from './http-progress-sync';
import { ProgressAutosave, providePassClaim, SYNC_DEBOUNCE_MS, SYNC_RETRY_MS } from './progress-autosave';
import { PassAccount } from './pass-account';
import { ResumeCodeRestore } from './resume-code-restore';

const course: Course = {
  lessons: [
    { id: 'hello', title: 'Hello', topic: 'Intro', concept: 'intro', status: 'ready' },
    { id: 'output', title: 'Say it', topic: 'Output', concept: 'string', status: 'ready' },
    { id: 'jars', title: 'Jars', topic: 'Variables', concept: 'variable', status: 'ready' },
    { id: 'loops', title: 'Loops', topic: 'Loops', concept: 'number', status: 'ready' },
  ],
};

/** Progress already on this device; `onServer` says whether the server issued its code. */
const here = (finishedIds: string[], lastLessonId: string | null = null, onServer = true) => ({
  v: 1,
  resumeCode: 'brave-otter-37',
  finishedIds,
  lastLessonId,
  codeOnServer: onServer,
});

/** A fake progress server: issues codes in turn, records saves, answers loads from `answer`. */
function fakeSync(answer: SyncLoadResult = { kind: 'not-found' }) {
  const saves: { code: string; progress: SyncedProgress }[] = [];
  const claims: SyncedProgress[] = [];
  const issued = ['red-owl-17', 'gold-yak-55'];
  const fail = { times: 0, resting: false, unknown: false, claimDelayMs: 0 };
  const failing = () => {
    if (fail.resting) throw new SyncRestingError();
    if (fail.times > 0) {
      fail.times--;
      throw new Error('down');
    }
  };
  const sync: ProgressSync = {
    load: vi.fn(async () => answer),
    claim: vi.fn(async (progress: SyncedProgress) => {
      if (fail.claimDelayMs) await new Promise((done) => setTimeout(done, fail.claimDelayMs));
      failing();
      claims.push(progress);
      return issued.shift() ?? 'last-code-99';
    }),
    save: vi.fn(async (code: string, progress: SyncedProgress) => {
      failing();
      if (fail.unknown) throw new SyncUnknownCodeError();
      saves.push({ code, progress });
    }),
  };
  return { sync, saves, claims, fail };
}

/** `settings`: also provide the settings store, starting from these saved settings. */
function setup(initial: unknown, sync: ProgressSync | null, settings?: SettingsState) {
  const memory = memoryProgressStorage(initial);
  TestBed.configureTestingModule({
    providers: [
      { provide: LESSON_SOURCE, useValue: { course, loaders: {} } },
      memory.provider,
      { provide: PROGRESS_SYNC, useValue: sync },
      ...(sync ? [providePassClaim()] : []),
      ...(settings
        ? [
            provideStore(),
            provideSettings(),
            { provide: SETTINGS_STORAGE, useValue: { read: () => settings, write: () => undefined } },
          ]
        : []),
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

  it('keeps the pass on the device without a progress server (the public site)', async () => {
    const { store, autosave, restore } = setup(here(['hello'], null, false), null);
    expect(store.syncAvailable()).toBe(false);
    expect(store.shownResumeCode()).toBe('brave-otter-37');
    store.markFinished('output');
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS * 5);
    expect(autosave.state()).toBe('off');
    // Only the pass logged out of on this device can come back (ADR 0021).
    expect(await restore.restore('blue-fox-42')).toBe('elsewhere');
    store.signOut();
    expect(await restore.restore('Brave Otter 37')).toBe('restored');
    expect(store.finishedIds()).toEqual(['hello', 'output']);
  });
  it('asks the server for a code only when the guest saves, then uses it (ADR 0021)', async () => {
    const { sync, saves, claims } = fakeSync();
    const { store, autosave, box } = setup(here(['hello'], null, false), sync);
    // A code made on this device (older saves) is only a label: the child is a guest.
    expect(store.shownResumeCode()).toBe('');
    expect(store.signedIn()).toBe(false);
    store.markOpened('output');
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS * 3);
    expect(sync.claim).not.toHaveBeenCalled();

    expect(await autosave.createPass()).toBe('created');
    expect(claims).toEqual([{ finishedIds: ['hello'], lastLessonId: 'output' }]);
    expect(store.resumeCode()).toBe('red-owl-17');
    expect(store.shownResumeCode()).toBe('red-owl-17');
    expect(store.signedIn()).toBe(true);
    expect(box.saved).toMatchObject({ resumeCode: 'red-owl-17', codeOnServer: true });
    expect(autosave.state()).toBe('saved');

    // Taking on the new code is not a change worth sending.
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS * 3);
    expect(saves).toEqual([]);

    store.markFinished('output');
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS);
    expect(saves).toEqual([
      { code: 'red-owl-17', progress: { finishedIds: ['hello', 'output'], lastLessonId: 'output' } },
    ]);
    expect(await autosave.createPass()).toBe('created');
    expect(sync.claim).toHaveBeenCalledTimes(1);
  });
  it('saves once after changes settle, including what was loaded at start', async () => {
    const { sync, saves } = fakeSync();
    const { store, autosave } = setup(here(['hello']), sync);
    expect(store.syncAvailable()).toBe(true);
    expect(store.shownResumeCode()).toBe('brave-otter-37');
    store.markFinished('output');
    store.markOpened('jars');
    expect(saves).toEqual([]);
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS);
    expect(saves).toEqual([
      { code: 'brave-otter-37', progress: { finishedIds: ['hello', 'output'], lastLessonId: 'jars' } },
    ]);
    expect(sync.claim).not.toHaveBeenCalled();
    expect(autosave.state()).toBe('saved');
  });

  it('never sends a guest, and stops sending after log out', async () => {
    const { sync, saves } = fakeSync();
    const { store } = setup(null, sync);
    store.markOpened('hello');
    store.markFinished('hello');
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS * 3);
    expect(sync.claim).not.toHaveBeenCalled();
    expect(sync.save).not.toHaveBeenCalled();

    TestBed.resetTestingModule();
    const second = fakeSync();
    const { store: loggedIn } = setup(here(['hello']), second.sync);
    loggedIn.signOut();
    loggedIn.markFinished('output');
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS * 3);
    expect(second.sync.save).not.toHaveBeenCalled();
    // Nothing is parked where the server keeps the pass.
    expect(loggedIn.parkedPass()).toBeNull();
    expect(saves).toEqual([]);
  });
  it('sends a change made while the claim was on its way', async () => {
    const { sync, saves, fail } = fakeSync();
    fail.claimDelayMs = SYNC_DEBOUNCE_MS * 3;
    const { store, autosave } = setup(null, sync);
    store.markOpened('hello');
    const created = autosave.createPass();
    store.markFinished('hello'); // while the claim is still waiting for the server
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS * 4);
    expect(await created).toBe('created');
    expect(sync.claim).toHaveBeenCalledTimes(1);
    expect(store.resumeCode()).toBe('red-owl-17');
    expect(saves.at(-1)).toEqual({
      code: 'red-owl-17',
      progress: { finishedIds: ['hello'], lastLessonId: 'hello' },
    });
  });
  it('keeps a code logged in to while a claim was on its way', async () => {
    const { sync, fail } = fakeSync({
      kind: 'found',
      progress: { finishedIds: ['jars'], lastLessonId: 'jars' },
    });
    fail.claimDelayMs = SYNC_DEBOUNCE_MS * 3;
    const { store, restore, autosave } = setup(here(['hello'], null, false), sync);
    const created = autosave.createPass(); // the claim starts
    expect(await restore.restore('blue-fox-42')).toBe('restored');
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS * 4); // the claim answers
    expect(await created).toBe('created');
    expect(sync.claim).toHaveBeenCalledTimes(1);
    expect(store.resumeCode()).toBe('blue-fox-42');
    expect(sync.save).toHaveBeenLastCalledWith('blue-fox-42', {
      finishedIds: ['hello', 'jars'],
      lastLessonId: 'jars',
    });
  });
  it('sends a later change that happens to match what the claim sent', async () => {
    const { sync, saves } = fakeSync();
    const { store, autosave } = setup(here(['hello'], 'hello', false), sync);
    await autosave.createPass(); // claimed with lastLessonId 'hello'
    store.markOpened('output');
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS);
    store.markOpened('hello'); // back to exactly what the claim sent
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS);
    expect(saves.map((s) => s.progress.lastLessonId)).toEqual(['output', 'hello']);
  });
  it('makes the device a guest again, keeping its progress, when the server forgot the code', async () => {
    const { sync, fail } = fakeSync();
    fail.unknown = true;
    const { store, autosave } = setup(here(['hello']), sync);
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS);
    expect(sync.save).toHaveBeenCalledWith('brave-otter-37', expect.anything());
    expect(sync.claim).not.toHaveBeenCalled();
    expect(store.signedIn()).toBe(false);
    expect(store.finishedIds()).toEqual(['hello']);
    expect(autosave.state()).toBe('off');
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

  it('says when the server asks to wait or is away while saving a new pass', async () => {
    const { sync, fail } = fakeSync();
    fail.resting = true;
    const { store, autosave } = setup(here(['hello'], null, false), sync);
    expect(await autosave.createPass()).toBe('resting');
    fail.resting = false;
    fail.times = 1;
    expect(await autosave.createPass()).toBe('offline');
    expect(store.shownResumeCode()).toBe('');
    expect(await autosave.createPass()).toBe('created');
    expect(store.shownResumeCode()).toBe('red-owl-17');
  });
  it('brings progress back under a typed code and keeps this device’s too', async () => {
    const { sync, saves } = fakeSync({
      kind: 'found',
      progress: { finishedIds: ['output', 'jars', 'gone-lesson'], lastLessonId: 'loops' },
    });
    const { store, box, restore } = setup(here(['hello'], 'output', false), sync);
    expect(await restore.restore('  Blue Fox 42 ')).toBe('restored');
    expect(sync.load).toHaveBeenCalledWith('blue-fox-42');
    expect(store.resumeCode()).toBe('blue-fox-42');
    expect(store.shownResumeCode()).toBe('blue-fox-42');
    expect(store.finishedIds()).toEqual(['hello', 'output', 'jars']);
    expect(store.lastLessonId()).toBe('loops');
    expect(box.saved).toMatchObject({
      resumeCode: 'blue-fox-42',
      finishedIds: ['hello', 'output', 'jars'],
      codeOnServer: true,
    });

    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS);
    expect(saves.at(-1)).toEqual({
      code: 'blue-fox-42',
      progress: { finishedIds: ['hello', 'output', 'jars'], lastLessonId: 'loops' },
    });
    // The restored code came from the server: no new code is asked for.
    expect(sync.claim).not.toHaveBeenCalled();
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

describe('PassAccount (ADR 0021)', () => {
  it('saves a guest to a pass on the device, logs out and logs back in, without a server', async () => {
    setup(null, null);
    const store = TestBed.inject(CourseStore);
    const account = TestBed.inject(PassAccount);
    store.markFinished('hello');
    expect(await account.create()).toBe('created');
    const code = store.shownResumeCode();
    expect(code).not.toBe('');
    account.logOut();
    expect(store.signedIn()).toBe(false);
    expect(await account.logIn('blue-fox-42')).toBe('elsewhere');
    expect(await account.logIn(code)).toBe('restored');
    expect(store.finishedIds()).toEqual(['hello']);
    expect(await account.logIn(code)).toBe('restored'); // already logged in to it: no change
    expect(store.shownResumeCode()).toBe(code);
  });

  it('asks the server for the pass where there is one', async () => {
    const { sync } = fakeSync();
    setup(null, sync);
    const account = TestBed.inject(PassAccount);
    expect(await account.create()).toBe('created');
    expect(TestBed.inject(CourseStore).shownResumeCode()).toBe('red-owl-17');
    expect(await account.create()).toBe('created');
    expect(sync.claim).toHaveBeenCalledTimes(1);
  });
});

describe('settings on a pass (ADR 0020)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const chosen: SettingsState = { ...initialSettings, theme: 'dark', textSize: 'larger', updatedAt: 1_000 };

  it('sends settings only once the child has changed one, and each later change', async () => {
    const { sync, saves } = fakeSync();
    setup(here(['hello']), sync, initialSettings);
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS);
    expect(saves.at(-1)?.progress).toEqual({ finishedIds: ['hello'], lastLessonId: null });

    TestBed.inject(Store).dispatch(SettingsActions.themeChanged('dark', 2_000));
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS);
    expect(saves.at(-1)?.progress).toEqual({
      finishedIds: ['hello'],
      lastLessonId: null,
      settings: { ...initialSettings, theme: 'dark', updatedAt: 2_000 },
    });
    expect(saves).toHaveLength(2);
  });

  it('keeps a guest who changed settings off the server', async () => {
    const { sync } = fakeSync();
    setup(here(['hello'], null, false), sync, initialSettings);
    TestBed.inject(Store).dispatch(SettingsActions.calmMotionToggled(5));
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS * 3);
    expect(sync.claim).not.toHaveBeenCalled();
    expect(sync.save).not.toHaveBeenCalled();
  });
  it('lets the settings on the pass win when it comes back', async () => {
    const { sync, saves } = fakeSync({
      kind: 'found',
      progress: { finishedIds: ['jars'], lastLessonId: null, settings: chosen },
    });
    const mine = { ...initialSettings, theme: 'light' as const, updatedAt: 9_999 };
    const { restore } = setup(here(['hello']), sync, mine);
    expect(await restore.restore('blue-fox-42')).toBe('restored');
    expect(TestBed.inject(Store).selectSignal(selectSettingsState)()).toEqual(chosen);
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS);
    expect(saves.at(-1)).toEqual({
      code: 'blue-fox-42',
      progress: { finishedIds: ['hello', 'jars'], lastLessonId: null, settings: chosen },
    });
  });

  it('keeps this device’s settings when the pass has none', async () => {
    const { sync } = fakeSync({ kind: 'found', progress: { finishedIds: ['jars'], lastLessonId: null } });
    const { restore } = setup(here(['hello']), sync, chosen);
    await restore.restore('blue-fox-42');
    expect(TestBed.inject(Store).selectSignal(selectSettingsState)()).toEqual(chosen);
  });

  it('tries a failed save again when the device is back online', async () => {
    const { sync, saves, fail } = fakeSync();
    fail.times = 4;
    const { autosave } = setup(here(['hello']), sync);
    await vi.advanceTimersByTimeAsync(SYNC_DEBOUNCE_MS + SYNC_RETRY_MS * 7);
    expect(autosave.state()).toBe('offline');
    expect(saves).toEqual([]);
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(0);
    expect(autosave.state()).toBe('saved');
    expect(saves).toHaveLength(1);
    // Online again while everything is saved: nothing to send.
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(0);
    expect(saves).toHaveLength(1);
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
    await expect(httpProgressSync('/p', respond(404)).save('blue-fox-42', empty)).rejects.toBeInstanceOf(
      SyncUnknownCodeError,
    );
  });

  it('asks for a new code with lesson ids only, and checks what comes back', async () => {
    const ok = respond(201, { code: 'red-owl-17' });
    const progress = { finishedIds: ['hello'], lastLessonId: 'output' };
    expect(
      await httpProgressSync('/api/progress', ok).claim({ ...progress, name: 'Sam' } as SyncedProgress),
    ).toBe('red-owl-17');
    const [url, init] = ok.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/progress');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual(progress);
    await expect(httpProgressSync('/p', respond(429)).claim(progress)).rejects.toBeInstanceOf(
      SyncRestingError,
    );
    await expect(httpProgressSync('/p', respond(503)).claim(progress)).rejects.toThrow();
    await expect(httpProgressSync('/p', respond(201, { code: '<b>' })).claim(progress)).rejects.toThrow();
  });

  it('sends settings and the avatar field by field, and loads them back', async () => {
    const settings = {
      calmMotion: true,
      textSize: 'large',
      theme: 'dark',
      readAloud: true,
      updatedAt: 3,
    } as const;
    const ok = respond(204);
    await httpProgressSync('/p', ok).save('blue-fox-42', {
      finishedIds: ['hello'],
      lastLessonId: null,
      settings: { ...settings, nickname: 'Sam' } as typeof settings,
      avatarId: 'fox',
    });
    const [, init] = ok.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      finishedIds: ['hello'],
      lastLessonId: null,
      settings,
      avatarId: 'fox',
    });
    const found = respond(200, { finishedIds: [], lastLessonId: 'hello', settings });
    expect(await httpProgressSync('/p', found).load('blue-fox-42')).toEqual({
      kind: 'found',
      progress: { finishedIds: [], lastLessonId: 'hello', settings },
    });
  });
});
