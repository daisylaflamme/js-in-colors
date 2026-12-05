import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import {
  CourseStore,
  nextTextSize,
  nextTheme,
  selectCalmMotion,
  selectTextSize,
  selectTheme,
  SettingsActions,
  type TextSize,
  THEME_WORDS,
} from '@jic/data-access';
import { ResumeCodeRestore } from '@jic/data-access/sync';
import type { Concept, CourseLesson } from '@jic/shared';
import {
  AppLogoComponent,
  type ColorPathNode,
  ColorPathComponent,
  ConceptChipListComponent,
  type CopyState,
  IconComponent,
  ResumeCodeDialogComponent,
  ResumeCodePillComponent,
  type ResumeCodeStatus,
  SettingToggleComponent,
} from '@jic/ui';
import { DotCharacterComponent } from '@jic/visuals';

const TEXT_SIZE_WORDS: Record<TextSize, string> = { normal: 'Normal', large: 'Bigger', larger: 'Biggest' };

/** The concepts in "What the colors mean" (mockup 08), plus page magic since ADR 0009 gave it a color. */
const LEGEND: readonly Concept[] = [
  'number',
  'string',
  'boolean',
  'object',
  'array',
  'function',
  'variable',
  'html',
];

interface ContinueAction {
  readonly verb: 'Start' | 'Continue' | 'Visit again';
  readonly lesson: CourseLesson;
}

/**
 * Home: the color path (mockup 08). Smart: reads progress from the CourseStore and settings
 * from the classic Store, and does the clipboard work for the resume code pill.
 * Only mocked at desktop; smaller screens stack in one column (docs/mockups/README.md).
 */
@Component({
  selector: 'jic-home-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    AppLogoComponent,
    ColorPathComponent,
    ConceptChipListComponent,
    DotCharacterComponent,
    IconComponent,
    ResumeCodeDialogComponent,
    ResumeCodePillComponent,
    SettingToggleComponent,
  ],
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
})
export class HomePage {
  protected readonly course = inject(CourseStore);
  private readonly store = inject(Store);
  private readonly window = inject(DOCUMENT).defaultView;

  protected readonly legend = LEGEND;
  protected readonly calmMotion = this.store.selectSignal(selectCalmMotion);
  private readonly textSize = this.store.selectSignal(selectTextSize);
  protected readonly textSizeWord = computed(() => TEXT_SIZE_WORDS[this.textSize()]);
  private readonly theme = this.store.selectSignal(selectTheme);
  protected readonly themeWord = computed(() => THEME_WORDS[this.theme()]);
  protected readonly copyState = signal<CopyState>('idle');
  /**
   * Where the server issues codes (ADR 0018) and this device has none from it yet: the pill says
   * when one comes. Empty while prerendering (no code at all), so the HTML stays the same.
   */
  protected readonly codePending = computed(() => {
    if (!this.course.resumeCode() || this.course.shownResumeCode()) return '';
    // Lessons done but no code yet: the server could not be reached or asked to wait.
    return this.course.isNewVisitor() ? 'Comes after your first lesson' : 'Not saved online yet';
  });
  /** "Use my code" (ADR 0018): the dialog, and how the last try went. */
  protected readonly restoreOpen = signal(false);
  protected readonly restoreStatus = signal<ResumeCodeStatus>('idle');
  /** Said once after progress comes back (the dialog has closed; the path and greeting update in place). */
  protected readonly restoreMessage = signal('');
  private readonly restorer = inject(ResumeCodeRestore);
  /** Counts tries, so a slow answer to an earlier one (the dialog was closed meanwhile) is ignored. */
  private restoreTry = 0;
  /** Announced after the Text size or Theme button changes (its new name is not always read out). */
  protected readonly settingsStatus = signal('');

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
    return `You opened ${n} ${n === 1 ? 'jar' : 'jars'} of knowledge. Ready for the next one?`;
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

  protected toggleCalmMotion(): void {
    this.store.dispatch(SettingsActions.calmMotionToggled());
  }

  protected cycleTextSize(): void {
    const textSize = nextTextSize(this.textSize());
    this.store.dispatch(SettingsActions.textSizeChanged({ textSize }));
    this.settingsStatus.set(`Text size: ${TEXT_SIZE_WORDS[textSize]}`);
  }

  protected cycleTheme(): void {
    const theme = nextTheme(this.theme());
    this.store.dispatch(SettingsActions.themeChanged({ theme }));
    this.settingsStatus.set(`Theme: ${THEME_WORDS[theme]}`);
  }

  protected openRestore(): void {
    this.restoreTry++;
    this.restoreStatus.set('idle');
    this.restoreMessage.set('');
    this.restoreOpen.set(true);
  }

  protected closeRestore(): void {
    this.restoreTry++;
    this.restoreOpen.set(false);
  }

  protected async restore(text: string): Promise<void> {
    const thisTry = ++this.restoreTry;
    this.restoreStatus.set('busy');
    const result = await this.restorer.restore(text);
    if (thisTry !== this.restoreTry) return;
    if (result === 'restored') {
      this.restoreStatus.set('idle');
      this.restoreOpen.set(false);
      this.copyState.set('idle');
      this.restoreMessage.set('Welcome back! Your progress is here.');
    } else {
      this.restoreStatus.set(result);
    }
  }

  protected async copyResumeCode(): Promise<void> {
    try {
      const clipboard = this.window?.navigator.clipboard;
      if (!clipboard) throw new Error('No clipboard');
      await clipboard.writeText(this.course.shownResumeCode());
      this.copyState.set('copied');
    } catch {
      this.copyState.set('failed');
    }
  }
}
