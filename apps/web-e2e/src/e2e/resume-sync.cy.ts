/**
 * Resume-code sync (ADR 0018, 0021) on Home, against a live build (where the progress server runs):
 *   CYPRESS_chatMode=live npx nx e2e web-e2e --configuration=live --spec src/e2e/resume-sync.cy.ts
 * The progress server is faked with cy.intercept. Other builds keep the pass on the device
 * (pass.cy.ts checks that flow).
 */
import { pressEnter, tabTo } from '../support/keyboard';

const describeLive = Cypress.env('chatMode') === 'live' ? describe : describe.skip;

/** Progress on this device; `codeOnServer` says whether the server issued its code (ADR 0018). */
const visitWithProgress = (finishedIds: string[], codeOnServer = true) =>
  cy.visit('/', {
    onBeforeLoad(win) {
      win.localStorage.setItem(
        'jic.progress',
        JSON.stringify({
          v: 1,
          resumeCode: 'brave-otter-37',
          finishedIds,
          lastLessonId: 'hello',
          codeOnServer,
        }),
      );
    },
  });

/** Autosave runs on every visit: answer it unless a test says otherwise (later intercepts win). */
beforeEach(() => {
  cy.intercept('POST', '/api/progress/*', { statusCode: 204 });
  cy.intercept('POST', '/api/progress', { statusCode: 201, body: { code: 'gold-yak-55' } });
});

const dialog = () => cy.get('jic-resume-code-dialog dialog');
const chipCode = () => cy.get('button[jic-pass-chip] .code');

/** Chip → My Pass → "Not you? Use a different pass", with the keyboard. */
function openRestoreWithKeyboard(): void {
  cy.get('h1').should('be.visible');
  cy.get('#main').focus();
  tabTo('button[jic-pass-chip]');
  pressEnter();
  tabTo('jic-my-pass-panel .different');
  pressEnter();
  dialog().should('have.attr', 'open');
}

for (const vp of [
  { name: 'phone', width: 390, height: 844 },
  { name: 'desktop', width: 1440, height: 900 },
] as const) {
  describeLive(`resume-code sync (${vp.name})`, () => {
    beforeEach(() => cy.viewport(vp.width, vp.height));

    it('asks the server for a code only on "Save my progress", then shows the code it issued', () => {
      const claims: unknown[] = [];
      cy.intercept('POST', '/api/progress', (req) => {
        claims.push(req.body);
        req.reply({ statusCode: 201, body: { code: 'gold-yak-55' }, delay: 800 });
      }).as('claim');
      visitWithProgress(['hello'], false);
      // A guest (ADR 0021): a code made on this device by an older version is never shown.
      chipCode().should('have.text', 'My pass');
      cy.get('button[jic-pass-chip]').click();
      cy.get('jic-pass-card .code').should('have.text', 'Not saved yet');
      cy.checkPageA11y();
      // A guest is never sent (autosave would have claimed while the tab was checked).
      cy.wrap(claims).should('have.length', 0);

      cy.contains('jic-my-pass-panel button', 'Save my progress').click();
      cy.contains('jic-my-pass-panel button', 'Making your pass…');
      cy.wait('@claim')
        .its('request.body')
        .should('deep.equal', { finishedIds: ['hello'], lastLessonId: 'hello' });
      cy.get('jic-my-pass-panel h2').should('have.text', 'This is your pass!');
      cy.wrap(claims).should('have.length', 1);
      cy.get('jic-pass-card .code').should('have.text', 'gold-yak-55');
      chipCode().should('have.text', 'gold-yak-55');
      cy.window().then((win) => {
        const saved = JSON.parse(win.localStorage.getItem('jic.progress') ?? '{}') as Record<string, unknown>;
        expect(saved).to.include({ resumeCode: 'gold-yak-55', codeOnServer: true });
      });
    });

    it('brings progress back with the keyboard, keeps this device’s, and saves the result', () => {
      cy.intercept('GET', '/api/progress/blue-fox-42', {
        statusCode: 200,
        body: { finishedIds: ['output', 'variables'], lastLessonId: 'variables' },
      }).as('load');
      cy.intercept('POST', '/api/progress/blue-fox-42', { statusCode: 204 }).as('save');
      visitWithProgress(['hello']);

      openRestoreWithKeyboard();
      cy.focused().should('have.attr', 'autocomplete', 'off').and('have.attr', 'placeholder', 'swift-dog-11');
      cy.focused().type('Blue Fox 42');
      cy.checkPageA11y();
      pressEnter();

      cy.wait('@load');
      cy.get('jic-resume-code-dialog h2').should(($h) =>
        expect($h.text().trim()).to.eq('Welcome back, blue-fox-42!'),
      );
      cy.focused().should('have.text', 'Let’s go');
      cy.checkPageA11y();
      pressEnter();
      dialog().should('not.have.attr', 'open');
      cy.focused().should('match', 'button[jic-pass-chip]');
      chipCode().should('have.text', 'blue-fox-42');
      cy.get('jic-color-path [data-state="finished"]').should('have.length', 3);
      cy.wait('@save')
        .its('request.body')
        .should('deep.equal', { finishedIds: ['hello', 'output', 'variables'], lastLessonId: 'variables' });
      cy.window().then((win) => {
        const saved = JSON.parse(win.localStorage.getItem('jic.progress') ?? '{}') as { resumeCode?: string };
        expect(saved.resumeCode).to.eq('blue-fox-42');
      });
      cy.checkPageA11y();
    });

    it('says so when a code is not found, and changes nothing; Esc closes', () => {
      cy.intercept('GET', '/api/progress/*', { statusCode: 404, body: { error: 'not-found' } }).as('load');
      visitWithProgress(['hello']);
      openRestoreWithKeyboard();
      cy.focused().type('red-owl-17{enter}');
      cy.wait('@load');
      cy.get('jic-resume-code-dialog [role="alert"]').should('contain.text', 'That pass did not work');
      cy.focused().should('have.attr', 'aria-invalid', 'true');
      cy.checkPageA11y();
      cy.focused().type('{esc}');
      dialog().should('not.have.attr', 'open');
      cy.focused().should('match', 'button[jic-pass-chip]');
      chipCode().should('have.text', 'brave-otter-37');
    });

    it('logs out, then logs in on a new device with the same code', () => {
      cy.intercept('GET', '/api/progress/brave-otter-37', {
        statusCode: 200,
        body: { finishedIds: ['hello'], lastLessonId: 'hello' },
      }).as('load');
      visitWithProgress(['hello']);
      cy.get('button[jic-pass-chip]').click();
      cy.contains('jic-my-pass-panel button', 'Log out').click();
      cy.get('jic-my-pass-panel .lead').should('contain.text', 'Your progress stays saved in your pass.');
      cy.contains('jic-my-pass-panel .choices button', 'Log out').click();
      chipCode().should('have.text', 'My pass');
      cy.get('jic-color-path [data-state="finished"]').should('have.length', 0);

      cy.clearLocalStorage(); // a new device
      cy.visit('/');
      cy.contains('button.have-pass', 'I have a pass').click();
      cy.focused().type('brave-otter-37{enter}');
      cy.wait('@load');
      cy.focused().click(); // Let’s go
      chipCode().should('have.text', 'brave-otter-37');
      cy.get('jic-color-path [data-state="finished"]').should('have.length', 1);
    });

    it('offers "I have a pass" to a guest', () => {
      cy.intercept('GET', '/api/progress/swift-dog-11', {
        statusCode: 200,
        body: { finishedIds: ['hello'], lastLessonId: 'hello' },
      }).as('load');
      cy.visit('/');
      cy.contains('button.have-pass', 'I have a pass').click();
      dialog().should('have.attr', 'open');
      cy.focused().type('swift-dog-11{enter}');
      cy.wait('@load');
      cy.get('jic-resume-code-dialog h2').should(($h) =>
        expect($h.text().trim()).to.eq('Welcome back, swift-dog-11!'),
      );
      cy.focused().click();
      cy.get('h1').should('have.text', 'Welcome back!');
      cy.get('button.have-pass').should('not.exist');
    });
  });
}

