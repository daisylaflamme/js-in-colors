# 0018. Resume-code sync: progress on a small server, in SQLite

- Status: Accepted
- Date: 2026-12-04
- Amends: [0001](0001-anonymous-first-local-first-progress.md) (the sync milestone), [0003](0003-minimal-backend.md) ("no database"), [0008](0008-local-progress-and-settings.md) ("it restores nothing yet")

## Context

Every device makes its own resume code (`blue-fox-42`) and keeps progress in the browser ([ADR 0008](0008-local-progress-and-settings.md)). A child who learns at school and at home starts over on each device. ADR 0008 asked for a new decision covering three things: server storage keyed by the code, a way to enter a code, and rate limits. The hard rules still apply: no account, no personal data, nothing logged, keys only on the server.

## Decision

- **What is stored:** a resume code, the finished lesson ids, the last lesson id, and when the row last changed. No name, no address (not even hashed), no device details. Lesson ids are checked by shape (`parseSyncedProgress` in `@jic/shared`), and a request holds at most 50.
- **Where it is stored:** one SQLite file owned by `apps/api` (`PROGRESS_DB_PATH`, default `apps/api/data/progress.db`, git-ignored), through Node 24's built-in `node:sqlite`. No new dependency, nothing to install, and tests use an in-memory database. The store sits behind a `ProgressRepository` interface, so a hosted store (for example Supabase Postgres) is one more adapter that must pass the same tests.
- **API:** `GET /api/progress/:code` gives the saved progress (404 when there is none). `POST /api/progress/:code` adds to it and answers `204` with nothing in the body. It is write-only, so looking up a code always goes through GET and its strict limit. Empty progress is refused, so a guessed code never gets a row, and requests over 4 KB are refused.
- **Saving only adds.** The server keeps the union of finished lessons. A device that sends less, or someone who guessed a code, cannot erase anyone's progress.
- **Guessing:** there are about 92,000 codes, and what a code reveals is only which lessons are done. Looking codes up has a strict per-client limit (5 per minute, 30 per day by default) and a daily cap for everyone. Saving has its own, looser limit. Clients are told apart by a salted hash of the address that is never kept (the existing `RateLimiter`).
- **Logging:** a resume code is a key, so it never reaches a log line. The request log prints `/api/progress/:code`, and a test checks it.
- **Clean-up:** codes untouched for a year are deleted when the server starts.
- **In the browser:**
  - The course store saves after changes settle (1 s debounce, three retries with growing waits). It sends nothing until the child has opened or finished a lesson.
  - "Use my code" on Home opens a modal form. A typed code is forgiven for spaces and capitals. On success this device switches to that code and keeps its own finished lessons too, so nothing is lost on either side and no confirmation step is needed.
  - All sync code (autosave, restore, the HTTP client) is in `@jic/data-access/sync`. The `live` build adds it by swapping `apps/web/src/environments/sync-providers.ts`, so other builds do not contain it. The store only knows the `PROGRESS_SYNC` token (null means no sync); tests replace it or `SYNC_FETCH`.
  - A save the server refuses with "too many" is not retried; the next change tries again.
- **Where it runs:** only where `apps/api` runs, which is the `live` build configuration (`npm run api` + `npm run start:live`). The public GitHub Pages site is static, so it has no button and no requests, and progress stays on the device as before. Hosting the API publicly (and a shared store for limits, ADR 0012) is a separate decision.

## Consequences

- Version 1 now has a database, but only one small file with no personal data. ADR 0003's "no database" is amended to "one SQLite file, owned by `apps/api`".
- One file means one server process may write it. A host that wipes its disk on deploy would lose the progress. Both are reasons to move to a hosted store with its own ADR if the API is ever public.
- `node:sqlite` is still marked experimental in Node 24. The server hides its warning, and the repository tests pin the behaviour we rely on.
- **Two devices can make the same code.** Codes are made on the device from about 92,000 choices, and saving only adds, so two children who got the same code would share progress for good (lesson ids only, nothing personal). With the server only on developer machines this is negligible; around 360 synced devices it becomes likely. Before the API is hosted, a code must be claimed on its first save (the server answers 409 if it is taken and the device makes a new one), or the server must hand codes out.
- Sync is one-way plus an explicit restore. A device does not pull changes made elsewhere unless the child uses "Use my code" again. Pulling on every start would spend the strict lookup limit.
