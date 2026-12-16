import { TestBed } from '@angular/core/testing';
import { MyPassPanelComponent } from './my-pass-panel';
import { PassChipComponent } from './pass-chip';
import { SettingsPanelComponent } from './settings-panel';

async function render<T>(type: new (...args: never[]) => T, inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(type);
  for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const text = (selector: string) => el.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();
  return { fixture, el, text };
}

describe('PassChipComponent', () => {
  it('is named with the code (visible from sm up), and says "My pass" without one', async () => {
    const { fixture, el, text } = await render(PassChipComponent, { code: 'swift-dog-11' });
    expect(el.getAttribute('aria-haspopup')).toBe('dialog');
    expect(el.getAttribute('aria-expanded')).toBe('false');
    expect(text('.code')).toBe('swift-dog-11');
    expect(el.textContent?.replace(/\s+/g, ' ').trim()).toBe('My pass: swift-dog-11');
    fixture.componentRef.setInput('code', '');
    fixture.componentRef.setInput('expanded', true);
    await fixture.whenStable();
    expect(el.textContent?.replace(/\s+/g, ' ').trim()).toBe('My pass');
    expect(el.getAttribute('aria-expanded')).toBe('true');
  });
});

describe('MyPassPanelComponent', () => {
  const buttonsOf = (el: HTMLElement) => [...el.querySelectorAll('button')].map((b) => b.textContent?.trim());

  it('logged in: the pass, where it is saved, the picture, a different pass and Log out; no Share, Print or Copy', async () => {
    const { el, text } = await render(MyPassPanelComponent, {
      code: 'swift-dog-11',
      finished: 4,
      total: 10,
      synced: true,
    });
    expect(text('h2')).toBe('Welcome back, swift-dog-11!');
    expect(text('jic-pass-card .code')).toBe('swift-dog-11');
    expect(text('jic-pass-card .count')).toBe('4 of 10 lessons');
    expect(text('.info')).toBe(
      'Your progress is saved under this pass. Use this code on any device to keep going.',
    );
    expect(buttonsOf(el)).toEqual(['Download my pass picture', 'Not you? Use a different pass', 'Log out']);
    expect(text('.caption')).toBe('Saves a picture in your Downloads folder');
  });

  it('asks the owner to download and to use a different pass, and announces the picture', async () => {
    const { fixture, el, text } = await render(MyPassPanelComponent, { code: 'swift-dog-11', synced: true });
    const download = vi.fn();
    const restore = vi.fn();
    fixture.componentInstance.downloadRequested.subscribe(download);
    fixture.componentInstance.restoreRequested.subscribe(restore);
    el.querySelector<HTMLButtonElement>('.primary')?.click();
    el.querySelector<HTMLButtonElement>('.different')?.click();
    expect(download).toHaveBeenCalledOnce();
    expect(restore).toHaveBeenCalledOnce();
    fixture.componentRef.setInput('pictureState', 'saved');
    await fixture.whenStable();
    expect(text('.download [role="status"]')).toBe('Your pass picture is saved.');
  });

  it('a guest: not saved yet, "Save my progress" and "I have a pass", and says why saving failed', async () => {
    const { fixture, el, text } = await render(MyPassPanelComponent, {
      mode: 'guest',
      finished: 2,
      total: 10,
    });
    expect(text('h2')).toBe('You are exploring as a guest');
    expect(text('jic-pass-card .code')).toBe('Not saved yet');
    expect(text('.lead')).toContain('only on this device');
    expect(buttonsOf(el)).toEqual(['Save my progress', 'I have a pass']);
    const save = vi.fn();
    const restore = vi.fn();
    fixture.componentInstance.saveRequested.subscribe(save);
    fixture.componentInstance.restoreRequested.subscribe(restore);
    el.querySelector<HTMLButtonElement>('.primary')?.click();
    el.querySelector<HTMLButtonElement>('.different')?.click();
    expect(save).toHaveBeenCalledOnce();
    expect(restore).toHaveBeenCalledOnce();

    fixture.componentRef.setInput('saving', true);
    await fixture.whenStable();
    const button = el.querySelector<HTMLButtonElement>('.primary');
    expect(button?.textContent?.trim()).toBe('Making your pass…');
    expect(button?.getAttribute('aria-disabled')).toBe('true');
    button?.click();
    expect(save).toHaveBeenCalledOnce();

    fixture.componentRef.setInput('saving', false);
    fixture.componentRef.setInput('saveProblem', 'offline');
    await fixture.whenStable();
    expect(text('[role="alert"]')).toBe('We could not save your progress right now. Try again later.');
  });

  it('a new pass: says what the code is and how to keep it, with focus on the heading', async () => {
    const { fixture, el, text } = await render(MyPassPanelComponent, { mode: 'guest' });
    fixture.componentRef.setInput('mode', 'new');
    fixture.componentRef.setInput('code', 'swift-dog-11');
    await fixture.whenStable();
    expect(text('h2')).toBe('This is your pass!');
    expect(document.activeElement).toBe(el.querySelector('h2'));
    const lines = [...el.querySelectorAll('.explain li')].map((li) =>
      li.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(lines).toEqual([
      'swift-dog-11 is your pass code. It is your username and password in one.',
      'Your finished lessons and your settings are saved in your pass.',
      'It has no name and nothing about you. This device remembers it for you.',
      'On another device, tap “I have a pass” and type your code.',
    ]);
    expect(text('.keep')).toBe('Keep it safe: download the picture, or take a screenshot.');
    expect(buttonsOf(el)).toEqual(['Download my pass picture', 'Done']);
    const done = vi.fn();
    fixture.componentInstance.doneRequested.subscribe(done);
    el.querySelector<HTMLButtonElement>('.secondary')?.click();
    expect(done).toHaveBeenCalledOnce();
  });

  it('asks before logging out, with focus on "Stay logged in"', async () => {
    const { fixture, el, text } = await render(MyPassPanelComponent, { code: 'swift-dog-11' });
    const asked = vi.fn();
    const confirmed = vi.fn();
    const cancelled = vi.fn();
    fixture.componentInstance.logoutRequested.subscribe(asked);
    fixture.componentInstance.logoutConfirmed.subscribe(confirmed);
    fixture.componentInstance.logoutCancelled.subscribe(cancelled);
    el.querySelector<HTMLButtonElement>('.logout')?.click();
    expect(asked).toHaveBeenCalledOnce();
    fixture.componentRef.setInput('mode', 'confirm-logout');
    await fixture.whenStable();
    expect(text('h2')).toBe('Log out of swift-dog-11?');
    expect(text('.lead')).toBe(
      'Your progress stays saved on this device. To come back, log in with your code: swift-dog-11.',
    );
    expect(document.activeElement?.textContent?.trim()).toBe('Stay logged in');
    // The focused button's group carries the question and the code, for screen readers.
    const group = el.querySelector('.choices[role="group"]');
    expect(el.querySelector(`#${group?.getAttribute('aria-labelledby')}`)?.textContent?.trim()).toBe(
      'Log out of swift-dog-11?',
    );
    expect(el.querySelector(`#${group?.getAttribute('aria-describedby')}`)).toBe(el.querySelector('.lead'));
    el.querySelector<HTMLButtonElement>('.secondary')?.click();
    el.querySelector<HTMLButtonElement>('.primary')?.click();
    expect(cancelled).toHaveBeenCalledOnce();
    expect(confirmed).toHaveBeenCalledOnce();
  });
});

describe('SettingsPanelComponent', () => {
  it('shows each setting with words: switches say On/Off, choices are pressed buttons in named groups', async () => {
    const { el, text } = await render(SettingsPanelComponent, {
      calmMotion: true,
      textSize: 'large',
      theme: 'dark',
      savedText: 'Saved to your pass',
    });
    expect(text('h2')).toBe('Make it comfy');
    const [calm, read] = el.querySelectorAll('button[role="switch"]');
    expect(calm.getAttribute('aria-checked')).toBe('true');
    expect(document.getElementById(calm.getAttribute('aria-labelledby') ?? '')?.textContent).toBe(
      'Calm motion',
    );
    expect(read.getAttribute('aria-checked')).toBe('false');
    const pressed = [...el.querySelectorAll('[aria-pressed="true"]')].map(
      (b) => b.querySelector('.word')?.textContent,
    );
    expect(pressed).toEqual(['Big', 'Dark']);
    const groups = [...el.querySelectorAll('[role="group"]')].map(
      (g) => document.getElementById(g.getAttribute('aria-labelledby') ?? '')?.textContent,
    );
    expect(groups).toEqual(['Text size', 'Colors']);
    expect(text('.saved')).toBe('Saved to your pass');
  });

  it('emits what was picked, and hides Read to me where the browser cannot speak', async () => {
    const { fixture, el } = await render(SettingsPanelComponent, { readAloudAvailable: false });
    const picked: unknown[] = [];
    const c = fixture.componentInstance;
    c.calmMotionToggled.subscribe(() => picked.push('calm'));
    c.textSizeChanged.subscribe((v) => picked.push(v));
    c.themeChanged.subscribe((v) => picked.push(v));
    el.querySelector<HTMLButtonElement>('button[role="switch"]')?.click();
    el.querySelectorAll<HTMLButtonElement>('.size')[2].click();
    el.querySelectorAll<HTMLButtonElement>('.look')[0].click();
    expect(picked).toEqual(['calm', 'larger', 'light']);
    expect(el.querySelectorAll('button[role="switch"]')).toHaveLength(1);
  });
});
