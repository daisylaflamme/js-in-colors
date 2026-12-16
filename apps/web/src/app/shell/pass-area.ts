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
import { PassAccount } from '@jic/data-access/sync';
import { DEFAULT_AVATAR } from '@jic/shared';
import {
  type MyPassMode,
  MyPassPanelComponent,
  type PanelTextSize,
  type PassSaveProblem,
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
 * the header chip, the flyout with My Pass and Settings, and the log-in step. A pretend account
 * with nothing about the child (ADR 0021): a guest saves their progress to a pass, logs in with a
 * pass code, and logs out. Smart: reads progress from the CourseStore and settings from the
 * classic Store, dispatches setting changes, draws the pass picture, and runs PassAccount.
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
      [returnFocusTo]="flyoutTrigger() ?? chipElement()"
      (tabChanged)="tab.set($event)"
      (closed)="flyoutOpen.set(false)"
    >
      @if (flyoutOpen()) {
        @if (tab() === 'pass') {
          <jic-my-pass-panel
            [mode]="passMode()"
            [code]="course.shownResumeCode()"
            [avatarId]="avatarId"
            [finished]="course.finishedCount()"
            [total]="course.lessons().length"
            [synced]="course.syncAvailable()"
            [pictureState]="pictureState()"
            [saving]="saving()"
            [saveProblem]="saveProblem()"
            [notice]="notice()"
            (downloadRequested)="downloadPicture()"
            (restoreRequested)="openRestore(chipElement())"
            (saveRequested)="savePass()"
            (doneRequested)="step.set(null)"
            (logoutRequested)="step.set('confirm-logout')"
            (logoutCancelled)="step.set(null)"
            (logoutConfirmed)="logOut()"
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
  private readonly account = inject(PassAccount);
  private readonly injector = inject(Injector);

  /** One preset picture for now; the server keeps an avatar id with the pass for later (ADR 0020). */
  protected readonly avatarId = DEFAULT_AVATAR;
  protected readonly flyoutId = 'pass-flyout';

  private readonly chip = viewChild.required('chip', { read: ElementRef<HTMLElement> });
  protected readonly chipElement = computed(() => this.chip().nativeElement as HTMLElement);

  protected readonly flyoutOpen = signal(false);
  /** What opened the flyout, when it was not the chip (Home's "Save my progress"); focus goes back there. */
  protected readonly flyoutTrigger = signal<HTMLElement | null>(null);
  protected readonly tab = signal<PassFlyoutTab>('pass');
  protected readonly pictureState = signal<PassPictureState>('idle');

  protected readonly calmMotion = this.store.selectSignal(selectCalmMotion);
  protected readonly textSize = this.store.selectSignal(selectTextSize);
  protected readonly theme = this.store.selectSignal(selectTheme);
  protected readonly readAloud = this.store.selectSignal(selectReadAloud);

  private readonly syncState = inject(SYNC_STATE);

  /** A step that is not the plain guest or logged-in view: the new pass, or "Log out?". */
  protected readonly step = signal<Extract<MyPassMode, 'new' | 'confirm-logout'> | null>(null);
  protected readonly passMode = computed<MyPassMode>(() => {
    const step = this.step();
    if (!this.course.signedIn()) return 'guest';
    return step ?? 'signed-in';
  });
  protected readonly saving = signal(false);
  protected readonly saveProblem = signal<PassSaveProblem>('');
  protected readonly notice = signal('');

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

  /** "Use a different pass" and "I have a pass": the dialog, how the last try went, and the welcome. */
  protected readonly restoreOpen = signal(false);
  protected readonly restoreStatus = signal<ResumeCodeStatus>('idle');
  protected readonly restoreTrigger = signal<HTMLElement | null>(null);
  protected readonly welcomeCode = signal('');
  /** Counts tries, so a slow answer to an earlier one (the dialog was closed meanwhile) is ignored. */
  private restoreTry = 0;

  /**
   * Opens the flyout on the My Pass tab (the chip, and Home's "Save my progress"). Focus goes back
   * to `trigger` when it closes, or to the chip when there is none.
   */
  openFlyout(trigger: HTMLElement | null = null): void {
    this.flyoutTrigger.set(trigger);
    this.pictureState.set('idle');
    this.saveProblem.set('');
    this.notice.set('');
    this.step.set(null);
    this.tab.set('pass');
    this.flyoutOpen.set(true);
  }

  /** "Save my progress": makes the pass, then shows it with what it is and how to keep it. */
  protected async savePass(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.saveProblem.set('');
    this.notice.set('');
    const result = await this.account.create();
    this.saving.set(false);
    if (result === 'created') {
      // Home's "Save my progress" goes away once the child has a pass: focus goes back to the chip.
      this.flyoutTrigger.set(null);
      this.pictureState.set('idle');
      this.step.set('new');
    } else {
      this.saveProblem.set(result);
    }
  }

  protected logOut(): void {
    this.account.logOut();
    this.step.set(null);
    this.pictureState.set('idle');
    this.notice.set('You logged out.');
  }

  /** Opens the "Log in with your pass" step. Focus goes back to `trigger` when it closes. */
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
    const result = await this.account.logIn(text);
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
