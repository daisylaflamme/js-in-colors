import { ChangeDetectionStrategy, Component, computed, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CourseStore } from '@jic/data-access';
import type { CourseLesson } from '@jic/shared';
import { AppLogoComponent, type ColorPathNode, ColorPathComponent, IconComponent } from '@jic/ui';
import { DotCharacterComponent } from '@jic/visuals';
import { PassArea } from '../shell/pass-area';

interface ContinueAction {
  readonly verb: 'Start' | 'Continue' | 'Visit again';
  readonly lesson: CourseLesson;
}

/**
 * Home: a greeting, Continue and the color path (mockups 39, 40). The pass and settings live
 * behind the chip (PassArea). Smart: reads progress from the CourseStore.
 */
@Component({
  selector: 'jic-home-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, AppLogoComponent, ColorPathComponent, DotCharacterComponent, IconComponent, PassArea],
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
})
export class HomePage {
  protected readonly course = inject(CourseStore);
  private readonly pass = viewChild.required(PassArea);

  protected readonly continueAction = computed<ContinueAction | undefined>(() => {
    const next = this.course.continueLesson();
    if (next) return { verb: this.course.isNewVisitor() ? 'Start' : 'Continue', lesson: next };
    const first = this.course.readyLessons()[0];
    return first ? { verb: 'Visit again', lesson: first } : undefined;
  });

  /** Every ready lesson is finished. */
  protected readonly allDone = computed(
    () => !this.course.continueLesson() && this.course.finishedCount() > 0,
  );

  /** Some lessons on the path are not ready yet. */
  private readonly moreComing = computed(() => this.course.pathLessons().some((l) => l.state === 'soon'));

  protected readonly lead = computed(() => {
    const n = this.course.finishedCount();
    if (this.course.isNewVisitor()) return 'Every idea in JavaScript has its own color. Let’s explore them!';
    if (this.allDone())
      return this.moreComing()
        ? 'You opened every jar so far. More lessons are coming soon!'
        : 'You finished the whole course! Your certificate is ready.';
    if (n === 0) return 'Your first jar is waiting for you.';
    return `You opened ${n} ${n === 1 ? 'jar' : 'jars'}. Ready for the next one?`;
  });

  protected readonly pathNodes = computed<readonly ColorPathNode[]>(() =>
    this.course.pathLessons().map((l) => ({
      id: l.id,
      title: l.title,
      topic: l.topic,
      concept: l.concept,
      link: ['/lesson', l.id],
      state: l.state,
    })),
  );

  /** "I have a pass" (a guest, ADR 0021): log in with a pass code. */
  protected openRestore(trigger: HTMLElement): void {
    this.pass().openRestore(trigger);
  }

  /** "Save my progress" (a guest with finished lessons): the My Pass tab, where the pass is made. */
  protected openPass(trigger: HTMLElement): void {
    this.pass().openFlyout(trigger);
  }
}
