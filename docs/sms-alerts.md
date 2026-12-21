# Member text alerts

Stayblz can text a signed-in member and include a link back into the app. The website shows this only when `GET /api/features` sends `sms: true` (the API sets that only when `FEATURE_SMS` is exactly `on`). Live production currently sends `sms: false`.

These routes are the contract this frontend uses. They were not on backend `main` when this page was built (`2f99bf8e`). A missing route (`404` / `route_not_found` / `501`) leaves the form on screen and says text alerts are not connected yet. The page never sends a text.

Barn texting (invoices and clients) stays on `/api/workspace/billing/.../sms`. This contract is the member's own mobile number and alert choices.

## `GET /api/notifications/sms`

Signed in.

```json
{
  "phone": "+18595550199",
  "phoneDisplay": "(859) 555-0199",
  "optedIn": true,
  "optedInAt": "2026-12-21T00:00:00.000Z",
  "enabled": true,
  "types": [
    {
      "key": "racing",
      "label": "Racing you follow",
      "description": "Entries, scratches, results, and workouts.",
      "enabled": true
    },
    {
      "key": "tune_in",
      "label": "Tune-in alerts",
      "description": "When a horse you follow is about to race or is live.",
      "enabled": true
    }
  ]
}
```

- `phone` is E.164, or `null` when none is saved.
- `phoneDisplay` is optional. The page formats a US `+1` number itself when this is missing.
- `optedIn` is the member's agreement to receive texts.
- `enabled` is the master text-alert switch. It stays off until a number is saved and `optedIn` is true.
- `types` is the per-alert-type list. The page also accepts `types` as `{ "racing": true }` and reads `categories` the same way. If the list is missing, the page uses racing, tune-in, billing, stables, and My horses.

The page also accepts these aliases: `mobile` / `phoneE164` for the number, `smsOptIn` / `consent` for `optedIn`, `smsEnabled` for `enabled`. A nested `{ "sms": { ... } }` body is read the same way.

## `PUT /api/notifications/sms`

Signed in. Partial updates are allowed.

```json
{
  "phone": "8595550199",
  "optedIn": true,
  "enabled": true,
  "types": { "racing": true, "tune_in": true, "billing": false }
}
```

- `phone` may be a US 10-digit number or E.164. The API stores E.164 (`normalizePhoneE164`: US 10-digit numbers become `+1`). An empty string clears the number and turns text alerts off.
- Turning `enabled` on without a number or without `optedIn` is `400` `sms_opt_in_required`.
- A bad number is `400` `bad_phone`.
- The reply is the same shape as `GET`.

`POST` to the same path is accepted by this page if `PUT` answers `404` or `405`.

## Delivery

A text is sent only when all of these are true: `FEATURE_SMS` is `on`, the member opted in, text alerts are enabled, that alert type is on, and the account notification switch allows the alert. Each text includes a Stayblz link. Reply `STOP` opts the number out.

This frontend does not call a send or test-text route.
