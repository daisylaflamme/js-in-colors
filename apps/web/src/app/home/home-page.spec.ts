import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideStore } from '@ngrx/store';
import {
  initialSettings,
  memoryProgressStorage,
  PROGRESS_SYNC,
  type ProgressSync,
  provideSettings,
  SETTINGS_STORAGE,
  type SettingsState,
  SYNC_STATE,
  type SyncState,
} from '@jic/data-access';
import { providePassClaim } from '@jic/data-access/sync';
import { HomePage } from './home-page';

const saved = (finishedIds: string[], lastLessonId: string | null, codeOnServer = false) => ({
  v: 1,
  resumeCode: 'brave-otter-37',
  finishedIds,
  lastLessonId,
  codeOnServer,
});

/** Uses the real course from content/ (hello, output, variables are ready). */
async function setup(
  progress: unknown = null,
  sync: ProgressSync | null = null,
  syncState = signal<SyncState>('off'),
) {
  const written: SettingsState[] = [];
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      memoryProgressStorage(progress).provider,
      { provide: PROGRESS_SYNC, useValue: sync },
      ...(sync ? [providePassClaim()] : []),
      { provide: SYNC_STATE, useValue: syncState.asReadonly() },
      provideStore(),
      provideSettings(),
      {
        provide: SETTINGS_STORAGE,
        useValue: { read: () => initialSettings, write: (s: SettingsState) => written.push(s) },
      },
    ],
  });
  const fixture = TestBed.createComponent(HomePage);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const text = (selector: string) => el.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();
  /** Opens the chip's flyout on a tab. */
  const openFlyout = async (tab: 'My Pass' | 'Settings' = 'My Pass') => {
    el.querySelector<HTMLButtonElement>('button[jic-pass-chip]')?.click();
    await fixture.whenStable();
    if (tab === 'Settings') {
      [...el.querySelectorAll<HTMLButtonElement>('jic-pass-flyout .tab')]
        .find((b) => b.textContent?.includes('Settings'))
        ?.click();
      await fixture.whenStable();
    }
  };
  return { fixture, el, text, written, openFlyout };
}

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute('data-motion');
  document.documentElement.removeAttribute('data-text-size');
  document.documentElement.removeAttribute('data-theme');
});