describeLive('settings travel with the pass (ADR 0020)', () => {
  const passSettings = {
    calmMotion: true,
    textSize: 'larger',
    theme: 'dark',
    readAloud: false,
    updatedAt: 1_000,
  };

  it('a restored pass brings its settings, and a changed setting is saved to the pass', () => {
    cy.intercept('GET', '/api/progress/blue-fox-42', {
      statusCode: 200,
      body: { finishedIds: ['output'], lastLessonId: 'output', settings: passSettings },
    }).as('load');
    visitWithProgress(['hello']);
    openRestoreWithKeyboard();
    cy.focused().type('blue-fox-42{enter}');
    cy.wait('@load');
    // The pass's settings win over this device's, at once and after a reload.
    cy.get('html').should('have.attr', 'data-theme', 'dark').and('have.attr', 'data-text-size', 'larger');
    cy.get('html').should('have.attr', 'data-motion', 'calm');
    cy.focused().click();
    // Every save from here on, in order (autosave may send more than once).
    const sent: { settings?: Record<string, unknown> }[] = [];
    cy.intercept('POST', '/api/progress/blue-fox-42', (req) => {
      sent.push(req.body as (typeof sent)[number]);
      req.reply({ statusCode: 204 });
    });
    cy.reload();
    cy.get('html').should('have.attr', 'data-theme', 'dark');
    // Autosave at start sends the pass's settings back as they are.
    cy.wrap(sent).should((bodies) => expect(bodies.map((b) => b.settings)).to.deep.include(passSettings));

    cy.get('button[jic-pass-chip]').click();
    cy.contains('jic-pass-flyout .tab', 'Settings').click();
    cy.get('jic-settings-panel .saved').should(($p) => expect($p.text().trim()).to.eq('Saved to your pass'));
    cy.contains('jic-settings-panel button.look', 'Light').click();
    cy.wrap(sent).should((bodies) => {
      const settings = bodies.at(-1)?.settings ?? {};
      expect(settings).to.include({ theme: 'light', textSize: 'larger', calmMotion: true, readAloud: false });
      expect(settings['updatedAt']).to.be.greaterThan(1_000);
    });
    cy.get('jic-settings-panel .saved').should(($p) => expect($p.text().trim()).to.eq('Saved to your pass'));
    cy.checkPageA11y();
  });
});

describeLive('resume-code sync in the dark and high-contrast themes', () => {
  for (const theme of ['dark', 'high-contrast']) {
    it(`the dialog and its message pass axe (${theme})`, () => {
      cy.intercept('GET', '/api/progress/*', { statusCode: 404, body: { error: 'not-found' } });
      visitWithProgress([]);
      cy.document().then((doc) => doc.documentElement.setAttribute('data-theme', theme));
      openRestoreWithKeyboard();
      cy.focused().type('red-owl-17{enter}');
      cy.get('jic-resume-code-dialog [role="alert"]').should('not.be.empty');
      cy.checkPageA11y();
    });
  }
});
