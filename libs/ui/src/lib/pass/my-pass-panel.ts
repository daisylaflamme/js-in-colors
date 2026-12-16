import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import type { AvatarId } from '@jic/shared';
import { IconComponent } from '../icon/icon';
import { PassCardComponent } from './pass-card';

/** How the last "Download my pass picture" went. */
export type PassPictureState = 'idle' | 'saved' | 'failed';

/**
 * Which step of the pretend account the tab shows (ADR 0021):
 * `guest` (not saved yet), `new` (the pass just made, explained), `signed-in`, and
 * `confirm-logout`.
 */
export type MyPassMode = 'guest' | 'new' | 'signed-in' | 'confirm-logout';

/** Why "Save my progress" made no pass yet. */
export type PassSaveProblem = '' | 'resting' | 'offline';

/** What the child reads for each save problem: short, kind, and saying what to do next. */
export const PASS_SAVE_MESSAGES: Record<Exclude<PassSaveProblem, ''>, string> = {
  resting: 'Lots of new passes right now! Wait a minute, then try again.',
  offline: 'We could not save your progress right now. Try again later.',
};

/**
 * The My Pass tab (mockups 33, 35, 37; ADR 0021): a pretend account with no personal data.
 * A guest can save their progress (which makes a pass) or log in with one. A new pass is shown
 * with what it is and how to keep it. Logged in: the greeting, the pass card, the picture
 * download, "Not you? Use a different pass" and Log out (with a confirm step).
 * Presentational: the owner makes the pass, draws the picture and runs log in and log out.
 * Focus moves to each new step, and problems are announced.
 */
let nextId = 0;

@Component({
  selector: 'jic-my-pass-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, PassCardComponent],
  host: { class: 'jic-my-pass-panel' },
  templateUrl: './my-pass-panel.html',
  styleUrl: './my-pass-panel.scss',
})
export class MyPassPanelComponent {
  readonly mode = input<MyPassMode>('signed-in');
  readonly code = input('');
  readonly avatarId = input<AvatarId>('fox');
  readonly finished = input(0);
  readonly total = input(0);
  /** Progress is saved on a server under the code (resume-code sync, ADR 0018). */
  readonly synced = input(false);
  readonly pictureState = input<PassPictureState>('idle');
  /** "Save my progress" is on its way. */
  readonly saving = input(false);
  readonly saveProblem = input<PassSaveProblem>('');
  /** A short note for the child after a step, such as "You logged out." */
  readonly notice = input('');

  readonly downloadRequested = output<void>();
  /** "Not you? Use a different pass" and "I have a pass": log in with a code. */
  readonly restoreRequested = output<void>();
  readonly saveRequested = output<void>();
  /** "Done" after the new pass was shown. */
  readonly doneRequested = output<void>();
  readonly logoutRequested = output<void>();
  readonly logoutConfirmed = output<void>();
  readonly logoutCancelled = output<void>();

  protected readonly saveMessages = PASS_SAVE_MESSAGES;

  /** The element that gets focus when the step changes (not when the tab first opens). */
  private readonly id = nextId++;
  protected readonly logoutTitleId = `jic-logout-title-${this.id}`;
  protected readonly logoutLeadId = `jic-logout-lead-${this.id}`;
  private readonly focusTarget = viewChild<ElementRef<HTMLElement>>('focusTarget');

  constructor() {
    // Only when the step changes, after it is drawn (so the view child is the new step's).
    let shown: MyPassMode | undefined;
    afterRenderEffect(() => {
      const mode = this.mode();
      const target = this.focusTarget();
      if (shown === undefined) shown = mode;
      if (mode === shown) return;
      shown = mode;
      target?.nativeElement.focus();
    });
  }

  protected save(): void {
    if (!this.saving()) this.saveRequested.emit();
  }
}
