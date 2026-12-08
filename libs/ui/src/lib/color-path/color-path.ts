import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Concept } from '@jic/shared';
import { ConceptShapeComponent } from '../concept-shape/concept-shape';
import { IconComponent } from '../icon/icon';
import { TooltipComponent, tooltipId } from '../tooltip/tooltip';

/** How a lesson looks on the path. */
export type ColorPathState = 'finished' | 'current' | 'todo' | 'soon';

export interface ColorPathNode {
  readonly id: string;
  readonly title: string;
  /** The real JavaScript word, e.g. "Variables". Shown in the shape's tooltip. */
  readonly topic: string;
  readonly concept: Concept;
  readonly link: string | readonly unknown[];
  readonly state: ColorPathState;
}

/**
 * The home "color path" (mockups 39, 40): every lesson as its concept shape, in order, ending in
 * the certificate star. Labels show the lesson name only; each shape has a tooltip with the name
 * and topic, on hover, keyboard focus and tap (Esc closes it). Phone and tablet: a vertical
 * zigzag with labels to the right. lg: the horizontal zigzag. The line between two lessons is
 * solid once the first is finished, dotted before.
 *
 * Content marked `jicPathGuide` (Dot) is drawn beside the current lesson.
 * Every lesson is a link (no locks); the star links to the certificate when `goalLink` is set.
 */
@Component({
  selector: 'jic-color-path',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RouterLink, ConceptShapeComponent, IconComponent, TooltipComponent],
  templateUrl: './color-path.html',
  styleUrl: './color-path.scss',
  host: { class: 'jic-color-path', '[style.--stops]': 'nodes().length + 1' },
})
export class ColorPathComponent {
  readonly nodes = input.required<readonly ColorPathNode[]>();
  readonly label = input('Your color path');
  readonly goalTitle = input('Your certificate!');
  readonly goalNote = input<string>();
  /** Where the star leads (the certificate page). */
  readonly goalLink = input<string | readonly unknown[]>();

  /** Solid when the walk to the next stop has been made (this lesson finished). */
  protected readonly walked = computed(() => this.nodes().map((n) => n.state === 'finished'));

  /** One tooltip id per stop, kept while the number of stops stays the same. */
  private readonly ids: string[] = [];
  protected readonly tipIds = computed(() => {
    const count = this.nodes().length;
    while (this.ids.length < count) this.ids.push(tooltipId());
    return this.ids.slice(0, count);
  });

  /** The lesson whose tooltip is showing. */
  protected readonly tipFor = signal<string | null>(null);

  protected showTip(id: string): void {
    this.tipFor.set(id);
  }

  protected hideTip(id: string): void {
    if (this.tipFor() === id) this.tipFor.set(null);
  }
}
