# Stall rentals

PR #208 rollback. `docs/rollback.md` stays identical to `main`.

Before merge, `main` was `60e2e619f20305c75e4f26d373ecc2a58531ad8b`. After a squash-merge, `git revert -m 1 <squash-sha>` removes `/stall-rentals` and the Stall rentals links. The page stays hidden unless `GET /api/features` sends `stallRentals: true` or `on`. A missing key stays off. If the stall rental routes are missing, the page shows an error and a Try again button. If the migration is not applied, the page says stall rentals aren't ready yet. Companion backend is stayblz-backend PR #195.

Rollback SHA: `60e2e619f20305c75e4f26d373ecc2a58531ad8b`.
