# 0019. Host the API on Fly.io, one machine with a volume

- Status: Accepted (amended by [0020](0020-pass-sync-settings-hashed-codes.md): API deploys run from GitHub Actions after CI; `PASS_CODE_SECRET` is required)
- Date: 2026-12-05
- Amends: [0012](0012-ask-dot-live-mode.md) ("hosting live mode publicly is a separate decision"), [0016](0016-host-on-github-pages.md) ("Ask Dot is in demo mode on the public site"), [0018](0018-resume-code-sync.md) ("hosting the API publicly is a separate decision")

## Context

The public site on GitHub Pages is static (ADR 0016), so it has demo answers only and no resume-code sync. Both need `apps/api` running somewhere public. The API keeps progress in one SQLite file (ADR 0018) and its rate limits in memory (ADR 0012). So it needs **one** always-on process with a disk that survives restarts and deploys. Many free hosts sleep and wipe the disk, which would lose progress. The project's hard rules still apply: no personal data, nothing logged, keys only on the server.

## Decision

- **Fly.io**, one small machine (`shared-cpu-1x`, 256 MB) built from the repo's `Dockerfile`, with a 1 GB volume mounted at `/data` for `progress.db`. `fly.toml` holds the settings that are not secret. `GROQ_API_KEY` is a Fly secret (`fly secrets set`), never in the repo.
- **Exactly one machine, always on** (`fly deploy --ha=false`, `min_machines_running = 1`, no auto-stop): two copies would each have their own SQLite file and their own limits. And the limits live in memory: a machine that stopped when idle would start the daily spending cap and the lookup limit against guessing from zero each time it woke, so both would only hold "per awake period".
- **The image runs the TypeScript as `npm run api` does**: Node 24 (pinned) with `tools/content/ts-resolve.mjs`, the API and `libs/shared` sources only, and `npm ci --omit=dev --ignore-scripts` (the root `dependencies` exactly as locked; the Angular runtime packages come along unused, a smaller manifest for the image is a possible later trim). No build step, nothing new to install. `.dockerignore` lets in only those files, so `.env` files never reach the image.
- **Real addresses for rate limits.** Behind Fly's proxy every connection comes from the proxy, so all children would share one set of limits. The API reads the caller's address from the header named by `CLIENT_IP_HEADER` (`Fly-Client-IP`, which Fly's proxy sets on every request). Locally the setting is empty and the connection's address is used, because anyone can send any header. IPv6 addresses count by their /64 prefix: one user can usually pick any address in their /64, which would otherwise give fresh limits for each.
- **The public site switches by a repository variable.** A new build configuration, `github-pages-live`, is the Pages build plus live Ask Dot, sync, and `api-origin.pages.ts` (the API's full address; the live dev build keeps the same-origin `/api`). `pages.yml` builds it only when `LIVE_API` is `true`, and warns if the API's health check does not answer. Until then the public site stays exactly as it is.
- **Shutdown:** on SIGINT or SIGTERM the server finishes open requests and closes the SQLite file (after 4 seconds at most; Fly kills at 5).

## Alternatives

- **Railway** with a volume: similar, simpler, less control over the machine count.
- **Render**: a disk needs a paid plan, and free instances sleep and have no disk.
- **A small VPS** with Caddy: cheapest, but updates and HTTPS renewals are ours to look after.
- **Supabase Postgres** for progress: no disk needed, but a new `ProgressRepository` adapter, and the limits would need a shared store too. Still possible later behind the same interface.

## Consequences

- The public site gets live answers and sync only after the owner creates the Fly app, the volume and the secret, and sets `LIVE_API` (steps in [docs/hosting.md](../hosting.md)). An always-on machine of this size and the volume cost a few dollars a month (check current prices).
- **Privacy:** Fly, as the host, sees visitors' IP addresses, as GitHub does for the site. The API stores no address (only a salted hash in memory, for limits) and logs no code, question or answer. The README says so.
- A classroom behind one router still shares one address, and so one set of limits (ADR 0018). The limits are environment settings (`SYNC_CLAIMS_PER_DAY` and friends) and can be raised in `fly.toml` without a code change. Watch for "resting" answers once schools use it.
- Limits still reset on a deploy or a restart, which is rare and acceptable for a small site. A shared store for limits is the next step if it ever runs on more than one machine.
- There is no back-up of our own. Fly takes volume snapshots and keeps them for a few days (check the current terms). Losing the file loses synced progress, but every device still has its own copy.
- If the app name `js-in-colors-api` is taken, it changes in two places: `fly.toml` and `api-origin.pages.ts`.
