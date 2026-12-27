# Member text alerts

Stayblz can text a signed-in member and include a link back into the app. Account → Notifications shows this only when `GET /api/features` sends `sms: true` (the API sets that only when `FEATURE_SMS` is exactly `on`). `/settings/notifications` shows the same opt-in so the signed-in consent screen can be reviewed. Live production currently sends `sms: false`.

The website follows backend pull request #193, `docs/member-sms-alerts.md`. Those routes are not on backend `main` yet. While `FEATURE_SMS` is off they answer **404**. The page never sends a text.

Barn texting stays on `/api/workspace/billing/.../sms`. Member alert texts use a staff-assigned Stayblz number, not a barn number.

## `GET /api/sms/alerts`

Signed in.

```json
{
  "sms": true,
  "phone": "+15055550199",
  "alertsOptedIn": true,
  "carrierOptedOut": false,
  "consentText": "I agree to receive Stayblz alert texts at this mobile number, including racing alerts. Message frequency varies. Message and data rates may apply. Reply STOP to opt out. Reply HELP for help. Reply START to opt back in. We will not share mobile information with third parties for promotional or marketing purposes.",
  "consentAcceptedAt": "2026-12-21T02:00:00.000Z",
  "sendingReady": false
}
```

- `phone` is E.164 or `null`.
- Show the 10DLC consent line beside the opt-in control, including message frequency, message and data rates, STOP, and HELP. The page uses the compliant default copy so a stale API `consentText` cannot hide those disclosures.
- When sending is not ready, the page says Stayblz is not sending texts yet. It does not print the field name.
- The page also reads older aliases (`optedIn`, `enabled`) if a payload still uses them.

## `PUT /api/sms/alerts`

```json
{
  "phone": "5055550199",
  "alertsOptedIn": true,
  "consentAccepted": true
}
```

- `phone` may be a US 10-digit number or E.164. Omit it to keep the saved number. Send `null` or `""` to clear it, which also turns alerts off.
- Turning alerts on, changing the number while alerts stay on, or turning them back on after STOP, requires `consentAccepted: true`.
- `alertsOptedIn: false` opts out and keeps the number.

Errors: `400` `bad_phone`, `phone_required`, `consent_required`, `bad_settings`; `409` `phone_taken`; `503` `sms_unavailable`.

## `POST /api/sms/alerts/opt-out`

No body. Turns text alerts off and keeps the saved number. Same JSON as GET.

A STOP reply sets `alertsOptedIn` false and `carrierOptedOut` true. START can turn alerts back on only after the consent line was already accepted.

This frontend does not call a send or test-text route.
