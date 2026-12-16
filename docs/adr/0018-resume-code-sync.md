# 0018. Resume-code sync: progress on a small server, in SQLite

- Status: Accepted (amended by [0020](0020-pass-sync-settings-hashed-codes.md): passes also carry settings and an avatar id, codes are stored as a keyed hash, every miss gets the same 404 and counts toward a lockout, clean-up runs daily; and by [0021](0021-pass-on-demand.md): a code is issued only when the child presses "Save my progress", and a guest is never sent)
- Date: 2026-12-04
- Amends: [0001](0001-anonymous-first-local-first-progress.md) (the sync milestone), [0003](0003-minimal-backend.md) ("no database"), [0008](0008-local-progress-and-settings.md) ("it restores nothing yet")

## Context

Every device makes its own resume code (`blue-fox-42`) and keeps progress in the browser ([ADR 0008](0008-local-progress-and-settings.md)). A child who learns at school and at home starts over on each device. ADR 0008 asked for a new decision covering three things: server storage keyed by the code, a way to enter a code, and rate limits. The hard rules still apply: no account, no personal data, nothing logged, keys only on the server.

## Decision

- **What is stored:** a resume code, the finished lesson ids, the last lesson id, and when the row last changed. No name, no address (not even hashed), no device details. Lesson ids are checked by shape (`parseSyncedProgress` in `@jic/shared`), and a request holds at most 50.
- **Where it is stored:** one SQLite file owned by `apps/api` (`PROGRESS_DB_PATH`, default `apps/api/data/progress.db`, git-ignored), through Node 24's built-in `node:sqlite`. No new dependency, nothing to install, and tests use an in-memory database. The store sits behind a `ProgressRepository` interface, so a hosted store (for example Supabase Postgres) is one more adapter that must pass the same tests.
- **Only the server issues codes.** A device's first save is `POST /api/progress` with its progress. The server picks a random code nobody has (an insert that skips taken codes, up to 20 tries), keeps the progress under it, and answers `201 { code }`. The device switches to that code and remembers that it came from the server (`codeOnServer` in `jic.progress`). Two devices can therefore never share a code by chance.
  - Until then, the code the device made for itself is only a label and is not shown where sync is on: Home says "Comes after your first lesson" instead (or "Not saved online yet" when lessons are done but the server could not be reached or asked to wait). A child can't write down a code that is about to change, or one the server might later give to someone else.
  - Why not let devices keep their own code and refuse a taken one (409)? The server could not tell "the same device saving again" from "another device with the same code" without a secret per device, and a device that restores a code would have no way to get that secret.
  - New codes have a strict limit of their own (3 per minute and 20 per day per client, 500 per day for everyone), so nobody can use the codes up. If no free code is found the server answers 503 and the device tries again after its next change.
- **API:** `GET /api/progress/:code` gives the saved progress (404 when there is none). `POST /api/progress/:code` adds to a code the server issued and answers `204` with nothing in the body. It never creates a code: an unknown one gets 404, and that answer costs a lookup. A client with no lookups left gets 429 for every save, issued code or not, so saving is no faster way to find codes than looking them up. A device whose code was forgotten (see clean-up) claims a new one. Empty progress is refused, and requests over 4 KB are refused.
- **Saving only adds.** The server keeps the union of finished lessons. A device that sends less, or someone who guessed a code, cannot erase anyone's progress.
- **Guessing:** there are about 92,000 codes, and what a code reveals is only which lessons are done. Looking codes up has a strict per-client limit (5 per minute, 30 per day by default) and a daily cap for everyone. Saving has its own, looser limit. Clients are told apart by a salted hash of the address that is never kept (the existing `RateLimiter`).
- **Logging:** a resume code is a key, so it never reaches a log line. The request log prints `/api/progress/:code`, and a test checks it.
- **Clean-up:** codes untouched for a year are deleted when the server starts.
- **In the browser:**
  - The course store saves after changes settle (1 s debounce, three retries with growing waits), one request at a time, so a second claim never starts while the first is on its way. It sends nothing until the child has opened or finished a lesson.
  - "Use my code" on Home opens a modal form. A typed code is forgiven for spaces and capitals. On success this device switches to that code and keeps its own finished lessons too, so nothing is lost on either side and no confirmation step is needed.
  - All sync code (autosave, restore, the HTTP client) is in `@jic/data-access/sync`. The `live` build adds it by swapping `apps/web/src/environments/sync-providers.ts`, so other builds do not contain it. The store only knows the `PROGRESS_SYNC` token (null means no sync); tests replace it or `SYNC_FETCH`.
  - A save the server refuses with "too many" is not retried; the next change tries again.
- **Where it runs:** only where `apps/api` runs, which is the `live` build configuration (`npm run api` + `npm run start:live`). The public GitHub Pages site is static, so it has no button and no requests, and progress stays on the device as before. Hosting the API publicly is [ADR 0019](0019-host-the-api-on-fly.md) (Fly.io, one machine with a volume); a shared store for limits is still for later (ADR 0012).

## Consequences

- Version 1 now has a database, but only one small file with no personal data. ADR 0003's "no database" is amended to "one SQLite file, owned by `apps/api`".
- One file means one server process may write it. A host that wipes its disk on deploy would lose the progress. Both are reasons to move to a hosted store with its own ADR if the API is ever public.
- `node:sqlite` is still marked experimental in Node 24. The server hides its warning, and the repository tests pin the behaviour we rely on.
- A child's code changes once, at the first save, from a label nobody saw to the server's code. Codes restored from the server are never replaced, even by a claim that was already on its way.
- A claim whose answer is lost, or that finishes after a restore, leaves a code nobody uses (lesson ids only) until the one-year clean-up.
- Limits are per address, so a classroom behind one router shares them: a whole class starting at once may wait for codes (3 per minute, 20 per day), and many restores there make saves wait too. Hosting will need to revisit these numbers, together with a shared store for limits (ADR 0012).
- The code space is small (about 92,000). As it fills, a random lookup is more likely to hit someone's lesson ids, and new codes take more tries. If that ever matters, widen the number part: old codes keep working, because codes are checked only by shape, and the limits stay as they are.
- Sync is one-way plus an explicit restore. A device does not pull changes made elsewhere unless the child uses "Use my code" again. Pulling on every start would spend the strict lookup limit.
