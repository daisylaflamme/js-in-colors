/**
 * Home (the color path, mockups 39, 40), progress saved on this device, and the global settings
 * (in the pass flyout's Settings tab; the flyout itself is covered by pass.cy.ts).
 * Progress and settings live in localStorage (ADR 0008); Cypress clears it between tests.
 */
import { emulateReducedMotion, followFocusedLink, pressEnter, tabTo } from '../support/keyboard';
import { waitForScene } from '../support/lesson';

const VIEWPORTS = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'desktop', width: 1440, height: 900 },
] as const;

const CODE = /^[a-z]{2,8}-[a-z]{3,7}-[1-9][0-9]$/;

const continueLink = () => cy.get('a.continue');
const resumeCode = () => cy.get('button[jic-pass-chip] .code');
const calmSwitch = () => cy.get('jic-settings-panel button[role="switch"]').first();
const textSize = (word: string) => cy.contains('jic-settings-panel .size', word);
const look = (word: string) => cy.contains('jic-settings-panel .look', word);

/** Opens the chip's flyout on the Settings tab. */
function openSettings(): void {
  cy.get('button[jic-pass-chip]').click();
  cy.contains('jic-pass-flyout .tab', 'Settings').click();
  cy.get('jic-settings-panel').should('be.visible');
}

/** Visit with progress already saved, as if the child had been here before. */
function visitWithProgress(path: string, finishedIds: string[], lastLessonId: string | null): void {
  cy.visit(path, {
    onBeforeLoad(win) {
      win.localStorage.setItem(
        'jic.progress',
        JSON.stringify({ v: 1, resumeCode: 'brave-otter-37', finishedIds, lastLessonId }),
      );
    },
  });
}

const runningAnimations = (doc: Document) => doc.getAnimations().filter((a) => a.playState === 'running');

for (const vp of VIEWPORTS) {
  describe(`home (${vp.name} ${vp.width}x${vp.height})`, () => {
    beforeEach(() => cy.viewport(vp.width, vp.height));

    it('greets a new visitor, offers Start, and has no a11y violations', () => {
      cy.visit('/');
      cy.title().should('eq', 'Your color path · JavaScript in Colors');
      cy.get('h1').should('have.text', 'Hi, explorer!');
      continueLink()
        .should('contain.text', 'Start: Hello, JavaScript!')
        .and('have.attr', 'href', '/lesson/hello');
      cy.get('nav[aria-label="Lessons"]').should('not.exist'); // Home has no lesson menu
      // A guest (ADR 0021): log in with a pass; nothing finished yet, so nothing to save.
      cy.get('button.have-pass').should(($b) => {
        expect($b).to.have.length(1);
        expect($b.text().trim()).to.eq('I have a pass');
      });
      cy.get('jic-concept-chip-list').should('not.exist'); // no legend row (calm Home)
      cy.get('jic-color-path li').should('have.length', 11);
      cy.get('jic-color-path [aria-current="step"]').should('contain.text', 'Hello, JavaScript!');
      cy.checkPageA11y();
    });

    it('shows saved progress on the path', () => {
      visitWithProgress('/', ['hello', 'output'], 'output');
      cy.get('h1').should('have.text', 'Welcome back!');
      continueLink().should('contain.text', 'Continue: Variables');
      cy.get('jic-color-path [data-state="finished"]').should('have.length', 2);
      cy.get('jic-color-path [data-state="current"]')
        .should('contain.text', 'You are here')
        .and('contain.text', 'Variables');
      cy.get('jic-color-path [data-state="current"] jic-dot-character').should('be.visible');
      cy.checkPageA11y();
    });
  });
}

describe('home themes', () => {
  for (const theme of ['dark', 'high-contrast'] as const) {
    it(`has no detectable a11y violations in the ${theme} theme (phone and desktop)`, () => {
      for (const [w, h] of [
        [390, 844],
        [1440, 900],
      ] as const) {
        cy.viewport(w, h);
        visitWithProgress('/', ['hello'], 'output');
        cy.document().then((doc) => doc.documentElement.setAttribute('data-theme', theme));
        cy.get('h1').should('be.visible');
        cy.checkPageA11y();
      }
    });
  }
});

