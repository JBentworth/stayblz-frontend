# Stall rentals

PR #208 notes. `PROJECT_NOTES.md` stays identical to `main`.

## Agreed decisions
- 2026-12-21: Stall rentals live at `/stall-rentals` and stay hidden unless `GET /api/features` sends `stallRentals` true or `"on"`. The screens call backend PR #195: `GET`/`POST /api/stall-rentals`, `GET`/`PATCH /api/stall-rentals/:id`, and `POST /api/stall-rentals/:id/payments`. Each rental has its own stall count and monthly price per stall. Either side can record a payment already made. Stayblz does not collect a card. The page does not mention a local contract or preview ledger.
- Client-only env overrides, including `FEATURE_STALL_RENTALS` and `VITE_FLAG_*`, do not turn the page on. A missing key or a failed features request leaves it off.
- The sidebar link sits under **MY BARN**. The renter card is titled `Landlord: Jason Berry`.

## Verified implementation
- 2026-12-21: `/stall-rentals` reads backend PR #195. The sticky header is opaque, and scrolled cards and text stay fully below it or fully hidden. Checks: `npx tsc --noEmit`, `npx tsc -b`, `npx vite build`, `npx tsx --test tests/stall-rentals.check.ts` (4), Playwright `tests/stall-rentals.spec.ts`. Not checked: a signed-in live session against the unmerged backend routes.
- 2026-12-30: Merged `origin/main` `f0dad990` into stall rentals. Conflicts included `src/components/Layout.tsx`, `src/components/layout-glass.css`, and `src/pages/account/AccountNav.tsx`. Main's barn navigation, account deletion link, and footer layout stay, and Stall rentals stays in MY BARN. `/stall-rentals` turns on only when `GET /api/features` sends `stallRentals` true or `on`. A missing key, `FEATURE_STALL_RENTALS`, or a failed features request leaves it off. Scrolled landlord and renter cards stay fully below the opaque header at 390, 768, 1280, and 1440. Checks: `npx tsc -b`, `npx vite build`, `npx tsx --test tests/stall-rentals.check.ts` (4), Playwright `tests/stall-rentals.spec.ts` (8). Do not merge until asked. Rollback SHA: `f0dad99034dc3c306d6d72b061f87f136a5eb173`.
- 2026-12-30: Stall rental cards, including the summary, rental, empty, and Ledger cards, span the same content width as the footer at 390, 768, 1280, and 1440. The page no longer keeps a 980px cap or a 72px right inset. Playwright `tests/stall-rentals.spec.ts` (9) passed. Do not merge until asked.
- 2026-12-30: Merged `origin/main` `60e2e619` into stall rentals. Barn texting stays gated only on `smsSelfServeNumbers` from `/api/features`, and owner shares v2 stays behind `ownerSharesV2`. `/stall-rentals` stays behind `stallRentals`. Do not merge until asked. Rollback SHA: `60e2e619f20305c75e4f26d373ecc2a58531ad8b`.
- 2026-12-30: `PROJECT_NOTES.md` and `docs/rollback.md` match `origin/main`. This PR's notes live here, and rollback lives in `docs/rollback/stall-rentals.md`. Do not merge until asked.

## Next agreed step
Keep `/stall-rentals` gated on the server `stallRentals` flag. Do not merge until asked.
