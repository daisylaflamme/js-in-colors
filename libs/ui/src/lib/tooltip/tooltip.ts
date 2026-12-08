import { ChangeDetectionStrategy, Component, input } from '@angular/core';

let nextId = 0;

/** A fresh id for a tooltip, to put in the trigger's aria-describedby. */
export function tooltipId(): string {
  return `jic-tooltip-${nextId++}`;
}

/**
 * A small tooltip bubble (role="tooltip"). Presentational: the owner decides when it is open
 * (hover, keyboard focus and tap, closed by Esc; never hover only) and points its trigger at it
 * with aria-describedby. It stays in the page while closed, so the description is always there
 * for screen readers. Position it from the owner's styles (it is absolutely placed, above the
 * centre of its nearest positioned parent by default).
 */
@Component({
  selector: 'jic-tooltip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'tooltip',
    class: 'jic-tooltip',
    '[id]': 'tooltipId()',
    '[class.open]': 'open()',
  },
  template: `
    <span class="title">{{ title() }}</span>
    @if (detail()) {
      <span class="detail"><span class="u-visually-hidden">, </span>{{ detail() }}</span>
    }
  `,
  styles: `
    :host {
      position: absolute;
      z-index: 2;
      inset-block-end: calc(100% + 0.5rem);
      inset-inline-start: 50%;
      display: none;
      inline-size: max-content;
      max-inline-size: min(16rem, 80vw);
      padding: var(--space-2) var(--space-3);
      border: var(--border-width) solid var(--color-border);
      border-radius: var(--radius-chip);
      background: var(--color-bg-raised);
      box-shadow: var(--shadow-popover);
      color: var(--color-text);
      font-family: var(--font-body);
      font-size: var(--text-small);
      line-height: 1.3;
      text-align: center;
      transform: translateX(-50%);
      pointer-events: none;
    }
    :host(.open) {
      display: grid;
    }
    .title {
      font-weight: var(--font-weight-heavy);
    }
    .detail {
      color: var(--color-text-muted);
      font-weight: var(--font-weight-bold);
    }
  `,
})
export class TooltipComponent {
  readonly tooltipId = input.required<string>();
  readonly title = input.required<string>();
  /** A second line, e.g. the JavaScript topic. */
  readonly detail = input<string>();
  readonly open = input(false);
}