describe('progress on this device', () => {
  it('a first visit is a guest; "Save my progress" gives a code, and it is kept', () => {
    cy.viewport(1440, 900);
    cy.visit('/');
    resumeCode().should('have.text', 'My pass');
    cy.window().then((win) =>
      expect(JSON.parse(win.localStorage.getItem('jic.progress') ?? '{}').resumeCode).to.eq(''),
    );
    cy.get('button[jic-pass-chip]').click();
    cy.contains('jic-my-pass-panel h2', 'You are exploring as a guest');
    cy.contains('jic-my-pass-panel button', 'Save my progress').click();
    cy.contains('jic-my-pass-panel h2', 'This is your pass!');
    resumeCode()
      .invoke('text')
      .should('match', CODE)
      .then((code) => {
        cy.get('jic-pass-card .code').should('have.text', code);
        cy.reload();
        resumeCode().should('have.text', code);
        cy.window().then((win) =>
          expect(JSON.parse(win.localStorage.getItem('jic.progress') ?? '{}').resumeCode).to.eq(code),
        );
        cy.viewport(1440, 900);
        cy.visit('/lesson/variables');
        cy.get('jic-lesson-header button[jic-pass-chip] .code').should('have.text', code);
      });
  });

  it('finishes a lesson with the keyboard and shows it on the path after a reload', () => {
    cy.viewport(390, 844);
    cy.visit('/');
    cy.get('h1').should('be.visible');
    cy.get('#main').focus();
    tabTo('a.continue');
    followFocusedLink();
    cy.location('pathname').should('eq', '/lesson/hello');

    for (let scene = 1; scene <= 4; scene++) {
      waitForScene(scene); // never tab while the scene is still being drawn
      cy.get('#main').focus();
      tabTo('jic-scene-nav .next');
      pressEnter();
    }
    cy.focused().should('match', 'jic-lesson-done-card h2');

    cy.reload(); // progress survives a reload
    waitForScene(1);
    cy.get('#main').focus();
    tabTo('jic-lesson-header a', 'JavaScript in Colors'); // the logo links home
    followFocusedLink();
    cy.location('pathname').should('eq', '/');
    cy.get('h1').should('have.text', 'Welcome back!');
    cy.get('jic-color-path [data-state="finished"]')
      .should('have.length', 1)
      .and('contain.text', 'Hello, JavaScript!');
    continueLink().should('contain.text', 'Continue: Say it out loud');
  });

  it('starts fresh when saved progress is broken', () => {
    cy.visit('/', { onBeforeLoad: (win) => win.localStorage.setItem('jic.progress', '{oops') });
    cy.get('h1').should('have.text', 'Hi, explorer!');
    resumeCode().should('have.text', 'My pass');
  });

  it('still works when the browser blocks storage', () => {
    cy.visit('/', {
      onBeforeLoad(win) {
        Object.defineProperty(win, 'localStorage', {
          get() {
            throw new DOMException('Storage is blocked', 'SecurityError');
          },
        });
      },
    });
    cy.get('h1').should('have.text', 'Hi, explorer!');
    resumeCode().should('have.text', 'My pass');
    openSettings();
    calmSwitch().click().should('have.attr', 'aria-checked', 'true');
    cy.focused().type('{esc}');
    continueLink().click();
    cy.get('h1').should('have.text', 'Hello, JavaScript!');
  });
});

