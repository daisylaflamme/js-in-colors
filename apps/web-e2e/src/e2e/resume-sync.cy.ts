/**
 * Resume-code sync (ADR 0017) on Home, against a live build (where the progress server runs):
 *   CYPRESS_chatMode=live npx nx e2e web-e2e --configuration=live --spec src/e2e/resume-sync.cy.ts
 * The progress server is faked with cy.intercept. Other builds have no "Use my code" button
 * (home.cy.ts checks the Pages-like build).
 */
import { pressEnter, tabTo } from '../support/keyboard';

const describeLive = Cypress.env('chatMode') === 'live' ? describe : describe.skip;

const visitWithProgress = (finishedIds: string[]) =>
  cy.visit('/', {
    onBeforeLoad(win) {
      win.localStorage.setItem(
        'jic.progress',
        JSON.stringify({ v: 1, resumeCode: 'brave-otter-37', finishedIds, lastLessonId: 'hello' }),
      );
    },
  });

const dialog = () => cy.get('jic-resume-code-dialog dialog');

for (const vp of [
  { name: 'phone', width: 390, height: 844 },
  { name: 'desktop', width: 1440, height: 900 },
] as const) {
  describeLive(`resume-code sync (${vp.name})`, () => {
    beforeEach(() => cy.viewport(vp.width, vp.height));

    it('brings progress back with the keyboard, keeps this device’s, and saves the result', () => {
      cy.intercept('GET', '/api/progress/blue-fox-42', {
        statusCode: 200,
        body: { finishedIds: ['output', 'variables'], lastLessonId: 'variables' },
      }).as('load');
      cy.intercept('POST', '/api/progress/blue-fox-42', { statusCode: 204 }).as('save');
      visitWithProgress(['hello']);

      tabTo('button.use-code');
      pressEnter();
      dialog().should('have.attr', 'open');
      cy.focused().should('have.attr', 'autocomplete', 'off').type('Blue Fox 42');
      cy.checkPageA11y();
      pressEnter();

      cy.wait('@load');
      dialog().should('not.have.attr', 'open');
      cy.focused().should('have.class', 'use-code');
      cy.get('jic-resume-code-pill code').should('have.text', 'blue-fox-42');
      cy.get('.restored').should('have.text', 'Welcome back! Your progress is here.');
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
      tabTo('button.use-code');
      pressEnter();
      cy.focused().type('red-owl-17{enter}');
      cy.wait('@load');
      cy.get('jic-resume-code-dialog [role="alert"]').should('contain.text', 'We could not find that code');
      cy.focused().should('have.attr', 'aria-invalid', 'true');
      cy.checkPageA11y();
      cy.focused().type('{esc}');
      dialog().should('not.have.attr', 'open');
      cy.focused().should('have.class', 'use-code');
      cy.get('jic-resume-code-pill code').should('have.text', 'brave-otter-37');
    });
  });
}

describeLive('resume-code sync in the dark and high-contrast themes', () => {
  for (const theme of ['dark', 'high-contrast']) {
    it(`the dialog and its message pass axe (${theme})`, () => {
      cy.intercept('GET', '/api/progress/*', { statusCode: 404, body: { error: 'not-found' } });
      visitWithProgress([]);
      cy.document().then((doc) => doc.documentElement.setAttribute('data-theme', theme));
      tabTo('button.use-code');
      pressEnter();
      cy.focused().type('red-owl-17{enter}');
      cy.get('jic-resume-code-dialog [role="alert"]').should('not.be.empty');
      cy.checkPageA11y();
    });
  }
});
