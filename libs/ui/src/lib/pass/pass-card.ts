import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { AvatarId, Concept } from '@jic/shared';
import { ConceptShapeComponent } from '../concept-shape/concept-shape';
import { AvatarComponent } from './avatar';

/** The little row of shapes in the card's corner (mockup 33). */
export const PASS_CARD_CONCEPTS: readonly Concept[] = ['intro', 'string', 'variable', 'number'];

/**
 * The Explorer Pass card (mockups 33, 35, 37): label, avatar, code and lessons done.
 * The pass picture PNG (apps/web, PassPictureExport) is a drawing of the same card: change both.
 */
@Component({
  selector: 'jic-pass-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, ConceptShapeComponent],
  host: { class: 'jic-pass-card' },
  template: `
    <div class="top">
      <span class="label">Explorer pass</span>
      <span class="shapes">
        @for (concept of concepts; track concept) {
          <jic-concept-shape [concept]="concept" [size]="20" />
        }
      </span>
    </div>
    <div class="body">
      <jic-avatar [avatarId]="avatarId()" [size]="72" />
      <div class="words">
        <span class="code" [class.pending]="!code()">{{ code() || pendingText() }}</span>
        <span class="count">{{ finished() }} of {{ total() }} lessons</span>
      </div>
    </div>
  `,
  styleUrl: './pass-card.scss',
})
export class PassCardComponent {
  readonly code = input('');
  /** Shown instead of the code while there is none yet. */
  readonly pendingText = input('');
  readonly avatarId = input<AvatarId>('fox');
  readonly finished = input(0);
  readonly total = input(0);

  protected readonly concepts = PASS_CARD_CONCEPTS;
}
