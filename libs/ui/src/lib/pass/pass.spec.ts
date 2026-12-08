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
  it('shows the pass, where it is saved, and one picture button; no Share, Print or Copy', async () => {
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
    const buttons = [...el.querySelectorAll('button')].map((b) => b.textContent?.trim());
    expect(buttons).toEqual(['Download my pass picture', 'Not you? Use a different pass']);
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
    expect(text('[role="status"]')).toBe('Your pass picture is saved.');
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
