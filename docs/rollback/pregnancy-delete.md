# Pregnancy double-save and delete

Before this change, Save pregnancy had no in-flight lock or Idempotency-Key, and pregnancy cards had no Delete.

After a squash-merge, git revert `<squash-sha>` restores Save pregnancy without the in-flight lock or Idempotency-Key, and removes pregnancy Delete, the confirm sheet, and Undo.

Delete stays hidden unless `/api/features` sends `pregnancyDelete` true or exactly `"on"`. The client calls `DELETE /api/workspace/reproduction/pregnancies/:id` and `POST .../pregnancies/:id/restore`.

Rollback base before this branch: `0a0417135e4efa8768c80ca3440469df97d3e29b`.
