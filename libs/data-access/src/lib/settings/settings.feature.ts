import { type TextSize, type Theme, TEXT_SIZES, THEMES } from '@jic/shared';
import { createActionGroup, createFeature, createReducer, on, props } from '@ngrx/store';

// The lists live in @jic/shared: a pass carries the same settings to the server (ADR 0020).
export { TEXT_SIZES, THEMES, type TextSize, type Theme };

/** What the Theme button says (Home and the lesson menu). The word, not a color, carries the meaning. */
export const THEME_WORDS: Record<Theme, string> = {
  auto: 'Auto',
  light: 'Light',
  dark: 'Dark',
  'high-contrast': 'High contrast',
};

/** App-wide settings (ADR 0002: cross-cutting state lives in the classic Store). */
export interface SettingsState {
  /** In-app "Calm motion". Adds calm on top of the device's reduced-motion setting, never removes it. */
  readonly calmMotion: boolean;
  readonly textSize: TextSize;
  readonly theme: Theme;
  /** "Read to me": each lesson scene is read aloud when it appears (where the browser can speak). */
  readonly readAloud: boolean;
  /**
   * When the child last changed a setting (ms since the epoch; 0 = never). With sync, the
   * settings changed last win across devices (ADR 0020).
   */
  readonly updatedAt: number;
}

export const initialSettings: SettingsState = {
  calmMotion: false,
  textSize: 'normal',
  theme: 'auto',
  readAloud: false,
  updatedAt: 0,
};

/** A change the child made now (`at` can be given, for tests). */
const changedAt = (at: number = Date.now()) => ({ at });

export const SettingsActions = createActionGroup({
  source: 'Settings',
  events: {
    /** Saved settings were read on start (or defaults, if there were none). */
    Loaded: props<{ settings: SettingsState }>(),
    /** A pass brought its settings to this device (restore): they win, and are saved here. */
    'Pass Settings Applied': props<{ settings: SettingsState }>(),
    'Calm Motion Toggled': changedAt,
    'Text Size Changed': (textSize: TextSize, at: number = Date.now()) => ({ textSize, at }),
    'Theme Changed': (theme: Theme, at: number = Date.now()) => ({ theme, at }),
    'Read Aloud Toggled': changedAt,
  },
});

/** The next step of the Text size button: normal → large → larger → normal. */
export function nextTextSize(size: TextSize): TextSize {
  return TEXT_SIZES[(TEXT_SIZES.indexOf(size) + 1) % TEXT_SIZES.length];
}

/** The next step of the Theme button: auto → light → dark → high contrast → auto. */
export function nextTheme(theme: Theme): Theme {
  return THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
}

export const settingsFeature = createFeature({
  name: 'settings',
  reducer: createReducer(
    initialSettings,
    on(SettingsActions.loaded, SettingsActions.passSettingsApplied, (_state, { settings }) => settings),
    on(SettingsActions.calmMotionToggled, (state, { at }) => ({
      ...state,
      calmMotion: !state.calmMotion,
      updatedAt: at,
    })),
    on(SettingsActions.textSizeChanged, (state, { textSize, at }) => ({ ...state, textSize, updatedAt: at })),
    on(SettingsActions.themeChanged, (state, { theme, at }) => ({ ...state, theme, updatedAt: at })),
    on(SettingsActions.readAloudToggled, (state, { at }) => ({
      ...state,
      readAloud: !state.readAloud,
      updatedAt: at,
    })),
  ),
});

export const { selectSettingsState, selectCalmMotion, selectTextSize, selectTheme, selectReadAloud } =
  settingsFeature;
