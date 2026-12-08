import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Original, simple stroke icons used by the shell. Always decorative: pair with visible text or an aria-label. */
export type IconName =
  | 'menu'
  | 'close'
  | 'tip'
  | 'library'
  | 'speaker'
  | 'eye'
  | 'check'
  | 'play'
  | 'arrow-right'
  | 'retry'
  | 'star'
  | 'arrow-left'
  | 'chat'
  | 'lock'
  | 'no'
  | 'person'
  | 'send'
  | 'id-card'
  | 'sliders'
  | 'cloud-check'
  | 'download'
  | 'chevron-down';

const PATHS: Record<IconName, string> = {
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6L6 18',
  // light bulb: round top, short neck, two base lines
  tip: 'M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3zM9.5 19h5M10.5 21.5h3',
  // open book
  library: 'M3 5.5c3-1.3 6-1.3 9 .5 3-1.8 6-1.8 9-.5V19c-3-1.3-6-1.3-9 .5-3-1.8-6-1.8-9-.5zM12 6v13.5',
  // speaker with two waves
  speaker: 'M4 9.5h3.5L12 6v12l-4.5-3.5H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  play: 'M8 5.5v13l10.5-6.5z',
  'arrow-right': 'M4 12h15M13 6l6 6-6 6',
  // circular arrow
  retry: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4v4.5H9',
  star: 'M12 2.8l2.8 5.8 6.4.8-4.7 4.4 1.2 6.3L12 17l-5.7 3.1 1.2-6.3-4.7-4.4 6.4-.8z',
  'arrow-left': 'M20 12H5M11 6l-6 6 6 6',
  // speech bubble with a tail at the bottom left
  chat: 'M5 5h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 17h-9l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 5z',
  // padlock
  lock: 'M6 11h12v9.5H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  // circle with a slash
  no: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM6 6l12 12',
  // head and shoulders
  person: 'M12 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM5 20.5c.8-4 3.6-6 7-6s6.2 2 7 6',
  // paper plane
  send: 'M21 3L3 10.5l7 2.5 2.5 7zM10 13l11-10',
  // a card with a small face on the left and two lines of text on the right
  'id-card':
    'M3.5 5.5h17v13h-17zM8.5 10a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM6 15.5c.5-1.2 1.4-1.8 2.5-1.8s2 .6 2.5 1.8M13.5 10.5h4M13.5 13.5h3',
  // two sliders with knobs
  sliders: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 6v4M9 14v4',
  // a cloud with a check inside
  'cloud-check': 'M7 18.5h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7 9.5a4.5 4.5 0 0 0 0 9zM9.5 13.5l2 2 3.5-3.5',
  // an arrow down onto a tray
  download: 'M12 4v11M7 10.5l5 5 5-5M5 19.5h14',
  'chevron-down': 'M6.5 9.5l5.5 5.5 5.5-5.5',
};

@Component({
  selector: 'jic-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', class: 'jic-icon' },
  template: `
    <svg viewBox="0 0 24 24" [attr.width]="size()" [attr.height]="size()" focusable="false">
      <path [attr.d]="path()" [class.filled]="name() === 'play'" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }
    path {
      fill: none;
      stroke: currentColor;
      stroke-width: 2.25;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    path.filled {
      fill: currentColor;
    }
  `,
})
export class IconComponent {
  readonly name = input.required<IconName>();
  readonly size = input(24);
  protected readonly path = computed(() => PATHS[this.name()]);
}
