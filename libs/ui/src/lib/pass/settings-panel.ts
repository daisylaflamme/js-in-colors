import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IconComponent } from '../icon/icon';

/** The same words as the settings store (@jic/data-access); ui only knows the strings. */
export type PanelTextSize = 'normal' | 'large' | 'larger';
export type PanelTheme = 'auto' | 'light' | 'dark' | 'high-contrast';

export const TEXT_SIZE_CHOICES: readonly { readonly value: PanelTextSize; readonly word: string }[] = [
  { value: 'normal', word: 'Normal' },
  { value: 'large', word: 'Big' },
  { value: 'larger', word: 'Bigger' },
];

/** `auto` (follow the device) is the default and has no tile: picking one overrides it. */
export const THEME_CHOICES: readonly {
  readonly value: Exclude<PanelTheme, 'auto'>;
  readonly word: string;
}[] = [
  { value: 'light', word: 'Light' },
  { value: 'dark', word: 'Dark' },
  { value: 'high-contrast', word: 'High contrast' },
];

let nextId = 0;

/**
 * "Make it comfy" (mockups 34, 36, 38): Calm motion, Text size, Colors and Read to me.
 * Presentational: shows the values it gets and emits what the child picked; the owner saves.
 * Switches are buttons with role="switch"; the size and color choices are pressed buttons in a
 * labelled group. Every choice has a word, never only a color.
 */
@Component({
  selector: 'jic-settings-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { class: 'jic-settings-panel' },
  templateUrl: './settings-panel.html',
  styleUrl: './settings-panel.scss',
})
export class SettingsPanelComponent {
  readonly calmMotion = input(false);
  readonly textSize = input<PanelTextSize>('normal');
  readonly theme = input<PanelTheme>('auto');
  readonly readAloud = input(false);
  /** The browser can speak. Without it the Read to me row is not shown. */
  readonly readAloudAvailable = input(true);
  /** The footer line, e.g. "Saved to your pass" or "Saved on this device". */
  readonly savedText = input('Saved on this device');

  readonly calmMotionToggled = output<void>();
  readonly textSizeChanged = output<PanelTextSize>();
  readonly themeChanged = output<PanelTheme>();
  readonly readAloudToggled = output<void>();

  protected readonly sizes = TEXT_SIZE_CHOICES;
  protected readonly themes = THEME_CHOICES;
  private readonly id = nextId++;
  protected readonly titleId = `jic-settings-title-${this.id}`;
  protected readonly ids = {
    calm: `jic-settings-calm-${this.id}`,
    calmHint: `jic-settings-calm-hint-${this.id}`,
    size: `jic-settings-size-${this.id}`,
    sizeHint: `jic-settings-size-hint-${this.id}`,
    colors: `jic-settings-colors-${this.id}`,
    colorsHint: `jic-settings-colors-hint-${this.id}`,
    read: `jic-settings-read-${this.id}`,
    readHint: `jic-settings-read-hint-${this.id}`,
  };
}