describe('settings', () => {
  afterEach(() => cy.then(() => emulateReducedMotion('no-preference')));

  it('Calm motion and Text size apply at once and are remembered', () => {
    cy.viewport(1440, 900);
    cy.visit('/');
    openSettings();
    calmSwitch().should('have.attr', 'aria-checked', 'false').click();
    calmSwitch().should('have.attr', 'aria-checked', 'true');
    cy.get('html').should('have.attr', 'data-motion', 'calm');

    textSize('Normal').should('have.attr', 'aria-pressed', 'true');
    textSize('Bigger').click().should('have.attr', 'aria-pressed', 'true');
    cy.get('html').should('have.attr', 'data-text-size', 'larger').and('have.css', 'font-size', '20px');
    cy.checkPageA11y();

    cy.reload();
    cy.get('html').should('have.attr', 'data-motion', 'calm').and('have.css', 'font-size', '20px');
    cy.document().then((doc) => {
      expect(doc.documentElement.scrollWidth).to.be.at.most(doc.documentElement.clientWidth);
    });
    openSettings();
    calmSwitch().should('have.attr', 'aria-checked', 'true');
    textSize('Normal').click(); // back to Normal
    cy.get('html').should('not.have.attr', 'data-text-size');
  });

  it('Colors are picked with the keyboard and remembered', () => {
    cy.viewport(1440, 900);
    cy.visit('/');
    cy.get('html').should('not.have.attr', 'data-theme');
    cy.get('h1').should('be.visible');
    cy.get('#main').focus();
    tabTo('button[jic-pass-chip]');
    pressEnter();
    tabTo('jic-pass-flyout .tab', 'Settings');
    pressEnter();
    tabTo('jic-settings-panel .look', 'Dark');
    pressEnter();
    look('Dark').should('have.attr', 'aria-pressed', 'true');
    cy.get('html').should('have.attr', 'data-theme', 'dark');
    cy.checkPageA11y();

    cy.reload();
    cy.get('html').should('have.attr', 'data-theme', 'dark');
    openSettings();
    look('Dark').should('have.attr', 'aria-pressed', 'true');
    look('High contrast').click();
    cy.get('html').should('have.attr', 'data-theme', 'high-contrast');
    cy.checkPageA11y();
  });

  for (const vp of [VIEWPORTS[0], VIEWPORTS[2]]) {
    it(`a lesson has the pass chip in its header and "Back to color path" in its menu (${vp.name})`, () => {
      cy.viewport(vp.width, vp.height);
      cy.visit('/lesson/hello');
      cy.get('aside[aria-label="Your progress"]').should('not.exist'); // the old code and theme card
      cy.get('jic-lesson-header button[jic-pass-chip]').click();
      cy.contains('jic-pass-flyout .tab', 'Settings').click();
      look('High contrast').click();
      cy.get('html').should('have.attr', 'data-theme', 'high-contrast');
      cy.checkPageA11y();
      cy.focused().type('{esc}');
      cy.focused().should('match', 'button[jic-pass-chip]');
      if (vp.name === 'phone') {
        cy.get('button[aria-label="Lesson menu"]').click();
        cy.get('dialog#lesson-menu').should('have.attr', 'open');
      }
      cy.contains('jic-lesson-menu a.back-home', 'Back to color path').click();
      cy.location('pathname').should('eq', '/');
    });
  }

  it('the path ring breathes normally (control)', () => {
    cy.viewport(1440, 900);
    cy.then(() => emulateReducedMotion('no-preference'));
    cy.visit('/');
    cy.get('jic-color-path [data-state="current"]').should('be.visible');
    cy.document().should((doc) => expect(runningAnimations(doc).length).to.be.greaterThan(0));
  });

  it('with Calm motion on, nothing keeps moving: Home and a lesson', () => {
    cy.viewport(1440, 900);
    cy.then(() => emulateReducedMotion('no-preference')); // the toggle alone must be enough
    cy.visit('/');
    openSettings();
    calmSwitch().click();
    cy.focused().type('{esc}');
    cy.document().should((doc) => expect(runningAnimations(doc)).to.have.length(0));

    continueLink().click();
    cy.get('h1').should('have.text', 'Hello, JavaScript!');
    waitForScene(1);
    cy.get('#main').focus();
    tabTo('jic-scene-nav .next');
    pressEnter();
    cy.document().should((doc) => expect(runningAnimations(doc)).to.have.length(0));
  });
});
