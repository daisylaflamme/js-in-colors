import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { Store } from '@ngrx/store';
import {
  CourseStore,
  selectCalmMotion,
  selectReadAloud,
  selectTextSize,
  selectTheme,
  SettingsActions,
  SYNC_STATE,
} from '@jic/data-access';
import { ResumeCodeRestore } from '@jic/data-access/sync';
import { DEFAULT_AVATAR } from '@jic/shared';
import {
  MyPassPanelComponent,
  type PanelTextSize,
  type PanelTheme,
  PassChipComponent,
  PassFlyoutComponent,
  type PassFlyoutTab,
  type PassPictureState,
  ResumeCodeDialogComponent,
  type ResumeCodeStatus,
  SettingsPanelComponent,
} from '@jic/ui';
import { PassPictureExport } from './pass-picture';
import { SpeechService } from './speech.service';

/**
 * The Explorer Pass (docs/mockups/pass-and-settings.md), shared by Home and the lesson page:
 * the header chip, the flyout with My Pass and Settings, and the "different pass" step.
 * Smart: reads progress from the CourseStore and settings from the classic Store, dispatches
 * setting changes, draws the pass picture, and runs restores (ADR 0018).
 */
@Component({
  selector: 'jic-pass-area',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MyPassPanelComponent,
    PassChipComponent,
    PassFlyoutComponent,
    ResumeCodeDialogComponent,
    SettingsPanelComponent,
  ],
  host: { class: 'jic-pass-area' },
  template: `
    <button
      #chip
      type="button"
      jic-pass-chip
      [attr.aria-controls]="flyoutId"
      [code]="course.shownResumeCode()"
      [avatarId]="avatarId"
      [expanded]="flyoutOpen()"
      (click)="openFlyout()"
    ></button>

    <jic-pass-flyout
      [dialogId]="flyoutId"
      [open]="flyoutOpen()"
      [tab]="tab()"
      [returnFocusTo]="chipElement()"
      (tabChanged)="tab.set($event)"
      (closed)="flyoutOpen.set(false)"
    >
      @if (flyoutOpen()) {
        @if (tab() === 'pass') {
          <jic-my-pass-panel
            [code]="course.shownResumeCode()"
            [pendingText]="codePending()"
            [avatarId]="avatarId"
            [finished]="course.finishedCount()"
            [total]="course.lessons().length"
            [synced]="course.syncAvailable()"
            [pictureState]="pictureState()"
            (downloadRequested)="downloadPicture()"
            (restoreRequested)="openRestore(chipElement())"
          />
        } @else {
          <jic-settings-panel
            [calmMotion]="calmMotion()"
            [textSize]="textSize()"
            [theme]="theme()"
            [readAloud]="readAloud()"
            [readAloudAvailable]="speech.available"
            [savedText]="savedText()"
            (calmMotionToggled)="toggleCalmMotion()"
            (textSizeChanged)="setTextSize($event)"
            (themeChanged)="setTheme($event)"
            (readAloudToggled)="toggleReadAloud()"
          />
        }
      }
    </jic-pass-flyout>

    @if (course.syncAvailable()) {
      <jic-resume-code-dialog
        [open]="restoreOpen()"
        [returnFocusTo]="restoreTrigger()"
        [status]="restoreStatus()"
        [currentCode]="course.shownResumeCode()"
        [welcomeCode]="welcomeCode()"
        [avatarId]="avatarId"
        (submitted)="restore($event)"
        (closed)="closeRestore()"
      />
    }
  `,
  styles: `
    :host {
      display: contents;
    }
  `,
})
export class PassArea {
  protected readonly course = inject(CourseStore);
  protected readonly speech = inject(SpeechService);
  private readonly store = inject(Store);
  private readonly picture = inject(PassPictureExport);
  private readonly restorer = inject(ResumeCodeRestore);
  private readonly injector = inject(Injector);

