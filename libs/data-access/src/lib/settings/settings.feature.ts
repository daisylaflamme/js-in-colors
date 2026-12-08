import { createActionGroup, createFeature, createReducer, emptyProps, on, props } from '@ngrx/store';

export const TEXT_SIZES = ['normal', 'large', 'larger'] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

/** `auto` follows the device (prefers-color-scheme, prefers-contrast); the others win over it (ADR 0005). */
export const THEMES = ['auto', 'light', 'dark', 'high-contrast'] as const;
export type Theme = (typeof THEMES)[number];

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
}

export const initialSettings: SettingsState = {
  calmMotion: false,
  textSize: 'normal',
  theme: 'auto',
  readAloud: false,
};

export const SettingsActions = createActionGroup({
  source: 'Settings',
  events: {
    /** Saved settings were read on start (or defaults, if there were none). */
    Loaded: props<{ settings: SettingsState }>(),
    'Calm Motion Toggled': emptyProps(),
    'Text Size Changed': props<{ textSize: TextSize }>(),
    'Theme Changed': props<{ theme: Theme }>(),
    'Read Aloud Toggled': emptyProps(),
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
    on(SettingsActions.loaded, (_state, { settings }) => settings),
    on(SettingsActions.calmMotionToggled, (state) => ({ ...state, calmMotion: !state.calmMotion })),
    on(SettingsActions.textSizeChanged, (state, { textSize }) => ({ ...state, textSize })),
    on(SettingsActions.themeChanged, (state, { theme }) => ({ ...state, theme })),
    on(SettingsActions.readAloudToggled, (state) => ({ ...state, readAloud: !state.readAloud })),
  ),
});

export const { selectSettingsState, selectCalmMotion, selectTextSize, selectTheme, selectReadAloud } =
  settingsFeature;
