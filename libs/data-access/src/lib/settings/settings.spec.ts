import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideStore, Store } from '@ngrx/store';
import { provideSettings } from './settings.effects';
import {
  localSettingsStorage,
  parseSettings,
  SETTINGS_KEY,
  SETTINGS_STORAGE,
  type SettingsStorage,
} from './settings-storage';
import {
  initialSettings,
  nextTextSize,
  nextTheme,
  selectCalmMotion,
  selectTextSize,
  selectReadAloud,
  selectTheme,
  SettingsActions,
  settingsFeature,
  type SettingsState,
} from './settings.feature';

describe('settings reducer', () => {
  const reduce = settingsFeature.reducer;

  it('toggles calm motion and sets the text size', () => {
    let state = reduce(undefined, SettingsActions.calmMotionToggled());
    expect(state).toEqual({ calmMotion: true, textSize: 'normal', theme: 'auto', readAloud: false });
    state = reduce(state, SettingsActions.textSizeChanged({ textSize: 'larger' }));
    expect(state.textSize).toBe('larger');
    expect(reduce(state, SettingsActions.calmMotionToggled()).calmMotion).toBe(false);
  });

  it('replaces everything when settings are loaded', () => {
    const settings: SettingsState = { calmMotion: true, textSize: 'large', theme: 'dark', readAloud: false };
    expect(reduce(initialSettings, SettingsActions.loaded({ settings }))).toEqual(settings);
  });

  it('cycles the text size normal → large → larger → normal', () => {
    expect(nextTextSize('normal')).toBe('large');
    expect(nextTextSize('large')).toBe('larger');
    expect(nextTextSize('larger')).toBe('normal');
  });

  it('sets the theme and cycles it auto → light → dark → high contrast → auto', () => {
    expect(reduce(undefined, SettingsActions.themeChanged({ theme: 'dark' })).theme).toBe('dark');
    expect(nextTheme('auto')).toBe('light');
    expect(nextTheme('light')).toBe('dark');
    expect(nextTheme('dark')).toBe('high-contrast');
    expect(nextTheme('high-contrast')).toBe('auto');
  });
});

describe('settings storage', () => {
  it('falls back to the defaults for missing or broken values', () => {
    expect(parseSettings(null)).toEqual(initialSettings);
    expect(parseSettings({ calmMotion: 'yes', textSize: 'huge', theme: 'neon' })).toEqual(initialSettings);
    expect(parseSettings({ calmMotion: true, textSize: 'larger' })).toEqual({
      calmMotion: true,
      textSize: 'larger',
      theme: 'auto',
      readAloud: false,
    });
    expect(parseSettings({ readAloud: true }).readAloud).toBe(true);
    expect(parseSettings({ readAloud: 'yes' }).readAloud).toBe(false);
    expect(parseSettings({ theme: 'high-contrast' }).theme).toBe('high-contrast');
  });

  it('round-trips through localStorage and survives bad JSON or blocked storage', () => {
    localStorage.clear();
    const storage = localSettingsStorage(localStorage);
    storage.write({ calmMotion: true, textSize: 'large', theme: 'dark', readAloud: false });
    expect(storage.read()).toEqual({ calmMotion: true, textSize: 'large', theme: 'dark', readAloud: false });

    localStorage.setItem(SETTINGS_KEY, '{oops');
    expect(storage.read()).toEqual(initialSettings);

    const blocked = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('SecurityError');
      },
    } as unknown as Storage;
    expect(localSettingsStorage(blocked).read()).toEqual(initialSettings);
    expect(() => localSettingsStorage(blocked).write(initialSettings)).not.toThrow();
  });
});

describe('settings effects', () => {
  function setup(saved: SettingsState) {
    const written: SettingsState[] = [];
    const storage: SettingsStorage = { read: () => saved, write: (s) => written.push(s) };
    TestBed.configureTestingModule({
      providers: [provideStore(), provideSettings(), { provide: SETTINGS_STORAGE, useValue: storage }],
    });
    const store = TestBed.inject(Store);
    const root = TestBed.inject(DOCUMENT).documentElement;
    return { store, root, written };
  }

  afterEach(() => {
    document.documentElement.removeAttribute('data-motion');
    document.documentElement.removeAttribute('data-text-size');
    document.documentElement.removeAttribute('data-theme');
  });

  it('loads saved settings on start and applies them to <html>', () => {
    const { store, root, written } = setup({
      calmMotion: true,
      textSize: 'larger',
      theme: 'dark',
      readAloud: false,
    });
    expect(store.selectSignal(selectCalmMotion)()).toBe(true);
    expect(store.selectSignal(selectTextSize)()).toBe('larger');
    expect(root.getAttribute('data-motion')).toBe('calm');
    expect(root.getAttribute('data-text-size')).toBe('larger');
    expect(store.selectSignal(selectTheme)()).toBe('dark');
    expect(root.getAttribute('data-theme')).toBe('dark');
    expect(written).toEqual([]); // loading does not write back
  });

  it('saves and applies each change', () => {
    const { store, root, written } = setup(initialSettings);
    expect(root.hasAttribute('data-motion')).toBe(false);
    expect(root.hasAttribute('data-text-size')).toBe(false);

    store.dispatch(SettingsActions.calmMotionToggled());
    store.dispatch(SettingsActions.textSizeChanged({ textSize: 'large' }));
    expect(root.getAttribute('data-motion')).toBe('calm');
    expect(root.getAttribute('data-text-size')).toBe('large');

    store.dispatch(SettingsActions.calmMotionToggled());
    store.dispatch(SettingsActions.textSizeChanged({ textSize: 'normal' }));
    expect(root.hasAttribute('data-motion')).toBe(false);
    expect(root.hasAttribute('data-text-size')).toBe(false);
    expect(written).toEqual([
      { calmMotion: true, textSize: 'normal', theme: 'auto', readAloud: false },
      { calmMotion: true, textSize: 'large', theme: 'auto', readAloud: false },
      { calmMotion: false, textSize: 'large', theme: 'auto', readAloud: false },
      { calmMotion: false, textSize: 'normal', theme: 'auto', readAloud: false },
    ]);
  });

  it('puts an explicit theme on <html> and removes it for auto', () => {
    const { store, root, written } = setup(initialSettings);
    expect(root.hasAttribute('data-theme')).toBe(false);
    store.dispatch(SettingsActions.themeChanged({ theme: 'high-contrast', readAloud: false }));
    expect(root.getAttribute('data-theme')).toBe('high-contrast');
    store.dispatch(SettingsActions.themeChanged({ theme: 'auto', readAloud: false }));
    expect(root.hasAttribute('data-theme')).toBe(false);
    expect(written.map((s) => s.theme)).toEqual(['high-contrast', 'auto']);
  });

  it('saves Read to me (it changes nothing on <html>)', () => {
    const { store, root, written } = setup(initialSettings);
    store.dispatch(SettingsActions.readAloudToggled());
    expect(store.selectSignal(selectReadAloud)()).toBe(true);
    expect(written).toEqual([{ ...initialSettings, readAloud: true }]);
    expect(['data-motion', 'data-text-size', 'data-theme'].some((a) => root.hasAttribute(a))).toBe(false);
  });
});
