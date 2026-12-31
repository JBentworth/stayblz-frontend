# Pregnancy double-save and delete

Branch `cursor/pregnancy-delete-double-save-ea90`.

Save pregnancy disables and shows Saving… while the request is in flight, sends one `Idempotency-Key` per submit, and a 409 `duplicate_pregnancy` shows “This pregnancy is already saved” and points at the existing card. Cards dedupe by id.

Delete turns on when `/api/features` sends `pregnancyDelete` as boolean `true`, matching the backend, and also when the value is exactly `"on"`. Other values stay off. There is no Vite build flag.

Owners, co-owners, and barn admins get a small overflow Delete on the pregnancy card and in View Details, then a confirm sheet and an 8-second Undo toast that calls restore. Members do not see the option.

The client uses the existing reproduction paths: `DELETE /api/workspace/reproduction/pregnancies/:id` and `POST /api/workspace/reproduction/pregnancies/:id/restore`, not `/api/horses/:horseId/pregnancies/:id`.

Checks: `npx tsc -b`, `tests/pregnancy-records.check.ts`, Playwright pregnancy cases including boolean `true`, string `"on"`, and flag off.

Do not merge until asked.
