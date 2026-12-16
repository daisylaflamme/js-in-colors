# 0021. The pass as a pretend account: guest first, save on demand, log in, log out

- Status: Accepted
- Date: 2026-12-15
- Amends: [0018](0018-resume-code-sync.md) (when a code is issued), [0020](0020-pass-sync-settings-hashed-codes.md) (when settings are sent), [0008](0008-local-progress-and-settings.md) (no code on the first visit)

## Context

Every device used to get a code on its first visit. In the demo build the code showed at once, and a first-time visitor was greeted with "Welcome back, swift-dog-11!". In the live build the code came by itself after the first lesson. Either way the child never chose to have a pass, so it did not feel like theirs.

The owner wants the pass to feel like a real account (sign up, log in, log out) while it stays anonymous: no name, no email, no password. The code is not secret (about 92,000 codes, rate-limited, hashed on the server, ADR 0020), so the flow should stay simple.

## Decision

- **A new session is a guest.** There is no code until the child presses **Save my progress** (My Pass tab, or Home once a lesson is finished). Progress and settings still save on the device as before. The chip says "My pass", which is also the prerendered state, so nothing changes structure on hydration.
- **Save my progress makes the pass** (`PassAccount.create()` in `@jic/data-access/sync`):
  - With sync, it claims a code from the server (`ProgressAutosave.createPass()`, reached through the `PASS_CLAIM` token that only `provideProgressSync()` provides, so the demo build does not ship autosave).
  - Without sync (the public demo), it makes one on the device (`CourseStore.createLocalPass()`).

  The tab then shows the new pass and explains it in short lines: the code is the username and password in one; it holds the finished lessons and settings; it has nothing about the child, and this device remembers it; on another device, use "I have a pass". The child can keep it with the picture download or a screenshot. There is no Copy button.

- **Autosave sends only a pass the server issued.** A guest is never sent, and there is no automatic claim. If the server has forgotten a code (a year unused), the device becomes a guest again and keeps its progress. It does not claim a new code silently.
- **Log in** ("I have a pass" on Home and in the guest tab; "Not you? Use a different pass" when logged in) is the same form as before, now titled "Log in with your pass". Without sync, only the pass logged out of on this device can come back (`parkedPass`); switching to it while logged in parks the current pass in its place, and the current code is accepted as is. Any other code gets "On this site, a pass only works on the device that made it."
- **Log out** asks first ("Log out of swift-dog-11?"), then makes the device a guest with no progress. Settings stay, because they are this device's comfort.
  - With sync, the progress stays on the server.
  - Without sync, it is parked on the device (`parkedPass` in `jic.progress`), so logging in again with the code brings it back.
- The server API does not change.

## Consequences

- No code is ever shown that the child did not ask for. A child who never saves keeps their progress on the device only, as before.
- Old saved data still loads (`PROGRESS_VERSION` stays 1):
  - A demo device that already had a code stays logged in.
  - A live device with a code the server never issued becomes a guest.
- One parked pass per device in the demo build. Logging out of a second pass replaces the first one parked.
- A save still waiting (offline) when the child logs out is lost. Logging out is rare, and the progress was on the server up to the last save.
