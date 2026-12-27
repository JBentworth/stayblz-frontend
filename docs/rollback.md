# Shared horse page early reads

Before merge, main was `502e2125f5f4a6480ddf63afaf0abf7ff9ba3b87`. After a squash-merge, git revert -m 1 <squash-sha> restores `/h/:id` starting its share, race history, and claim value reads only after `PublicHorse` mounts. Frontend only; no schema, flag, or data change.

Rollback SHA: 502e2125f5f4a6480ddf63afaf0abf7ff9ba3b87.

