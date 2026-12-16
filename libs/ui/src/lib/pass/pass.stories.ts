import { type Meta, type StoryObj } from '@storybook/angular';
import { TooltipComponent } from '../tooltip/tooltip';
import { type MyPassMode, MyPassPanelComponent, type PassSaveProblem } from './my-pass-panel';
import { PassCardComponent } from './pass-card';
import { PassChipComponent } from './pass-chip';
import { PassFlyoutComponent, type PassFlyoutTab } from './pass-flyout';
import { type PanelTextSize, type PanelTheme, SettingsPanelComponent } from './settings-panel';

/**
 * The Explorer Pass (docs/mockups/pass-and-settings.md, mockups 33-40): the header chip and the
 * one flyout with My Pass and Settings. Try the flyout with the keyboard: Tab to the chip, Enter,
 * switch tabs, then Esc (focus returns to the chip).
 */
const meta: Meta = { title: 'Pass/Explorer Pass' };
export default meta;

type ChipArgs = { code: string; expanded: boolean };

/** sm and up: avatar, code and chevron (mockups 39, 40). */
export const Chip: StoryObj<ChipArgs> = {
  args: { code: 'swift-dog-11', expanded: false },
  argTypes: { code: { control: 'text', description: 'Empty: "My pass" (no code yet)' } },
  render: (args) => ({
    props: args,
    moduleMetadata: { imports: [PassChipComponent] },
    template: `<button type="button" jic-pass-chip [code]="code" [expanded]="expanded"></button>`,
  }),
};

/** Phone: the avatar only; the code stays in the button's name. */
export const ChipPhone: StoryObj<ChipArgs> = { ...Chip, globals: { viewport: { value: 'phone' } } };

type CardArgs = { code: string; pendingText: string; finished: number; total: number };

export const PassCard: StoryObj<CardArgs> = {
  args: { code: 'swift-dog-11', pendingText: 'Not saved yet', finished: 4, total: 10 },
  argTypes: { finished: { control: { type: 'range', min: 0, max: 10 } } },
  render: (args) => ({
    props: args,
    moduleMetadata: { imports: [PassCardComponent] },
    template: `<div style="max-inline-size: 26rem"><jic-pass-card [code]="code" [pendingText]="pendingText" [finished]="finished" [total]="total" /></div>`,
  }),
};

type MyPassArgs = Omit<CardArgs, 'pendingText'> & {
  mode: MyPassMode;
  synced: boolean;
  pictureState: 'idle' | 'saved' | 'failed';
  saving: boolean;
  saveProblem: PassSaveProblem;
  notice: string;
  downloadRequested?: () => void;
  restoreRequested?: () => void;
  saveRequested?: () => void;
  doneRequested?: () => void;
  logoutRequested?: () => void;
  logoutConfirmed?: () => void;
  logoutCancelled?: () => void;
};

/**
 * The My Pass tab (mockups 33, 35, 37; ADR 0021), a pretend account: `guest` (Save my progress /
 * I have a pass), `new` (the pass just made, explained), `signed-in`, and `confirm-logout`.
 * Without sync, progress is saved on this device only.
 */
export const MyPassTab: StoryObj<MyPassArgs> = {
  args: {
    mode: 'signed-in',
    code: 'swift-dog-11',
    finished: 4,
    total: 10,
    synced: true,
    pictureState: 'idle',
    saving: false,
    saveProblem: '',
    notice: '',
  },
  argTypes: {
    mode: { control: 'inline-radio', options: ['guest', 'new', 'signed-in', 'confirm-logout'] },
    pictureState: { control: 'inline-radio', options: ['idle', 'saved', 'failed'] },
    saveProblem: { control: 'inline-radio', options: ['', 'resting', 'offline'] },
    downloadRequested: { action: 'downloadRequested' },
    restoreRequested: { action: 'restoreRequested' },
    saveRequested: { action: 'saveRequested' },
    doneRequested: { action: 'doneRequested' },
    logoutRequested: { action: 'logoutRequested' },
    logoutConfirmed: { action: 'logoutConfirmed' },
    logoutCancelled: { action: 'logoutCancelled' },
  },
  render: (args) => ({
    props: args,
    moduleMetadata: { imports: [MyPassPanelComponent] },
    template: `
      <div style="max-inline-size: 26rem">
        <jic-my-pass-panel
          [mode]="mode" [code]="code" [finished]="finished" [total]="total"
          [synced]="synced" [pictureState]="pictureState" [saving]="saving"
          [saveProblem]="saveProblem" [notice]="notice"
          (downloadRequested)="downloadRequested()" (restoreRequested)="restoreRequested()"
          (saveRequested)="saveRequested()" (doneRequested)="doneRequested()"
          (logoutRequested)="logoutRequested()" (logoutConfirmed)="logoutConfirmed()"
          (logoutCancelled)="logoutCancelled()"
        />
      </div>`,
  }),
};

