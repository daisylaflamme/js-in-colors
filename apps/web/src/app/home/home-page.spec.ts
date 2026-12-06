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
} from '@jic/data-access';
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
  clipboard?: { writeText: (t: string) => Promise<void> },
  sync: ProgressSync | null = null,
) {
  const written: SettingsState[] = [];
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      memoryProgressStorage(progress).provider,
      { provide: PROGRESS_SYNC, useValue: sync },
      provideStore(),
      provideSettings(),
      {
        provide: SETTINGS_STORAGE,
        useValue: { read: () => initialSettings, write: (s: SettingsState) => written.push(s) },
      },
    ],
  });
  vi.stubGlobal('navigator', { ...navigator, clipboard });
  const fixture = TestBed.createComponent(HomePage);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const text = (selector: string) => el.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();
  return { fixture, el, text, written };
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
    expect(text('h1')).toBe('Welcome back, explorer!');
    expect(text('.lead')).toBe('You opened 2 jars of knowledge. Ready for the next one?');
    expect(text('.continue')).toBe('Continue: Variables');
    expect(el.querySelectorAll('[data-state="finished"]')).toHaveLength(2);
    expect(el.querySelector('[data-state="current"] a')?.getAttribute('href')).toBe('/lesson/variables');
    expect(el.querySelector('[data-state="current"] jic-dot-character')).not.toBeNull();
  });

  it('continues an unfinished lesson that was opened last', async () => {
    const { text } = await setup(saved(['hello'], 'variables'));
    expect(text('.lead')).toBe('You opened 1 jar of knowledge. Ready for the next one?');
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
    expect(text('jic-color-path li:last-child')).toBe('Your certificate!, Ready!');
  });

  it('shows the whole course on the path, then the certificate', async () => {
    const { el, text } = await setup();
    expect(el.querySelectorAll('jic-color-path li')).toHaveLength(11);
    expect(text('jic-color-path li:last-child')).toBe('Your certificate!, Finish all 10');
    expect(el.querySelectorAll('[data-state="soon"]')).toHaveLength(0);
  });

  it('copies the resume code and says so', async () => {
    const writeText = vi.fn(async () => undefined);
    const { fixture, el, text } = await setup(saved([], null), { writeText });
    expect(text('jic-resume-code-pill code')).toBe('brave-otter-37');
    el.querySelector<HTMLButtonElement>('jic-resume-code-pill button')?.click();
    await fixture.whenStable();
    expect(writeText).toHaveBeenCalledWith('brave-otter-37');
    expect(text('jic-resume-code-pill [role="status"]')).toBe('Copied!');
  });

  it('asks the child to select the code when copying is not possible', async () => {
    const { fixture, el, text } = await setup(saved([], null), undefined);
    el.querySelector<HTMLButtonElement>('jic-resume-code-pill button')?.click();
    await fixture.whenStable();
    expect(text('jic-resume-code-pill [role="status"]')).toBe(
      'Copy did not work. Tap the code to select it.',
    );
  });

  it('toggles Calm motion and steps through text sizes, saving each change', async () => {
    const { fixture, el, written, text } = await setup();
    const [calm, size] = el.querySelectorAll<HTMLButtonElement>('button[jic-setting-toggle]');
    expect(calm.getAttribute('aria-pressed')).toBe('false');
    expect(size.textContent?.replace(/\s+/g, ' ').trim()).toBe('Text size: Normal');

    calm.click();
    size.click();
    await fixture.whenStable();
    expect(calm.getAttribute('aria-pressed')).toBe('true');
    expect(size.textContent?.replace(/\s+/g, ' ').trim()).toBe('Text size: Bigger');
    expect(text('.settings-status')).toBe('Text size: Bigger');
    expect(document.documentElement.getAttribute('data-motion')).toBe('calm');
    expect(document.documentElement.getAttribute('data-text-size')).toBe('large');
    expect(written.at(-1)).toEqual({ calmMotion: true, textSize: 'large', theme: 'auto' });
  });

  it('steps through the themes, putting each on <html> and announcing it', async () => {
    const { fixture, el, written, text } = await setup();
    const theme = el.querySelectorAll<HTMLButtonElement>('button[jic-setting-toggle]')[2];
    const name = () => theme.textContent?.replace(/\s+/g, ' ').trim();
    expect(name()).toBe('Theme: Auto');

    theme.click();
    await fixture.whenStable();
    expect(name()).toBe('Theme: Light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');

    theme.click();
    theme.click();
    await fixture.whenStable();
    expect(name()).toBe('Theme: High contrast');
    expect(text('.settings-status')).toBe('Theme: High contrast');
    expect(document.documentElement.getAttribute('data-theme')).toBe('high-contrast');
    expect(written.at(-1)?.theme).toBe('high-contrast');

    theme.click();
    await fixture.whenStable();
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
  });

  describe('Use my code (resume-code sync)', () => {
    const server = (answer: Awaited<ReturnType<ProgressSync['load']>>): ProgressSync => ({
      load: vi.fn(async () => answer),
      claim: vi.fn(async () => 'red-owl-17'),
      save: vi.fn(async () => undefined),
    });

    it('is not offered without a progress server (the public site)', async () => {
      const { el } = await setup(saved([], null));
      expect(el.querySelector('.use-code')).toBeNull();
      expect(el.querySelector('jic-resume-code-dialog')).toBeNull();
    });

    it('shows no code until the server issues one, then the code it issued', async () => {
      const { el, text } = await setup(saved([], null), undefined, server({ kind: 'not-found' }));
      expect(text('jic-resume-code-pill code')).toBe('Comes after your first lesson');
      expect(el.querySelector<HTMLButtonElement>('jic-resume-code-pill button')?.hidden).toBe(true);
      expect(el.querySelector('jic-resume-code-dialog .keep')).toBeNull();
    });

    it('says the progress is not online yet when lessons are done but no code came', async () => {
      const { text } = await setup(saved(['hello'], 'hello'), undefined, server({ kind: 'not-found' }));
      expect(text('jic-resume-code-pill code')).toBe('Not saved online yet');
    });

    async function tryCode(sync: ProgressSync, typed: string) {
      const page = await setup(saved(['hello'], 'hello', true), undefined, sync);
      const trigger = page.el.querySelector<HTMLButtonElement>('.use-code');
      expect(trigger?.textContent?.trim()).toBe('Use my code');
      trigger?.click();
      await page.fixture.whenStable();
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

    it('brings progress back, closes, and says so', async () => {
      const sync = server({ kind: 'found', progress: { finishedIds: ['output'], lastLessonId: 'output' } });
      const { el, text } = await tryCode(sync, 'Blue Fox 42');
      expect(sync.load).toHaveBeenCalledWith('blue-fox-42');
      expect(el.querySelector('jic-resume-code-dialog dialog')?.hasAttribute('open')).toBe(false);
      expect(text('jic-resume-code-pill code')).toBe('blue-fox-42');
      expect(text('.restored')).toBe('Welcome back! Your progress is here.');
      expect(el.querySelectorAll('jic-color-path [data-state="finished"]')).toHaveLength(2);
    });

    it('keeps the dialog open and explains when the code is not found', async () => {
      const { el, text } = await tryCode(server({ kind: 'not-found' }), 'red-owl-17');
      expect(el.querySelector('jic-resume-code-dialog dialog')?.hasAttribute('open')).toBe(true);
      expect(text('jic-resume-code-dialog [role="alert"]')).toContain('We could not find that code');
      expect(text('jic-resume-code-pill code')).toBe('brave-otter-37');
    });

    it('explains a code that is not shaped like one, without asking the server', async () => {
      const sync = server({ kind: 'not-found' });
      const { text } = await tryCode(sync, 'my name is Sam');
      expect(sync.load).not.toHaveBeenCalled();
      expect(text('jic-resume-code-dialog [role="alert"]')).toContain('A code looks like blue-fox-42');
    });
  });
});
