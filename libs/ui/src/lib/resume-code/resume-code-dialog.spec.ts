import { TestBed } from '@angular/core/testing';
import { RESUME_CODE_MESSAGES, ResumeCodeDialogComponent, type ResumeCodeStatus } from './resume-code-dialog';

describe('ResumeCodeDialogComponent', () => {
  async function setup(status: ResumeCodeStatus = 'idle') {
    const fixture = TestBed.createComponent(ResumeCodeDialogComponent);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('status', status);
    fixture.componentRef.setInput('currentCode', 'brave-otter-37');
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const field = el.querySelector('input') as HTMLInputElement;
    const submitted = vi.fn();
    const closed = vi.fn();
    fixture.componentInstance.submitted.subscribe(submitted);
    fixture.componentInstance.closed.subscribe(closed);
    return { fixture, el, field, submitted, closed };
  }

  it('is a labelled modal form with the field focused and described by its hint', async () => {
    const { el, field } = await setup();
    const dialog = el.querySelector('dialog') as HTMLDialogElement;
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(document.getElementById(dialog.getAttribute('aria-labelledby') ?? '')?.textContent).toBe(
      'Type your pass code',
    );
    expect(el.querySelector(`label[for="${field.id}"]`)?.textContent).toBe('Your pass code');
    expect(field.placeholder).toBe('swift-dog-11');
    expect(document.activeElement).toBe(field);
    expect(field.getAttribute('autocomplete')).toBe('off');
    expect(field.hasAttribute('aria-invalid')).toBe(false);
    expect(document.getElementById(field.getAttribute('aria-describedby') ?? '')?.textContent).toContain(
      'swift-dog-11',
    );
    expect(el.querySelector('button[type="submit"]')?.textContent?.trim()).toBe('Use this pass');
    expect(el.textContent).toContain('brave-otter-37');
  });

  it('sends what was typed', async () => {
    const { fixture, el, field, submitted } = await setup();
    field.value = 'Blue Fox 42';
    field.dispatchEvent(new Event('input'));
    el.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
    expect(submitted).toHaveBeenCalledWith('Blue Fox 42');
  });

  it.each(Object.keys(RESUME_CODE_MESSAGES) as (keyof typeof RESUME_CODE_MESSAGES)[])(
    'explains %s, tied to the field',
    async (status) => {
      const { el, field } = await setup(status);
      const error = el.querySelector('[role="alert"]');
      expect(error?.textContent?.trim()).toBe(RESUME_CODE_MESSAGES[status]);
      expect(error?.querySelector('jic-icon')).not.toBeNull();
      expect(field.getAttribute('aria-invalid')).toBe('true');
      expect(field.getAttribute('aria-describedby')?.split(' ')).toContain(error?.id);
    },
  );

  it('does not send twice while looking', async () => {
    const { el, submitted } = await setup('busy');
    const go = el.querySelector('button[type="submit"]');
    expect(go?.textContent?.trim()).toBe('Looking…');
    expect(go?.getAttribute('aria-disabled')).toBe('true');
    el.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(submitted).not.toHaveBeenCalled();
  });

  it('closes with Cancel, the X and Esc', async () => {
    const { el, closed } = await setup();
    el.querySelector<HTMLButtonElement>('.cancel')?.click();
    el.querySelector<HTMLButtonElement>('.close')?.click();
    el.querySelector('dialog')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closed).toHaveBeenCalledTimes(3);
  });

  it('says welcome with the avatar once the pass is back, and moves focus to its button', async () => {
    const { fixture, el, closed } = await setup();
    fixture.componentRef.setInput('welcomeCode', 'swift-dog-11');
    await fixture.whenStable();
    expect(el.querySelector('form')).toBeNull();
    expect(el.querySelector('jic-avatar')).not.toBeNull();
    const dialog = el.querySelector('dialog') as HTMLDialogElement;
    expect(document.getElementById(dialog.getAttribute('aria-labelledby') ?? '')?.textContent?.trim()).toBe(
      'Welcome back, swift-dog-11!',
    );
    const done = el.querySelector<HTMLButtonElement>('.welcome .go');
    expect(document.activeElement).toBe(done);
    done?.click();
    expect(closed).toHaveBeenCalledOnce();
  });
});
