import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { ModalDialogDirective } from '../dialog/modal-dialog.directive';
import { IconComponent } from '../icon/icon';

/** Where a "use my code" try stands. The owner sets it after `submitted`. */
export type ResumeCodeStatus = 'idle' | 'busy' | 'invalid' | 'not-found' | 'resting' | 'offline';

/** What the child reads for each problem: short, kind, and saying what to do next. */
export const RESUME_CODE_MESSAGES: Record<Exclude<ResumeCodeStatus, 'idle' | 'busy'>, string> = {
  invalid: 'That does not look like a resume code. A code looks like blue-fox-42.',
  'not-found': 'We could not find that code. Check each word and the number.',
  resting: 'Lots of tries! Wait a minute, then try again.',
  offline: 'We could not reach your saved progress right now. Try again later.',
};

let nextId = 0;

/**
 * "Use my resume code" (ADR 0017): a modal form to bring progress back on this device.
 * Presentational: emits the typed text; the owner checks it and reports back through `status`.
 * Problems are announced (role="alert"), tied to the field (aria-invalid, aria-describedby),
 * and shown with an icon as well as color.
 */
@Component({
  selector: 'jic-resume-code-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ModalDialogDirective, IconComponent],
  templateUrl: './resume-code-dialog.html',
  styleUrl: './resume-code-dialog.scss',
})
export class ResumeCodeDialogComponent {
  readonly open = input.required<boolean>();
  readonly returnFocusTo = input<HTMLElement | null>(null);
  readonly status = input<ResumeCodeStatus>('idle');
  /** The code this device uses now, shown so the child knows what changes. */
  readonly currentCode = input<string>();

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

  constructor() {
    // A fresh, empty form each time it opens.
    effect(() => {
      if (this.open()) untracked(() => this.text.set(''));
    });
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.busy()) return;
    this.submitted.emit(this.text());
  }
}
