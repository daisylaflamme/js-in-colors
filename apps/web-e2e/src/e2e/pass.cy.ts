/**
 * The Explorer Pass (docs/mockups/pass-and-settings.md): the header chip and its one flyout with
 * My Pass and Settings, at the three sizes and in the three themes. The pretend account
 * (ADR 0021): a guest saves their progress to a pass, logs out, and logs back in with the code
 * (this build keeps the pass on the device). Passes across devices need the progress server: see
 * resume-sync.cy.ts (live build).
 */
import { pressEnter, tabTo } from '../support/keyboard';

const VIEWPORTS = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'desktop', width: 1440, height: 900 },
] as const;

const chip = () => cy.get('button[jic-pass-chip]');
const flyout = () => cy.get('jic-pass-flyout dialog');

/** Visit with progress saved, and record the files the page asks the browser to download. */
function visitWithPass(path = '/', resumeCode = 'swift-dog-11'): void {
  cy.visit(path, {
    onBeforeLoad(win) {
      win.localStorage.setItem(
        'jic.progress',
        JSON.stringify({ v: 1, resumeCode, finishedIds: ['hello'], lastLessonId: 'output' }),
      );
      const downloads: string[] = [];
      (win as unknown as { downloads: string[] }).downloads = downloads;
      const click = win.HTMLAnchorElement.prototype.click;
      win.HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
        if (this.download) downloads.push(this.download);
        else click.call(this);
      };
    },
  });
}

for (const vp of VIEWPORTS) {
  describe(`pass flyout (${vp.name} ${vp.width}x${vp.height})`, () => {
    beforeEach(() => cy.viewport(vp.width, vp.height));

    it('opens from the chip with the keyboard, switches tabs, and Esc returns focus', () => {
      visitWithPass();
      cy.get('h1').should('have.text', 'Welcome back!');
      // Phone: the code is visually hidden (still in the button's name).
      if (vp.name === 'phone') chip().find('.code').invoke('outerWidth').should('be.at.most', 1);
      else chip().find('.code').should('be.visible').and('have.text', 'swift-dog-11');

      cy.get('#main').focus();
      tabTo('button[jic-pass-chip]');
      pressEnter();
      flyout().should('have.attr', 'open');
      chip().should('have.attr', 'aria-expanded', 'true');
      cy.focused().should('contain.text', 'My Pass').and('have.attr', 'aria-pressed', 'true');
      cy.get('jic-my-pass-panel h2').should(($h) =>
        expect($h.text().trim()).to.eq('Welcome back, swift-dog-11!'),
      );
      cy.get('jic-pass-card .count').should('have.text', '1 of 10 lessons');

      // Phone: a bottom sheet. Tablet and desktop: a panel on the right edge (retried until the
      // slide-in animation has finished).
      flyout().should(($d) => {
        const box = $d[0].getBoundingClientRect();
        const page = $d[0].ownerDocument.documentElement; // without the scrollbar
        if (vp.name === 'phone') {
          expect(box.bottom).to.be.closeTo(page.clientHeight, 1);
          expect(box.width).to.be.closeTo(page.clientWidth, 1);
        } else {
          expect(box.right).to.be.closeTo(page.clientWidth, 1);
          expect(box.width).to.be.at.most(461);
        }
      });
      cy.checkPageA11y();

      tabTo('jic-pass-flyout .tab', 'Settings');
      pressEnter();
      cy.get('jic-settings-panel h2').should('have.text', 'Make it comfy');
      cy.checkPageA11y();

      cy.focused().type('{esc}');
      flyout().should('not.have.attr', 'open');
      cy.focused().should('match', 'button[jic-pass-chip]').and('have.attr', 'aria-expanded', 'false');
      cy.document().then((doc) => {
        expect(doc.documentElement.scrollWidth).to.be.at.most(doc.documentElement.clientWidth);
      });
    });

    it('a guest saves to a pass, logs out after asking, and logs back in with the keyboard', () => {
      visitWithPass('/', '');
      cy.get('h1').should('have.text', 'Welcome back!');
      chip().find('.code').should('have.text', 'My pass');
      // Home offers both to a guest with a finished lesson.
      cy.get('#main').focus();
      tabTo('button.save-pass', 'Save my progress');
      pressEnter();
      cy.get('jic-my-pass-panel h2').should('have.text', 'You are exploring as a guest');
      cy.get('jic-pass-card .code').should('have.text', 'Not saved yet');
      cy.checkPageA11y();

      tabTo('jic-my-pass-panel button', 'Save my progress');
      pressEnter();
      cy.get('jic-my-pass-panel h2').should('have.text', 'This is your pass!');
      cy.focused().should('match', 'jic-my-pass-panel h2');
      cy.get('jic-my-pass-panel .explain').should('contain.text', 'username and password in one');
      cy.checkPageA11y();
      cy.get('jic-pass-card .code')
        .invoke('text')
        .then((code) => {
          tabTo('jic-my-pass-panel button', 'Done');
          pressEnter();
          cy.get('jic-my-pass-panel h2').should(($h) =>
            expect($h.text().trim()).to.eq(`Welcome back, ${code}!`),
          );

          tabTo('jic-my-pass-panel button', 'Log out');
          pressEnter();
          cy.focused().should('contain.text', 'Stay logged in');
          cy.checkPageA11y();
          tabTo('jic-my-pass-panel .choices button', 'Log out');
          pressEnter();
          cy.get('jic-my-pass-panel h2').should('have.text', 'You are exploring as a guest');
          cy.get('jic-my-pass-panel .notice').should('have.text', 'You logged out.');
          cy.get('jic-pass-card .count').should('have.text', '0 of 10 lessons');

          tabTo('jic-my-pass-panel button', 'I have a pass');
          pressEnter();
          cy.get('jic-resume-code-dialog h2').should('have.text', 'Log in with your pass');
          cy.focused().type(`${code}{enter}`);
          cy.get('jic-resume-code-dialog h2').should(($h) =>
            expect($h.text().replace(/\s+/g, ' ').trim()).to.eq(`Welcome back, ${code}!`),
          );
          cy.focused().type('{enter}'); // Let’s go
          chip().find('.code').should('have.text', code);
          cy.get('jic-color-path [data-state="finished"]').should('have.length', 1);
        });
    });

    it('downloads the pass picture as explorer-pass-<code>.png', () => {
      visitWithPass();
      chip().click();
      cy.contains('jic-my-pass-panel button', 'Download my pass picture').click();
      // Drawing waits for the web fonts, so give it time.
      cy.get('jic-my-pass-panel .download [role="status"]', { timeout: 15000 }).should(($s) =>
        expect($s.text().trim()).to.eq('Your pass picture is saved.'),
      );
      cy.window().its('downloads').should('deep.equal', ['explorer-pass-swift-dog-11.png']);
    });
  });
}

