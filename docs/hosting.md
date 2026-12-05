# Hosting the API

The public site is static on GitHub Pages ([ADR 0016](adr/0016-host-on-github-pages.md)). With the API (`apps/api`) hosted on Fly.io ([ADR 0019](adr/0019-host-the-api-on-fly.md)), the site also gets live Ask Dot answers and resume-code sync. Until then it keeps demo answers and progress on the device, and nothing here changes it.

The repo already holds everything that is not tied to an account:

| File                                            | What it is                                                                       |
| ----------------------------------------------- | -------------------------------------------------------------------------------- |
| `Dockerfile`, `.dockerignore`                   | The API as one container: Node 24 running the TypeScript, runtime packages only  |
| `fly.toml`                                      | App name, region, settings that are not secret, the `/data` volume, health check |
| `apps/web/src/environments/api-origin.pages.ts` | The API's address, used by the `github-pages-live` build                         |
| `.github/workflows/pages.yml`                   | Builds `github-pages-live` when the repository variable `LIVE_API` is `true`     |

## What you need

- A Fly.io account with billing set up. One small always-on machine and a 1 GB volume cost a few dollars a month (check current prices). It stays on on purpose: the rate limits live in memory, and a machine that stopped when idle would reset them each time it woke (ADR 0019).
- `flyctl`: see Fly's install guide. On Windows: `iwr https://fly.io/install.ps1 -useb | iex` in PowerShell.
- A Groq key only if you want live AI answers. Without one, the hosted API gives the demo answers, and sync still works.

## First deploy

Run these in the repo folder. Answers and keys stay in your terminal: never paste a key into a chat or a commit.

1. **Log in:** `fly auth login`
2. **Create the app without deploying:** `fly launch --no-deploy --copy-config`. Keep the name and region from `fly.toml` if you can. If the name `js-in-colors-api` is taken, choose another and change it in both `fly.toml` and `api-origin.pages.ts`. Say no to any database or Redis it offers.
3. **Create the volume** in the same region as `primary_region`: `fly volumes create data --size 1 --region ams`
4. **Add the key (optional):** `fly secrets set GROQ_API_KEY=…`. It is stored encrypted by Fly and never appears in the repo. `fly.toml` already sets `CHAT_PROVIDER=groq`, and without the key the server uses the demo answers.
5. **Deploy one machine:** `fly deploy --ha=false`. One machine only, always on: SQLite and the rate limits must not be split or reset.
6. **Check it:**
   - `curl https://js-in-colors-api.fly.dev/api/health` should answer `{"ok":true,"provider":"groq"}` (or `"demo"`).
   - `fly logs` shows one line per request: method, path, status, time, provider. It never shows a code, a question or an answer.
   - `fly scale show` should list exactly one machine.
7. **Switch the public site:** on GitHub, go to Settings → Secrets and variables → Actions → Variables, and add `LIVE_API` with the value `true`. Then run the "Deploy to GitHub Pages" workflow by hand, or merge anything to `main`. The workflow checks the API's health before it publishes.
8. **Try it** at https://daisylaflamme.github.io/js-in-colors/: finish a lesson, and Home shows a code from the server. Open the site in another browser and use "Use my code". Ask Dot answers live.

To go back to the static site, delete the `LIVE_API` variable (or set it to anything else) and run the Pages workflow again. Progress already on devices stays there.

## Later deploys

- **API changes:** `fly deploy --ha=false` from an up-to-date `main`. Progress on the volume is kept.
- **Site changes:** nothing new. Merges to `main` deploy as before.
- **Settings:** limits are environment variables (see `apps/api/.env.example`). Add them under `[env]` in `fly.toml` and deploy, for example `SYNC_CLAIMS_PER_DAY = '60'` if classrooms share one address and wait for codes.

## Settings on Fly

| Setting               | Where             | Value                                                          |
| --------------------- | ----------------- | -------------------------------------------------------------- |
| `PROGRESS_DB_PATH`    | `fly.toml`        | `/data/progress.db` (on the volume)                            |
| `CHAT_ALLOWED_ORIGIN` | `fly.toml`        | `https://daisylaflamme.github.io` (origin only, no path)       |
| `CLIENT_IP_HEADER`    | `fly.toml`        | `Fly-Client-IP`. Only behind Fly's proxy: never set it locally |
| `CHAT_PROVIDER`       | `fly.toml`        | `groq` (demo answers until the key is set)                     |
| `GROQ_API_KEY`        | `fly secrets set` | Your key. Never in a file                                      |

## Privacy check before going public

- The API stores lesson ids under each code, nothing else, and logs no code, question or answer (ADR 0012, 0018). Tests check both.
- Fly, as the host, sees visitors' IP addresses, as GitHub does for the site. The API keeps only a salted hash in memory, for rate limits.
- The README's privacy section names both hosts.

## If something goes wrong

- **Answers say Dot is resting:** a limit was reached. `fly logs` shows 429s. Wait, or raise the limit in `fly.toml`.
- **The site still has demo answers:** check that `LIVE_API` is exactly `true` and the Pages workflow ran after you set it. In the browser's network tab, chat requests should go to the `fly.dev` address.
- **CORS errors in the browser console:** `CHAT_ALLOWED_ORIGIN` must be exactly `https://daisylaflamme.github.io`.
- **Progress gone after a deploy:** the volume is not mounted. `fly volumes list` should show `data` attached to the machine.
