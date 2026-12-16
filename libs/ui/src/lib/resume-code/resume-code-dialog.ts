import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  type ElementRef,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { AvatarId } from '@jic/shared';
import { ModalDialogDirective } from '../dialog/modal-dialog.directive';
import { IconComponent } from '../icon/icon';
import { AvatarComponent } from '../pass/avatar';

/** Where a "use my code" try stands. The owner sets it after `submitted`. */
export type ResumeCodeStatus =
  'idle' | 'busy' | 'invalid' | 'not-found' | 'elsewhere' | 'resting' | 'offline';

/** What the child reads for each problem: short, kind, and saying what to do next. */
export const RESUME_CODE_MESSAGES: Record<Exclude<ResumeCodeStatus, 'idle' | 'busy'>, string> = {
  invalid: 'That does not look like a pass code. A code looks like swift-dog-11.',
  'not-found': 'That pass did not work. Check each word and the number.',
  // A build without sync (the public demo): passes stay on the device that made them (ADR 0021).
  elsewhere: 'That pass did not work here. On this site, a pass only works on the device that made it.',
  resting: 'Lots of tries! Wait a minute, then try again.',
  offline: 'We could not reach your saved progress right now. Try again later.',
};

let nextId = 0;

/**
 * Log in with a pass: "I have a pass" and "Use a different pass" (ADR 0018, 0021,
 * docs/mockups/pass-and-settings.md): a modal form to bring a pass to this device. Finished lessons from both are kept, and this device then uses that pass.
 * Presentational: emits the typed text; the owner checks it and reports back through `status`,
 * then sets `welcomeCode` to show the "Welcome back" step.
 * Problems are announced (role="alert"), tied to the field (aria-invalid, aria-describedby),
 * and shown with an icon as well as color.
 */
@Component({
  selector: 'jic-resume-code-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ModalDialogDirective, IconComponent, AvatarComponent],
  templateUrl: './resume-code-dialog.html',
  styleUrl: './resume-code-dialog.scss',
})
export class ResumeCodeDialogComponent {
  readonly open = input.required<boolean>();
  readonly returnFocusTo = input<HTMLElement | null>(null);
  readonly status = input<ResumeCodeStatus>('idle');
  /** The code this device uses now, shown so the child knows what changes. */
  readonly currentCode = input<string>();
  /** Set after a pass came back: the dialog says welcome instead of showing the form. */
  readonly welcomeCode = input('');
  readonly avatarId = input<AvatarId>('fox');

  /** The text the child typed (the owner normalizes and checks it). */
  readonly submitted = output<string>();
  readonly closed = output<void>();

  protected readonly titleId = `jic-resume-title-${nextId}`;
  protected readonly inputId = `jic-resume-input-${nextId}`;
  protected readonly hintId = `jic-resume-hint-${nextId}`;
  protected readonly errorId = `jic-resume-error-${nextId++}`;

  protected readonly text = signal('');
  protected readonly busy = computed(() => this.status() === 'busy');
  protected readonly message = computed(() => {
    const status = this.status();
    return status === 'idle' || status === 'busy' ? '' : RESUME_CODE_MESSAGES[status];
  });

  private readonly done = viewChild<ElementRef<HTMLButtonElement>>('done');

  constructor() {
    // A fresh, empty form each time it opens.
    effect(() => {
      if (this.open()) untracked(() => this.text.set(''));
    });
    // The form is replaced by the welcome step: focus moves to its button (it would be lost).
    effect(() => this.done()?.nativeElement.focus());
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.busy()) return;
    this.submitted.emit(this.text());
  }
}