describe('pass flyout themes', () => {
  for (const theme of ['dark', 'high-contrast'] as const) {
    it(`both tabs pass axe in the ${theme} theme (phone and desktop)`, () => {
      for (const [w, h] of [
        [390, 844],
        [1440, 900],
      ] as const) {
        cy.viewport(w, h);
        visitWithPass('/lesson/output');
        cy.document().then((doc) => doc.documentElement.setAttribute('data-theme', theme));
        chip().click();
        cy.get('jic-my-pass-panel').should('be.visible');
        cy.checkPageA11y();
        cy.contains('jic-my-pass-panel button', 'Log out').click();
        cy.contains('jic-my-pass-panel h2', 'Log out of');
        cy.checkPageA11y();
        cy.contains('jic-my-pass-panel .choices button', 'Log out').click();
        cy.contains('jic-my-pass-panel h2', 'guest');
        cy.checkPageA11y();
        cy.contains('jic-my-pass-panel button', 'Save my progress').click();
        cy.contains('jic-my-pass-panel h2', 'This is your pass!');
        cy.checkPageA11y();
        cy.contains('jic-pass-flyout .tab', 'Settings').click();
        cy.get('jic-settings-panel').should('be.visible');
        cy.checkPageA11y();
      }
    });
  }
});

describe('color path tooltips', () => {
  it('show the name and topic on keyboard focus and hover; Esc hides them', () => {
    cy.viewport(1440, 900);
    visitWithPass();
    cy.get('h1').should('be.visible');
    cy.get('#main').focus();
    tabTo('jic-color-path a', 'Variables');
    cy.focused()
      .invoke('attr', 'aria-describedby')
      .then((id) => {
        cy.get(`#${id}`)
          .should('be.visible')
          .and('have.attr', 'role', 'tooltip')
          .and('contain.text', 'Variables');
        cy.checkPageA11y();
        cy.focused().type('{esc}');
        cy.get(`#${id}`).should('not.be.visible');
      });
    cy.contains('jic-color-path a', 'Magic machines').trigger('mouseenter');
    cy.contains('jic-color-path jic-tooltip', 'Functions').should('be.visible');
  });
});