describe('HomePage', () => {
  it('greets a new visitor and offers to start with the first lesson', async () => {
    const { el, text } = await setup();
    expect(text('h1')).toBe('Hi, explorer!');
    expect(text('.continue')).toBe('Start: Hello, JavaScript!');
    expect(el.querySelector('.continue')?.getAttribute('href')).toBe('/lesson/hello');
    expect(el.querySelector('[aria-current="step"]')?.getAttribute('href')).toBe('/lesson/hello');
  });

  it('welcomes back with a count and continues where the child left off', async () => {
    const { el, text } = await setup(saved(['hello', 'output'], 'output'));
    expect(text('h1')).toBe('Welcome back!');
    expect(text('.lead')).toBe('You opened 2 jars. Ready for the next one?');
    expect(text('.continue')).toBe('Continue: Variables');
    expect(el.querySelectorAll('[data-state="finished"]')).toHaveLength(2);
    expect(el.querySelector('[data-state="current"] a')?.getAttribute('href')).toBe('/lesson/variables');
    expect(el.querySelector('[data-state="current"] jic-dot-character')).not.toBeNull();
  });

  it('continues an unfinished lesson that was opened last', async () => {
    const { text } = await setup(saved(['hello'], 'variables'));
    expect(text('.lead')).toBe('You opened 1 jar. Ready for the next one?');
    expect(text('.continue')).toBe('Continue: Variables');
  });

  it('offers the certificate when every lesson is finished', async () => {
    const { el, text } = await setup(
      saved(
        [
          'hello',
          'output',
          'variables',
          'data-types',
          'functions',
          'conditions',
          'loops',
          'arrays',
          'objects',
          'dom',
        ],
        'dom',
      ),
    );
    expect(text('.continue')).toBe('Get your certificate');
    expect(el.querySelector('a.continue')?.getAttribute('href')).toBe('/certificate');
    expect(text('.lead')).toBe('You finished the whole course! Your certificate is ready.');
    expect(text('jic-color-path li:last-child .u-visually-hidden')).toBe(', Ready!');
  });

  it('shows the whole course on the path, then the certificate', async () => {
    const { el, text } = await setup();
    expect(el.querySelectorAll('jic-color-path li')).toHaveLength(11);
    expect(text('jic-color-path li:last-child .u-visually-hidden')).toBe(', Finish all 10');
    expect(el.querySelectorAll('[data-state="soon"]')).toHaveLength(0);
  });

  it('keeps the header calm: the logo and the pass chip only, no legend', async () => {
    const { el, text } = await setup(saved([], null));
    expect(el.querySelectorAll('header.top > *')).toHaveLength(2);
    expect(text('button[jic-pass-chip]')).toBe('My pass: brave-otter-37');
    expect(el.querySelector('button[jic-setting-toggle]')).toBeNull();
    expect(el.querySelector('jic-concept-chip-list')).toBeNull();
    expect(text('.path-head p')).toBe('Tap any color to explore.');
  });

  it('opens My Pass from the chip: the card, where it is saved, and the picture button', async () => {
    const { el, text, openFlyout } = await setup(saved(['hello'], 'hello'));
    const chip = el.querySelector('button[jic-pass-chip]');
    expect(chip?.getAttribute('aria-expanded')).toBe('false');
    await openFlyout();
    expect(chip?.getAttribute('aria-expanded')).toBe('true');
    expect(el.querySelector('jic-pass-flyout dialog')?.hasAttribute('open')).toBe(true);
    expect(text('jic-my-pass-panel h2')).toBe('Welcome back, brave-otter-37!');
    expect(text('jic-pass-card .count')).toBe('1 of 10 lessons');
    expect(text('jic-my-pass-panel .info')).toBe('Your progress is saved under this pass on this device.');
    expect(text('jic-my-pass-panel .primary')).toBe('Download my pass picture');
    expect(text('jic-my-pass-panel .different')).toBe('Not you? Use a different pass');
    // Logged in: Home does not offer to save or log in.
    expect(el.querySelector('.guest-actions')).toBeNull();
  });

  describe('the pretend account (ADR 0021)', () => {
    const guest = (finishedIds: string[] = []) => ({
      v: 1,
      resumeCode: '',
      finishedIds,
      lastLessonId: finishedIds.at(-1) ?? null,
      codeOnServer: false,
    });
    const click = async (page: Awaited<ReturnType<typeof setup>>, selector: string) => {
      page.el.querySelector<HTMLButtonElement>(selector)?.click();
      await page.fixture.whenStable();
      await page.fixture.whenStable();
    };

    it('a first visit is a guest: "I have a pass" on Home, and "Save my progress" once a lesson is done', async () => {
      const first = await setup();
      expect(first.text('button[jic-pass-chip]')).toBe('My pass');
      expect(first.text('.guest-actions')).toBe('I have a pass');
      await first.openFlyout();
      expect(first.text('jic-my-pass-panel h2')).toBe('You are exploring as a guest');
      TestBed.resetTestingModule();
      const later = await setup(guest(['hello']));
      expect(
        [...later.el.querySelectorAll('.guest-actions button')].map((b) => b.textContent?.trim()),
      ).toEqual(['Save my progress', 'I have a pass']);
    });

    it('gives focus back to "Save my progress" when the flyout it opened closes', async () => {
      const page = await setup(guest(['hello']));
      await click(page, '.save-pass');
      await click(page, 'jic-pass-flyout .close');
      expect(document.activeElement).toBe(page.el.querySelector('.save-pass'));
    });

    it('saves the progress to a new pass, explains it, then shows it as logged in', async () => {
      const page = await setup(guest(['hello']));
      await click(page, '.save-pass');
      expect(page.el.querySelector('jic-pass-flyout dialog')?.hasAttribute('open')).toBe(true);
      await click(page, 'jic-my-pass-panel .primary');
      expect(page.text('jic-my-pass-panel h2')).toBe('This is your pass!');
      const code = page.text('jic-pass-card .code') ?? '';
      expect(code).toMatch(/^[a-z]+-[a-z]+-\d\d$/);
      expect(page.text('button[jic-pass-chip]')).toBe(`My pass: ${code}`);
      expect(page.text('jic-my-pass-panel .explain')).toContain('username and password in one');
      await click(page, 'jic-my-pass-panel .secondary');
      expect(page.text('jic-my-pass-panel h2')).toBe(`Welcome back, ${code}!`);
      expect(page.el.querySelector('.guest-actions')).toBeNull();
      await click(page, 'jic-pass-flyout .close'); // the Home button is gone: focus goes to the chip
      expect(document.activeElement).toBe(page.el.querySelector('button[jic-pass-chip]'));
    });

    it('logs out after asking, and logs back in on this device with the same code', async () => {
      const page = await setup(saved(['hello'], 'hello'));
      await page.openFlyout();
      await click(page, 'jic-my-pass-panel .logout');
      expect(page.text('jic-my-pass-panel h2')).toBe('Log out of brave-otter-37?');
      await click(page, 'jic-my-pass-panel .secondary'); // Stay logged in
      expect(page.text('jic-my-pass-panel h2')).toBe('Welcome back, brave-otter-37!');
      await click(page, 'jic-my-pass-panel .logout');
      await click(page, 'jic-my-pass-panel .choices .primary'); // Log out
      expect(page.text('jic-my-pass-panel h2')).toBe('You are exploring as a guest');
      expect(page.text('jic-my-pass-panel .notice')).toBe('You logged out.');
      expect(page.text('button[jic-pass-chip]')).toBe('My pass');
      expect(page.el.querySelectorAll('jic-color-path [data-state="finished"]')).toHaveLength(0);

      // Log in again from the panel's "I have a pass".
      await click(page, 'jic-my-pass-panel .different');
      const field = page.el.querySelector<HTMLInputElement>('jic-resume-code-dialog input');
      if (!field) throw new Error('no field');
      const submit = async (typed: string) => {
        field.value = typed;
        field.dispatchEvent(new Event('input'));
        page.el
          .querySelector('jic-resume-code-dialog form')
          ?.dispatchEvent(new Event('submit', { cancelable: true }));
        await page.fixture.whenStable();
        await page.fixture.whenStable();
      };
      await submit('red-owl-17');
      expect(page.text('jic-resume-code-dialog [role="alert"]')).toContain(
        'only works on the device that made it',
      );
      await submit('brave-otter-37');
      expect(page.text('jic-resume-code-dialog h2')).toBe('Welcome back, brave-otter-37!');
      expect(page.el.querySelectorAll('jic-color-path [data-state="finished"]')).toHaveLength(1);
    });
  });

  it('changes settings at once from the Settings tab and saves each change', async () => {
    const { fixture, el, written, openFlyout } = await setup();
    await openFlyout('Settings');
    const panel = el.querySelector('jic-settings-panel') as HTMLElement;
    const [calm] = panel.querySelectorAll<HTMLButtonElement>('button[role="switch"]');
    const sizes = panel.querySelectorAll<HTMLButtonElement>('.size');
    const looks = panel.querySelectorAll<HTMLButtonElement>('.look');
    expect(calm.getAttribute('aria-checked')).toBe('false');
    expect([...looks].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'false']);

    calm.click();
    sizes[1].click();
    looks[2].click();
    await fixture.whenStable();
    expect(calm.getAttribute('aria-checked')).toBe('true');
    expect(sizes[1].getAttribute('aria-pressed')).toBe('true');
    expect(looks[2].getAttribute('aria-pressed')).toBe('true');
    expect(document.documentElement.getAttribute('data-motion')).toBe('calm');
    expect(document.documentElement.getAttribute('data-text-size')).toBe('large');
    expect(document.documentElement.getAttribute('data-theme')).toBe('high-contrast');
    expect(written.at(-1)).toEqual({
      calmMotion: true,
      textSize: 'large',
      theme: 'high-contrast',
      readAloud: false,
      updatedAt: expect.any(Number),
    });
  });

  describe('Use a different pass (resume-code sync)', () => {
    const server = (answer: Awaited<ReturnType<ProgressSync['load']>>): ProgressSync => ({
      load: vi.fn(async () => answer),
      claim: vi.fn(async () => 'red-owl-17'),
      save: vi.fn(async () => undefined),
    });

    it('offers "I have a pass" to guests only', async () => {
      const { el } = await setup(saved([], null), server({ kind: 'not-found' }));
      expect(el.querySelector('.have-pass')?.textContent?.trim()).toBe('I have a pass');
      TestBed.resetTestingModule();
      const back = await setup(saved(['hello'], 'hello', true), server({ kind: 'not-found' }));
      expect(back.el.querySelector('.have-pass')).toBeNull();
    });

    it('shows no code until the guest saves, then the one the server issued', async () => {
      const sync = server({ kind: 'not-found' });
      const { fixture, el, text, openFlyout } = await setup(saved(['hello'], 'hello'), sync);
      expect(text('button[jic-pass-chip]')).toBe('My pass');
      await openFlyout();
      expect(text('jic-pass-card .code')).toBe('Not saved yet');
      expect(text('jic-my-pass-panel h2')).toBe('You are exploring as a guest');
      expect(sync.claim).not.toHaveBeenCalled();
      el.querySelector<HTMLButtonElement>('jic-my-pass-panel .primary')?.click();
      await fixture.whenStable();
      await fixture.whenStable();
      expect(sync.claim).toHaveBeenCalledOnce();
      expect(text('jic-my-pass-panel h2')).toBe('This is your pass!');
      expect(text('jic-pass-card .code')).toBe('red-owl-17');
    });

    it('says why the pass could not be made, and stays a guest', async () => {
      const sync = server({ kind: 'not-found' });
      sync.claim = vi.fn(async () => {
        throw new Error('down');
      });
      const { fixture, el, text, openFlyout } = await setup(saved(['hello'], 'hello'), sync);
      await openFlyout();
      el.querySelector<HTMLButtonElement>('jic-my-pass-panel .primary')?.click();
      await fixture.whenStable();
      await fixture.whenStable();
      expect(text('jic-my-pass-panel [role="alert"]')).toBe(
        'We could not save your progress right now. Try again later.',
      );
      expect(text('jic-my-pass-panel h2')).toBe('You are exploring as a guest');
    });

    it('says where settings are saved, following autosave', async () => {
      const state = signal<SyncState>('saved');
      const { fixture, text, openFlyout } = await setup(
        saved(['hello'], 'hello', true),
        server({ kind: 'not-found' }),
        state,
      );
      await openFlyout('Settings');
      expect(text('jic-settings-panel .saved')).toBe('Saved to your pass');
      state.set('saving');
      await fixture.whenStable();
      expect(text('jic-settings-panel .saved')).toBe('Saving to your pass…');
      state.set('offline');
      await fixture.whenStable();
      expect(text('jic-settings-panel .saved')).toBe(
        'Saved on this device. Your pass gets it when you are back online.',
      );
      TestBed.resetTestingModule();
      // No code from the server yet, or no server: the settings are on this device only.
      const first = await setup(
        saved(['hello'], 'hello', false),
        server({ kind: 'not-found' }),
        signal('saved'),
      );
      await first.openFlyout('Settings');
      expect(first.text('jic-settings-panel .saved')).toBe('Saved on this device');
    });

    async function tryCode(sync: ProgressSync, typed: string) {
      const page = await setup(saved(['hello'], 'hello', true), sync);
      await page.openFlyout();
      const trigger = page.el.querySelector<HTMLButtonElement>('jic-my-pass-panel .different');
      expect(trigger?.textContent?.trim()).toBe('Not you? Use a different pass');
      trigger?.click();
      await page.fixture.whenStable();
      expect(page.el.querySelector('jic-pass-flyout dialog')?.hasAttribute('open')).toBe(false);
      const field = page.el.querySelector<HTMLInputElement>('jic-resume-code-dialog input');
      if (!field) throw new Error('no field');
      field.value = typed;
      field.dispatchEvent(new Event('input'));
      page.el
        .querySelector('jic-resume-code-dialog form')
        ?.dispatchEvent(new Event('submit', { cancelable: true }));
      await page.fixture.whenStable();
      await page.fixture.whenStable();
      return page;
    }

    it('brings the pass back, keeps lessons from both, and says welcome', async () => {
      const sync = server({ kind: 'found', progress: { finishedIds: ['output'], lastLessonId: 'output' } });
      const { fixture, el, text } = await tryCode(sync, 'Blue Fox 42');
      expect(sync.load).toHaveBeenCalledWith('blue-fox-42');
      expect(text('jic-resume-code-dialog h2')).toBe('Welcome back, blue-fox-42!');
      expect(text('button[jic-pass-chip]')).toBe('My pass: blue-fox-42');
      expect(el.querySelectorAll('jic-color-path [data-state="finished"]')).toHaveLength(2);
      el.querySelector<HTMLButtonElement>('jic-resume-code-dialog .welcome .go')?.click();
      await fixture.whenStable();
      expect(el.querySelector('jic-resume-code-dialog dialog')?.hasAttribute('open')).toBe(false);
    });

    it('keeps the dialog open and explains when the code is not found', async () => {
      const { el, text } = await tryCode(server({ kind: 'not-found' }), 'red-owl-17');
      expect(el.querySelector('jic-resume-code-dialog dialog')?.hasAttribute('open')).toBe(true);
      expect(text('jic-resume-code-dialog [role="alert"]')).toContain('That pass did not work');
      expect(text('button[jic-pass-chip]')).toBe('My pass: brave-otter-37');
    });

    it('explains a code that is not shaped like one, without asking the server', async () => {
      const sync = server({ kind: 'not-found' });
      const { text } = await tryCode(sync, 'my name is Sam');
      expect(sync.load).not.toHaveBeenCalled();
      expect(text('jic-resume-code-dialog [role="alert"]')).toContain('A code looks like swift-dog-11');
    });
  });
});
