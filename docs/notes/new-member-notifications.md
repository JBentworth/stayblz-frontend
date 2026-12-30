# New member notifications

Branch `cursor/new-member-notifications-b07d`. PR #563. Do not merge until asked.

## Current state

- Hidden unless `/api/features` sends `newMemberNotifications`. There is no Vite build flag.
- Matches stayblz-backend PR #518: list `GET /api/community/new-members` with nested connect and follow state; alerts kind `new_member_join`; settings category `new_member_joins` (`all` / `bell` / `off`).
- Bell and toast show `<Name> just joined Stayblz` with Connect and Follow. Those buttons become Requested and Following in place.
- A batched `N new members joined` alert opens the New on Stayblz list.
- Dashboard and Community show a New on Stayblz card. A name opens `/community/people/:id`.
- `/community/new-members` is the full list. `/community/new` still opens it.
- Member profile shows Connect and Follow when the flag is on.
- Notification settings has New members In-app and Push switches.
- Admin `member` alerts stay as they were.
- The list endpoint does not send role or barn. The page fills a public headline from the community person when it can.

## Latest sync

- 2026-12-30: Merged `origin/main` `60e2e619`. Shared `PROJECT_NOTES.md` and `docs/rollback.md` stay exactly as `main` has them. This PR's notes live in this file. Main's barn texting server-flag gate stays. New member notifications stay gated only on `/api/features` `newMemberNotifications`. Checks: `npx tsc -b`, unit checks 740/740, Playwright `tests/new-member-notifications.spec.ts` 8/8 and `tests/sms-self-serve.spec.ts` 11/11.
- Rollback SHA: `60e2e619`.

## Earlier work

- 2026-12-30: Merged `origin/main` `921c0d5e`. Kept owner shares v2 and the gated new-member notifications.
- 2026-12-30: Merged `origin/main` `f0dad990`. Kept the reproduction share sheet layout.
- 2026-12-30: Merged `origin/main` `179781df`. Kept the Messages list layout.
- 2026-12-30: Merged `origin/main` `39ca8370`. Kept confirmed sale catalogs and generated catalog pages.
- 2026-12-30: Matched stayblz-backend PR #518. Alerts use kind `new_member_join`. Settings save category `new_member_joins`.
- 2026-12-30: First implementation from `origin/main` `23323e61`.
