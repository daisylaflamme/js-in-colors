import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { AVATAR_ART, AVATAR_SIZE, type AvatarFill, type AvatarId, DEFAULT_AVATAR } from '@jic/shared';

const FILLS: Record<AvatarFill, string> = {
  object: 'var(--color-object)',
  surface: 'var(--color-surface)',
  ink: 'var(--color-ink)',
  none: 'none',
};

/**
 * The Explorer Pass picture (a preset avatar, never a photo). Decorative (aria-hidden): the code
 * or a label beside it carries the meaning. Drawn from AVATAR_ART (@jic/shared), the same parts
 * the pass picture PNG uses.
 */
@Component({
  selector: 'jic-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', class: 'jic-avatar' },
  template: `
    <svg [attr.viewBox]="viewBox" [attr.width]="size()" [attr.height]="size()" focusable="false">
      @for (part of parts(); track $index) {
        <path [attr.d]="part.d" [style.fill]="part.fill" [class.plain]="!part.outline" />
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }
    path {
      stroke: var(--color-ink);
      stroke-width: 1.75;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    path.plain {
      stroke: none;
    }
  `,
})
export class AvatarComponent {
  readonly avatarId = input<AvatarId>(DEFAULT_AVATAR);
  /** Width and height in px. */
  readonly size = input(48);

  protected readonly viewBox = `0 0 ${AVATAR_SIZE} ${AVATAR_SIZE}`;
  protected readonly parts = computed(() =>
    AVATAR_ART[this.avatarId()].map((p) => ({ d: p.d, fill: FILLS[p.fill], outline: p.outline ?? true })),
  );
}