/** A guest: progress only on this device, "Save my progress" and "I have a pass". */
export const MyPassGuest: StoryObj<MyPassArgs> = {
  ...MyPassTab,
  args: { ...MyPassTab.args, mode: 'guest', code: '' } as MyPassArgs,
};

/** Right after "Save my progress": the new pass and what it is. */
export const MyPassNew: StoryObj<MyPassArgs> = {
  ...MyPassTab,
  args: { ...MyPassTab.args, mode: 'new' } as MyPassArgs,
};

type SettingsArgs = {
  calmMotion: boolean;
  textSize: PanelTextSize;
  theme: PanelTheme;
  readAloud: boolean;
  readAloudAvailable: boolean;
  savedText: string;
};

/** The Settings tab, "Make it comfy" (mockups 34, 36, 38). The story keeps the picks itself. */
export const SettingsTab: StoryObj<SettingsArgs> = {
  args: {
    calmMotion: true,
    textSize: 'normal',
    theme: 'light',
    readAloud: false,
    readAloudAvailable: true,
    savedText: 'Saved to your pass',
  },
  argTypes: {
    textSize: { control: 'inline-radio', options: ['normal', 'large', 'larger'] },
    theme: { control: 'inline-radio', options: ['auto', 'light', 'dark', 'high-contrast'] },
  },
  render: (args) => ({
    props: args,
    moduleMetadata: { imports: [SettingsPanelComponent] },
    template: `
      <div style="max-inline-size: 26rem">
        <jic-settings-panel
          [calmMotion]="calmMotion" [textSize]="textSize" [theme]="theme" [readAloud]="readAloud"
          [readAloudAvailable]="readAloudAvailable" [savedText]="savedText"
          (calmMotionToggled)="calmMotion = !calmMotion" (textSizeChanged)="textSize = $event"
          (themeChanged)="theme = $event" (readAloudToggled)="readAloud = !readAloud"
        />
      </div>`,
  }),
};

type FlyoutArgs = { tab: PassFlyoutTab };

/** The whole flyout: a right panel from sm up, a bottom sheet on phones. */
export const Flyout: StoryObj<FlyoutArgs> = {
  args: { tab: 'pass' },
  argTypes: { tab: { control: 'inline-radio', options: ['pass', 'settings'] } },
  parameters: { layout: 'fullscreen' },
  render: (args) => ({
    props: { ...args, open: false, calm: false, size: 'normal', theme: 'auto', read: false },
    moduleMetadata: {
      imports: [PassChipComponent, PassFlyoutComponent, MyPassPanelComponent, SettingsPanelComponent],
    },
    template: `
      <div style="display: flex; justify-content: flex-end; padding: 24px">
        <button #chip type="button" jic-pass-chip code="swift-dog-11" [expanded]="open" (click)="open = true"></button>
      </div>
      <jic-pass-flyout [open]="open" [tab]="tab" [returnFocusTo]="chip" (tabChanged)="tab = $event" (closed)="open = false">
        @if (tab === 'pass') {
          <jic-my-pass-panel code="swift-dog-11" [finished]="4" [total]="10" [synced]="true" />
        } @else {
          <jic-settings-panel
            [calmMotion]="calm" [textSize]="size" [theme]="theme" [readAloud]="read" savedText="Saved to your pass"
            (calmMotionToggled)="calm = !calm" (textSizeChanged)="size = $event"
            (themeChanged)="theme = $event" (readAloudToggled)="read = !read"
          />
        }
      </jic-pass-flyout>`,
  }),
};

export const FlyoutPhone: StoryObj<FlyoutArgs> = { ...Flyout, globals: { viewport: { value: 'phone' } } };

type TooltipArgs = { title: string; detail: string; open: boolean };

/** The tooltip bubble (the color path opens it on hover, focus and tap). */
export const Tooltip: StoryObj<TooltipArgs> = {
  args: { title: 'Variables', detail: 'Variables', open: true },
  render: (args) => ({
    props: args,
    moduleMetadata: { imports: [TooltipComponent] },
    template: `
      <div style="position: relative; margin: 6rem 8rem; inline-size: 4rem; block-size: 4rem">
        <button type="button" aria-describedby="story-tip" style="inline-size: 100%; block-size: 100%">Shape</button>
        <jic-tooltip tooltipId="story-tip" [title]="title" [detail]="detail" [open]="open" />
      </div>`,
  }),
};
