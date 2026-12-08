import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { AvatarId } from '@jic/shared';
import { IconComponent } from '../icon/icon';
import { PassCardComponent } from './pass-card';

/** How the last "Download my pass picture" went. */
export type PassPictureState = 'idle' | 'saved' | 'failed';

/**
 * The My Pass tab (mockups 33, 35, 37): greeting, the pass card, where progress is saved, the
 * picture download, and "Not you? Use a different pass". No Share, Print, Copy or file import.
 * Presentational: the owner draws the picture and runs the restore flow.
 */
@Component({
  selector: 'jic-my-pass-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, PassCardComponent],
  host: { class: 'jic-my-pass-panel' },
  templateUrl: './my-pass-panel.html',
  styleUrl: './my-pass-panel.scss',
})
export class MyPassPanelComponent {
  readonly code = input('');
  /** Shown on the card while there is no code yet. */
  readonly pendingText = input('');
  readonly avatarId = input<AvatarId>('fox');
  readonly finished = input(0);
  readonly total = input(0);
  /** Progress is saved on a server under the code (resume-code sync, ADR 0018). */
  readonly synced = input(false);
  readonly pictureState = input<PassPictureState>('idle');

  readonly downloadRequested = output<void>();
  /** "Not you? Use a different pass" (only offered when `synced`). */
  readonly restoreRequested = output<void>();
}
