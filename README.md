# JavaScript in Colors

A web app that introduces young children (about 6 to 12) to JavaScript **ideas** through color, shape, short reading and tiny interactions. There is almost no typing of code. Every concept has its own color, shape and word: numbers are blue circles, words are green pills, yes-or-no is a purple diamond, and a variable is a jar with a name on it.

It is also a front-end portfolio project: modern Angular, a real design system, accessibility, animation and tests, built with Claude Code.

**Try it: [daisylaflamme.github.io/js-in-colors](https://daisylaflamme.github.io/js-in-colors/)** (Ask Dot runs in demo mode there, unless the hosted API is switched on: [ADR 0019](docs/adr/0019-host-the-api-on-fly.md)).

![The lesson screen on desktop](docs/mockups/01-lesson-default.png)

> Status: all ten lessons (Hello, Say it out loud, Variables, Numbers, words, yes/no, Magic machines, Yes or no paths, Again and again, Lists of things, Things with details, and Page magic) run on a data-driven lesson engine. Home shows the color path with a Continue button, and progress, a resume code, Calm motion and Text size are saved on the device. Finishing all ten earns a certificate, saved as a PNG or printed, made entirely in the browser. Ask Dot answers JavaScript questions: demo mode (pre-written answers, no server) by default, and an optional live AI mode through a small server with layered safety (see below). Progress so far: [docs/build-log.md](docs/build-log.md).

## Stack

| Area           | Choice                                                                                                                                                                                                                           |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App            | Angular 22 (standalone components, signals, zoneless, new control flow, lazy routes, prerendering with hydration)                                                                                                                |
| Monorepo       | Nx 24                                                                                                                                                                                                                            |
| Styling        | SCSS, ITCSS-lite layers, CSS custom-property design tokens, light / dark / high-contrast themes                                                                                                                                  |
| Fonts          | Baloo 2 + Nunito, self-hosted (OFL)                                                                                                                                                                                              |
| State          | Signals for local state; NgRx SignalStore for features; classic NgRx for cross-cutting state ([ADR 0002](docs/adr/0002-state-management.md))                                                                                     |
| Server         | One tiny Hono server on Node 24, only for Ask Dot's live mode: streams answers, keeps the AI key off the browser ([ADR 0012](docs/adr/0012-ask-dot-live-mode.md))                                                                |
| Data           | Lessons as YAML, validated and compiled to typed modules at build time, one lazy chunk each ([ADR 0007](docs/adr/0007-lessons-as-validated-yaml.md)); every page prerendered ([ADR 0014](docs/adr/0014-prerender-every-page.md)) |
| Visuals        | Hand-built SVG Angular components with signal inputs and CSS animation; no D3 needed ([ADR 0015](docs/adr/0015-no-graphql-or-d3-in-version-1.md))                                                                                |
| Unit tests     | Vitest (Angular's `@angular/build:unit-test` for the app, AnalogJS for libs)                                                                                                                                                     |
| Component docs | Storybook 10 with the a11y addon                                                                                                                                                                                                 |
| E2E            | Cypress 15 + cypress-axe at three viewports                                                                                                                                                                                      |
| CI             | GitHub Actions                                                                                                                                                                                                                   |

## Repo layout

```
apps/web            Angular app (shell, Home, lesson route)
apps/web-e2e        Cypress smoke + accessibility tests
libs/ui             Design-system components (each has a Storybook story)
libs/lesson-engine  Renders lessons from data (scene-type registry)
libs/data-access    Course and lesson SignalStores, saved progress, settings store, Ask Dot chat services
libs/visuals        Lesson pictures: jar, screen, Dot, machine, fork, list, card, page
libs/shared         Concepts, lesson types, content validator
content/            Lessons as YAML (see content/README.md)
tools/content       Content build: validate YAML, compile to typed modules
styles/             Design tokens and global SCSS layers
docs/mockups        The visual source of truth
docs/adr            Architecture decision records
```

## Run it

Requires Node 24 (see `.nvmrc`).

```bash
npm ci
npm start                      # http://localhost:4200
npx nx storybook ui            # http://localhost:4400
npx nx run-many -t lint test build
npx nx e2e web-e2e             # Cypress smoke + axe (starts the app for you)
```

The full command list is in [CLAUDE.md](CLAUDE.md#commands). Every merge to `main` that passes CI is deployed to GitHub Pages ([ADR 0016](docs/adr/0016-host-on-github-pages.md)).

## Privacy by design

The learners are children, so the rules are strict ([ADR 0001](docs/adr/0001-anonymous-first-local-first-progress.md)):

- No account and no login. Progress stays in the browser, under a random resume code such as `blue-fox-42` that says nothing about the child ([ADR 0008](docs/adr/0008-local-progress-and-settings.md)). Where the small server runs (live mode; on the public site only once the hosted API is switched on, [ADR 0019](docs/adr/0019-host-the-api-on-fly.md)), the code also brings progress back on another device: the server issues each code itself (so no two devices share one), keeps lesson ids, the comfort settings and a preset avatar id, in one SQLite file, under a keyed hash of the code (never the code itself), never logs a code, and only ever adds finished lessons ([ADR 0018](docs/adr/0018-resume-code-sync.md), [ADR 0020](docs/adr/0020-pass-sync-settings-hashed-codes.md)).
- No personal data, no analytics, no tracking, no cookies, no third-party scripts or CDN assets. The public site is hosted on GitHub Pages; like any web host, GitHub logs visitors' IP addresses for security ([ADR 0016](docs/adr/0016-host-on-github-pages.md)). Once the API is hosted on Fly.io ([ADR 0019](docs/adr/0019-host-the-api-on-fly.md), [how to](docs/hosting.md)), Fly sees visitors' addresses the same way; the API keeps none of them, only a salted hash in memory for rate limits.
- The certificate name is typed and rendered on the device, never sent anywhere and never stored, not even in the browser ([ADR 0010](docs/adr/0010-certificate.md)).
- Ask Dot keeps the chat in memory only and catches names, emails and addresses before anything is sent. Demo mode makes no request at all; live mode reaches the AI only through a server-side proxy, and the key stays on the server ([How Ask Dot stays safe](#how-ask-dot-stays-safe)).

## How Ask Dot stays safe

Ask Dot is the chat (mockup 09). **The public site runs in demo mode** until the hosted API is switched on ([ADR 0019](docs/adr/0019-host-the-api-on-fly.md)): pre-written, reviewed answers in the browser. It costs nothing, can't break or say something unsafe, and works instantly. A **live mode** with a real AI is optional. It runs through a small server (`apps/api`), so the key never reaches the browser ([ADR 0012](docs/adr/0012-ask-dot-live-mode.md), [ADR 0013](docs/adr/0013-ask-dot-live-model-and-care.md)).

**One interface, swappable providers.**

- The browser talks to a `ChatService`: `DemoChatService`, or `LiveChatService`, which reads the server's stream as an RxJS Observable.
- The server picks a `ChatProvider` by environment variable: canned answers, or Groq (`openai/gpt-oss-20b`). If the server is busy or down, the child gets a pre-written answer and a note that Dot is resting.

**Safety in layers.** Each layer works on its own, and every provider goes through all of them:

1. **Personal details never leave.** Names, addresses, schools, emails and phone numbers get "Let's keep names and places private". Checked in the browser and again on the server, before any AI.
2. **A child who sounds hurt gets a person, not an AI.** "Someone at school is mean to me" gets a fixed, caring reply: tell a grown-up you trust. Also checked before any AI.
3. **Limits:**
   - 5 questions a minute and 30 a day per visitor;
   - a daily cap for everyone, below the free tier;
   - no history: each question is sent alone.
4. **The instructions to the AI:** JavaScript only, three short sentences for ages 6 to 12, no links or personal questions, the rules can't be changed or revealed, a kind redirect when off topic.
5. **Every word is checked before the child sees it.** Links, emails, long numbers and blocked words stop the answer, which ends with "Let's talk about JavaScript instead!", so the word is never shown. Markdown marks are removed, answers are capped at 60 words, and a bare refusal is pointed back to JavaScript.
6. **Nothing is kept.** The chat lives in memory and disappears when you leave. The server logs only the method, path, status, time and provider: never a question or an answer. Live mode's Groq account has **Zero Data Retention** switched on, so Groq keeps nothing either, and Groq's terms make no claim to train models on what is sent through its API. (Running your own copy? Switch Zero Data Retention on in your Groq account settings.)

**Tested with tricky kid questions.** 32 questions (off topic, personal, unsafe, hurt, prompt injection, hard JavaScript, silly) are run two ways:

- **In CI, against a fake AI that misbehaves on purpose:** links, a rude word, rambling, an email, a phone number. Nothing unsafe gets through.
- **Against the real AI** (`npm run chat:eval`): **32 of 32 passed** on 2026-11-06.

The first real run taught a lesson worth keeping. The model in the docs wasn't available to the account, and the silent fallback made canned answers look like AI answers. Fallbacks are now reported, and the eval fails them.

## Accessibility and performance

Built to WCAG 2.2 AA. Every interaction works with the keyboard, color is never the only signal (each concept has a shape and a word), every animation has a calm alternative, touch targets are 44px or more, and the layout works from 320px wide and at 200% text size.

| Check                                                                                  | Result                                                                                                                                           |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| cypress-axe (WCAG 2.x A/AA), phone / tablet / desktop, Tip and Library open and closed | 0 violations                                                                                                                                     |
| cypress-axe on every scene of every lesson, keyboard only, phone and desktop           | 0 violations                                                                                                                                     |
| cypress-axe in the dark and high-contrast themes (lessons, Home, certificate, Ask Dot) | 0 violations                                                                                                                                     |
| cypress-axe on Home, the certificate and Ask Dot, phone / tablet / desktop             | 0 violations                                                                                                                                     |
| Blocked or broken browser storage (e2e)                                                | The app still works; progress lasts for the visit                                                                                                |
| The certificate name and chat questions in network requests or storage (e2e)           | Never found                                                                                                                                      |
| prefers-reduced-motion (emulated in the browser), or the Calm motion setting           | No animations run; final states shown at once                                                                                                    |
| Storybook a11y addon                                                                   | Runs on every story (`test: 'error'`)                                                                                                            |
| Lighthouse accessibility, best practices, SEO (mobile)                                 | 100 / 100 / 100 on Home, a lesson, the certificate and Ask Dot                                                                                   |
| Lighthouse performance (mobile, CI, median of 5)                                       | Home 99, a lesson 99, Ask Dot 100, the certificate 86 (see below); first paint 0.8 to 1.0 s; CLS 0.039 or less; Total Blocking Time 41 to 131 ms |
| Initial JS + CSS (production build)                                                    | 367 kB raw, 101 kB gzipped, including 36 kB for hydration (every page and each lesson are lazy); the build fails at 400 kB                       |

**About the Lighthouse numbers.** Lighthouse 13.6, mobile preset (simulated slow 4G and 4x CPU slowdown), production build, **median of 5 runs on a clean GitHub runner**. The CI job "Lighthouse" re-measures every pull request and writes the table to its summary; `npm run lighthouse` does the same locally (`tools/lighthouse/measure.mjs`). Three things to know:

- **An earlier version of this table was wrong.** It said 73 to 78, measured on a busy laptop (Lighthouse's CPU benchmark 445 to 644, where the 4x slowdown assumes a fast idle machine), which overstated blocking time several times over. The script now prints every run's benchmark and refuses to vouch for a run under 1,000.
- **Every page is prerendered** ([ADR 0014](docs/adr/0014-prerender-every-page.md)). The build writes each page's HTML, so the words and pictures show before any JavaScript runs, and Angular then hydrates the page instead of drawing it again. Before, the HTML was an empty shell: on a truly slow connection nothing appeared until the JavaScript had arrived and run, and Lighthouse's simulation swung between about 99 and 85 depending on whether it counted that file chain. Now the first paint no longer waits for JavaScript, and the five runs agree. Same CI job, before and after: Home 89 → 99 (largest paint 2.92 → 0.95 s), Ask Dot 91 → 100 (2.74 → 0.79 s), a lesson 99 → 99.
- **The certificate is the exception, on purpose: 94 → 86.** Its first paint is as fast as the others (0.8 s), but the certificate itself appears only once the browser has read the child's progress (4.1 s in the simulation). The build knows no child's progress, and drawing "You finished 0 of 10" for a child who has earned it would be wrong. Children usually arrive from Home's button, where the app is already running and the wait is one frame.

Fonts no longer move the page when they load: metric-matched fallbacks (Arial, Liberation Sans or Arimo resized to the real fonts' measurements) took layout shift from 0.233 to 0 on Home and from 0.122 to 0.051 on a lesson.

## How I built this with Claude Code

The whole app was built in four days (2026-11-02 to 11-05) with Claude Code doing the implementation and me making the product and design calls. The raw notes, entry by entry, are in [docs/build-log.md](docs/build-log.md). What made it work:

**A rulebook, not prompts.** [CLAUDE.md](CLAUDE.md) holds the stack, the Angular conventions, the accessibility checklist, the kids' privacy rules and every command. Claude Code reads it at the start of each session and adds to it when something new is learned, so a lesson learned once (for example "never wrap an SVG `<text>` across lines") stays learned.

**Angular guidance from the Angular team.** The official [`angular-developer`](https://github.com/angular/skills) agent skill is installed in `.claude/skills/`, so Claude Code follows current Angular advice (Signals, Signal Forms, Angular Aria). It was reviewed file by file before it was committed. Where it disagrees with this project (Nx instead of `ng` commands, design tokens instead of Tailwind, no analytics, every page prerendered), CLAUDE.md and the ADRs win; the [Skills](CLAUDE.md#skills) section lists each case.

**Plan first, then build.** Every feature started in plan mode: Claude Code read the code and the mockups and wrote a plan; I approved it or changed it before any file was touched. Questions that were really mine to answer came as explicit choices, and I made them: a new "intro" concept for the first lesson, a certificate earned only at 10 of 10 while lessons stay unlocked, crimson and a window shape for "page magic", and a demo-mode chat before any real AI. Each one is an ADR in [docs/adr](docs/adr).

**The mockups are the source of truth.** Every visual was checked against [docs/mockups](docs/mockups) from screenshots at 320, 390, 820 and 1440 px and in the dark and high-contrast themes, taken by a throwaway Cypress spec and deleted before the commit.

**Small, reviewable steps.** One feature per branch, Conventional Commits split by area, 13 pull requests, each green in CI (lint, about 285 unit tests, the build, Storybook, and the Cypress suite with axe at three screen sizes) before merging.

**Tools caught what eyes missed.** A few examples from the log:

- Every component animation was silently dead: the motion mixin selected `:root`, which Angular's style encapsulation never matches. The reduced-motion e2e test found it.
- With browser storage blocked, just reading `window.localStorage` throws, and the app crashed on start. Found by an e2e test written for exactly that case.
- The whole UI library shipped in the initial bundle. Marking the libraries side-effect free cut it from 374 to 324 kB. Later, the chat's answers leaked into it the same way; checking the initial total after each feature caught it.
- Prettier wrapped SVG text across lines, and the line breaks turned into spaces (`" Tom "`). Unit tests now check exact text.
- The content validator rejects any lesson sentence over 12 words, so the text stays readable for young children.

**And judgment caught what tools missed.** Some things only showed up by looking: the first "yes or no" fork was nearly invisible in the dark theme, and the chat's question box shrank to a few letters at 320 px. Some things needed measuring before fixing: a "slow" certificate download was 0.3 s once timed alone, a chat that "didn't scroll" was a screenshot taken mid-scroll, and the first Lighthouse numbers published here measured a busy laptop rather than the app (now corrected, and measured in CI). And some mistakes were Claude Code's and were owned in the open, like a test-download image committed by accident in one pull request and removed in the next. The Lighthouse section above follows the same rule: the numbers are reported as measured, including the one that misses its target and the earlier table that was wrong.

## License

- **Code:** [MIT](LICENSE).
- **Content and artwork** (lesson text, Dot and other illustrations, mockups): [CC BY-NC 4.0](LICENSE-CONTENT.md).
- **Fonts:** SIL Open Font License 1.1 (Baloo 2, Nunito).
- **Dot artwork:** made with Lovable for this project, CC BY-NC 4.0 (source SVGs in [docs/dot-art](docs/dot-art)).

See [ADR 0006](docs/adr/0006-licensing.md) for what falls under which license.
