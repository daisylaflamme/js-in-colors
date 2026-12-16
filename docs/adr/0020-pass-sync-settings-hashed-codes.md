# 0020. Pass sync: settings, an avatar id, and hashed codes

- Status: Accepted (amended by [0021](0021-pass-on-demand.md): a code comes only from "Save my progress", and settings are sent only for a pass the server issued)
- Date: 2026-12-08
- Amends: [0018](0018-resume-code-sync.md) (what is stored, how codes are kept, clean-up, guessing), [0008](0008-local-progress-and-settings.md) (settings stay on the device), [0019](0019-host-the-api-on-fly.md) (deploys by hand)

## Context

The resume code is now the child's **Explorer Pass** (`docs/mockups/pass-and-settings.md`, mockups 33-40). Its Settings tab says "Saved to your pass": Calm motion, Text size, Colors and Read to me should follow the child to another device, like their finished lessons do (ADR 0018). The pass also shows a preset avatar.

With the API now public (ADR 0019), the stored codes matter more. A copy of the database (a leaked backup, a mistake on the host) would list every code in plain text, and each code opens a child's progress. Rate limits only slow down someone guessing over the API; they do nothing against a stolen file.

The hard rules still apply: no account, no personal data, nothing logged, secrets only on the host.

## Decision

- **What a pass stores** (table `passes`):
  - an HMAC-SHA256 of the code (never the code)
  - the finished lesson ids and the last lesson id, as before
  - the comfort settings (`calmMotion`, `textSize`, `theme`, `readAloud`) with `updatedAt`, when the child last changed one
  - an avatar id from the fixed list in `@jic/shared` (`AVATAR_IDS`)
  - when the row last changed

  No name, nickname, photo, address or device details. `parseSyncedProgress` checks every field by shape, refuses a pass with broken settings or an unknown avatar, and drops any other field.

- **Hashed codes.** The server keys rows by `HMAC-SHA256(code, PASS_CODE_SECRET)`. The secret lives only in the host's secrets (`fly secrets set`), never in a file, a log or the repo. In production the server refuses to start without it, or with one shorter than 32 characters. A developer machine falls back to a fixed development key, with a warning.
  - Why a keyed hash and not a plain hash: there are only about 92,000 codes, so a plain SHA-256 of each could be reversed by hashing them all. Without the secret, the file reveals nothing.
  - Why not bcrypt or scrypt: the lookup must be one indexed read, and the secret (not slowness) is what protects the codes.
  - On start, rows from the old `progress` table move to `passes` under their hash, in one transaction, and the old table is dropped. Each row keeps its last-changed time.
  - Changing the secret makes every pass unreachable. Set it once.
- **Merging** (`mergeSyncedProgress`):
  - finished lessons: the union of both sides, as before
  - last lesson and avatar: the newer copy's when it has one
  - settings: the copy changed last wins, by `updatedAt`
- **Restoring a pass**: its finished lessons combine with this device's, and its settings, if it has any, **replace** this device's (the owner's choice, 2026-12-08). The child sees the pass the way they set it up.
- **What the browser sends**:
  - settings only once the child has changed one (`updatedAt` is 0 until then), so a pass never gets defaults nobody chose
  - a settings change alone never claims a code (a code still needs an opened or finished lesson)
  - no avatar yet: there is one preset (`fox`), so nothing would change. The server already keeps an avatar id for when the child can pick one.
- **Settings in the browser**: `SettingsState` gains `updatedAt`, set by every change the child makes (the action carries the time). Restoring dispatches `Pass Settings Applied`, which saves the settings and applies them like any change. The Settings tab footer follows autosave through the `SYNC_STATE` token: "Saved to your pass", "Saving to your pass…", or "Saved on this device. Your pass gets it when you are back online." Without sync, or before the server has issued a code, it says "Saved on this device".
- **Offline**: a save that still fails after its retries is tried again when the browser fires `online`, as well as on the next change. Nothing new is stored for this: the progress is already on the device.
- **Guessing**: every code that does not lead to a pass gets the same answer, `404 { "error": "not-found" }`. That covers a code that was never issued, one that was forgotten, and one not even shaped like a code (that used to be a 400). Each costs a lookup and counts as a **miss**. After 10 misses within an hour (`SYNC_MISSES_PER_HOUR`), a client waits an hour (429) before trying any code, real or not. This comes on top of the lookup limits from ADR 0018. Misses are counted under the same salted, in-memory address hash as the rate limits.
- **Clean-up**: passes untouched for a year are deleted at start and then once a day. The machine runs for weeks between deploys, so start-up alone was not enough.
- **Deploys**: `.github/workflows/fly-deploy.yml` deploys the API after CI passes on `main`, when the merge changed the API (`apps/api`, `libs/shared`, `Dockerfile`, `.dockerignore`, `fly.toml` or the lock file), with `flyctl deploy --remote-only --ha=false`. It also runs by hand. It uses a deploy token limited to this app (`FLY_API_TOKEN`), and checks `/api/health` afterwards.
- **Hosting stays always-on** (ADR 0019, confirmed by the owner 2026-12-08). The miss lockout and rate limits live in memory, so a machine that stops when idle would reset them. The cost is that of one small machine and a 1 GB volume. Check Fly's current prices; nothing here changes them.
- **Kept from ADR 0018**: the endpoint paths (`/api/progress…`), two-word codes (`swift-dog-11`), and server-issued codes.

## Consequences

- A stolen database file reveals only lesson ids, settings and avatar ids under keys nobody can turn back into codes.
- `PASS_CODE_SECRET` must be set on Fly **before** the first deploy of this change, or the new server will not start. The steps are in `docs/hosting.md`. Losing the secret loses every pass. Fly keeps it encrypted, and the owner may keep a copy in a password manager.
- Settings conflicts are settled by each device's clock. A device whose clock is far off can win or lose a tie it should not. That costs a theme or text size, never a lesson.
- A child who mistypes 10 codes in an hour waits an hour. The restore step's message is the same for every miss, so it gives no hint about which codes exist.
- Every pass carries at most about 120 more bytes. The 4 KB request limit is unchanged.
- Deploys need no laptop. A broken API deploy fails the workflow without touching the site, which keeps working in demo mode with progress on the device.
