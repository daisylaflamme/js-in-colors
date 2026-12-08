import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { AvatarId } from '@jic/shared';
import { IconComponent } from '../icon/icon';
import { AvatarComponent } from './avatar';

/**
 * The header chip that opens My Pass and Settings (mockups 39, 40): avatar + code + chevron from
 * sm up, avatar only on phones (the code stays in the name for screen readers).
 * Use on a native button: <button type="button" jic-pass-chip [code]="..." [expanded]="...">.
 *
 * With no code (prerendered, or before the server issues one) it says "My pass". Only text
 * changes, never the structure, so the prerendered chip hydrates whatever the code turns out to be.
 */
@Component({
  selector: 'button[jic-pass-chip]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, IconComponent],
  host: {
    type: 'button',
    class: 'jic-pass-chip',
    'aria-haspopup': 'dialog',
    '[attr.aria-expanded]': 'expanded()',
  },
  template: `
    <jic-avatar [avatarId]="avatarId()" [size]="36" />
    <span class="u-visually-hidden">{{ code() ? 'My pass: ' : '' }}</span>
    <span class="code" [class.plain]="!code()">{{ code() || 'My pass' }}</span>
    <jic-icon class="chevron" name="chevron-down" [size]="20" />
  `,
  styleUrl: './pass-chip.scss',
})
export class PassChipComponent {
  /** The pass code, e.g. swift-dog-11. Empty: none yet ("My pass"). */
  readonly code = input('');
  readonly avatarId = input<AvatarId>('fox');
  /** The flyout is open. */
  readonly expanded = input(false);
}
