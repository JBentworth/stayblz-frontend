# New member notifications

Before merge, main was `60e2e619`. After a squash-merge, git revert `<squash-sha>` hides the New on Stayblz card, the new-member Connect and Follow actions, `/community/new-members`, and the New members setting. The feature stays off unless `/api/features` sends `newMemberNotifications`. Needs stayblz-backend PR #518. No frontend schema.

Rollback SHA: `60e2e619`.