  /** One preset picture for now; the server keeps an avatar id with the pass for later (ADR 0020). */
  protected readonly avatarId = DEFAULT_AVATAR;
  protected readonly flyoutId = 'pass-flyout';

  private readonly chip = viewChild.required('chip', { read: ElementRef<HTMLElement> });
  protected readonly chipElement = computed(() => this.chip().nativeElement as HTMLElement);

  protected readonly flyoutOpen = signal(false);
  protected readonly tab = signal<PassFlyoutTab>('pass');
  protected readonly pictureState = signal<PassPictureState>('idle');

  protected readonly calmMotion = this.store.selectSignal(selectCalmMotion);
  protected readonly textSize = this.store.selectSignal(selectTextSize);
  protected readonly theme = this.store.selectSignal(selectTheme);
  protected readonly readAloud = this.store.selectSignal(selectReadAloud);

  private readonly syncState = inject(SYNC_STATE);

  /** Where the settings are kept, following autosave (ADR 0020). */
  protected readonly savedText = computed(() => {
    if (!this.course.syncAvailable() || !this.course.shownResumeCode()) return 'Saved on this device';
    switch (this.syncState()) {
      case 'saving':
        return 'Saving to your pass…';
      case 'offline':
        return 'Saved on this device. Your pass gets it when you are back online.';
      default:
        return 'Saved to your pass';
    }
  });

  /** Where the server issues codes and this device has none from it yet: when one comes. */
  protected readonly codePending = computed(() => {
    if (this.course.shownResumeCode()) return '';
    if (!this.course.resumeCode()) return '';
    return this.course.isNewVisitor() ? 'Comes after your first lesson' : 'Not saved online yet';
  });

  /** "Use a different pass" and "I have a pass": the dialog, how the last try went, and the welcome. */
  protected readonly restoreOpen = signal(false);
  protected readonly restoreStatus = signal<ResumeCodeStatus>('idle');
  protected readonly restoreTrigger = signal<HTMLElement | null>(null);
  protected readonly welcomeCode = signal('');
  /** Counts tries, so a slow answer to an earlier one (the dialog was closed meanwhile) is ignored. */
  private restoreTry = 0;

  protected openFlyout(): void {
    this.pictureState.set('idle');
    this.tab.set('pass');
    this.flyoutOpen.set(true);
  }

  /** Opens the "Type your pass code" step. Focus goes back to `trigger` when it closes. */
  openRestore(trigger: HTMLElement | null): void {
    this.restoreTry++;
    this.restoreStatus.set('idle');
    this.welcomeCode.set('');
    this.restoreTrigger.set(trigger);
    if (!this.flyoutOpen()) {
      this.restoreOpen.set(true);
      return;
    }
    // Close the flyout first (it gives focus back to the chip), then open the step, so its
    // field gets focus and only one modal is open at a time.
    this.flyoutOpen.set(false);
    afterNextRender(() => this.restoreOpen.set(true), { injector: this.injector });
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
      this.welcomeCode.set(this.course.shownResumeCode());
    } else {
      this.restoreStatus.set(result);
    }
  }

  protected async downloadPicture(): Promise<void> {
    const ok = await this.picture.download({
      code: this.course.shownResumeCode(),
      avatarId: this.avatarId,
      finished: this.course.finishedCount(),
      total: this.course.lessons().length,
    });
    this.pictureState.set(ok ? 'saved' : 'failed');
  }

  protected toggleCalmMotion(): void {
    this.store.dispatch(SettingsActions.calmMotionToggled());
  }

  protected setTextSize(textSize: PanelTextSize): void {
    this.store.dispatch(SettingsActions.textSizeChanged(textSize));
  }

  protected setTheme(theme: PanelTheme): void {
    this.store.dispatch(SettingsActions.themeChanged(theme));
  }

  protected toggleReadAloud(): void {
    this.store.dispatch(SettingsActions.readAloudToggled());
  }
}
