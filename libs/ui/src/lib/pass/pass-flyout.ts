import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ModalDialogDirective } from '../dialog/modal-dialog.directive';
import { IconComponent } from '../icon/icon';

export type PassFlyoutTab = 'pass' | 'settings';

let nextId = 0;

/**
 * The one flyout behind the header chip (docs/mockups/pass-and-settings.md): My Pass and
 * Settings. A right-hand panel with a scrim from sm up, a bottom sheet on phones.
 * A native <dialog> with ModalDialogDirective (focus trap, Esc, focus back to the chip).
 * The tabs are pressed buttons (project convention, no Angular Aria); the owner projects the
 * panel for `tab` and keeps `open` and `tab`.
 */
@Component({
  selector: 'jic-pass-flyout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ModalDialogDirective, IconComponent],
  templateUrl: './pass-flyout.html',
  styleUrl: './pass-flyout.scss',
})
export class PassFlyoutComponent {
  readonly open = input.required<boolean>();
  readonly tab = input<PassFlyoutTab>('pass');
  readonly returnFocusTo = input<HTMLElement | null>(null);
  /** The dialog's id, for aria-controls on the chip. */
  readonly dialogId = input(`jic-pass-flyout-${nextId++}`);

  readonly tabChanged = output<PassFlyoutTab>();
  readonly closed = output<void>();
}
