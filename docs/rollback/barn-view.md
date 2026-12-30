# Barn View hub

Before merge, `main` was `60e2e619f20305c75e4f26d373ecc2a58531ad8b`. After a squash-merge, `git revert -m 1 <squash-sha>` removes `/barn-view`, `/workspace/barn-view`, the spare-phone camera page, and the Barn View badges on horse pages. Barn View stays hidden unless `/api/features` sends `barnView` true or `on`. There is no Vite switch. If the Barn View routes are missing or the migration is not applied, the hub says Barn View is not switched on yet. Companion backend is stayblz-backend PR #473. Foaling Watch on Reproduction from PR #460 is a separate camera flow and is not removed by this revert.

Rollback SHA: `60e2e619f20305c75e4f26d373ecc2a58531ad8b`.
