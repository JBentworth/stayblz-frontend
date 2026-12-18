# Google sign-in and device passkeys

The sign-in card calls these routes on the Stayblz API. As of frontend work on 2026-12-18, `JBentworth/stayblz-backend` main and its open pull requests do not implement them yet. Until `GET /api/auth/providers` returns `true` for an option, that button stays hidden. A 404 is treated the same as `false`.

Session cookies match email sign-in: HttpOnly cookies set by the API, through the same-origin `/api` proxy. The JSON user is the same object `POST /api/auth/login` returns. No face image is uploaded or stored. Passkeys are WebAuthn on the device (Face ID, Touch ID, a fingerprint, or Windows Hello).

## `GET /api/auth/providers`

No session.

```json
{ "google": false, "passkeys": false }
```

`google` is `true` only when the Google OAuth client is configured. `passkeys` is `true` only when WebAuthn is configured (RP id `stayblz-app.com`, origin `https://stayblz-app.com`). Any other value, or a missing route, hides that option.

## `POST /api/auth/google/start`

JSON body:

```json
{
  "remember": true,
  "returnTo": "/faq",
  "ref": "optional",
  "clientInvite": "optional",
  "utm_source": "optional",
  "acceptTerms": true,
  "ageConfirmed": true,
  "termsVersion": "2026-12-03",
  "marketingOptIn": false
}
```

`returnTo` is an in-app path. `acceptTerms`, `ageConfirmed`, `termsVersion`, and `marketingOptIn` are sent only from the sign-up tab, after the person checks the existing agreement. Sign-in of an existing Google account ignores them. A new Google account without those fields should redirect back with `reason=terms_required`.

`200`:

```json
{ "url": "https://accounts.google.com/o/oauth2/v2/auth?..." }
```

The page only follows an `https` URL on `accounts.google.com`. `503` with `code: "google_unconfigured"` hides the button.

Google then returns to `https://stayblz-app.com/api/auth/google/callback` (the site origin, so the proxy can set first-party cookies). On success, set the same cookies as login and redirect the browser to `https://stayblz-app.com` plus `returnTo` (default `/dashboard`). `https://stayblz-app.com/login?returnTo=` is also accepted. On failure, redirect to:

`https://stayblz-app.com/login?google=error&reason=access_denied`

`reason` is one of `access_denied`, `unconfigured`, `unavailable`, `email_unverified`, `account_suspended`, `terms_required`. Keep `returnTo` on that URL when there is one. Do not put provider error text in the query.

## `POST /api/auth/passkeys/options`

Signed out. Body: `{ "remember": true }`.

`200`. `options` is the JSON from `@simplewebauthn/server` `generateAuthenticationOptions` (base64url `challenge`). `allowCredentials` may be empty so the device can use a discoverable passkey. `userVerification` should be `required`. `rpId` is `stayblz-app.com`.

```json
{
  "challengeId": "opaque-id",
  "options": {
    "challenge": "base64url",
    "timeout": 60000,
    "rpId": "stayblz-app.com",
    "userVerification": "required",
    "allowCredentials": []
  }
}
```

`503` or `404` with `code: "passkeys_unconfigured"` hides the button.

## `POST /api/auth/passkeys/verify`

Body: `{ "challengeId", "remember", "credential" }`. `credential` is the browser's WebAuthn assertion as JSON (`id`, `rawId`, `type`, `response.clientDataJSON`, `response.authenticatorData`, `response.signature`, optional `response.userHandle`, `clientExtensionResults`), the shape `@simplewebauthn/server` `verifyAuthenticationResponse` accepts.

`200`: `{ "user": { "...login user..." }, "token": "optional, dev only" }`. `401` when the assertion does not match a saved passkey.

## `GET /api/auth/passkeys`

Signed in.

```json
{
  "passkeys": [
    { "id": "opaque-id", "label": "iPhone", "createdAt": "2026-12-18T00:00:00.000Z", "lastUsedAt": null }
  ]
}
```

`id` is `[A-Za-z0-9_-]`, up to 128 characters. `404` or `passkeys_unconfigured` shows “Device sign-in isn't available on Stayblz yet.”

## `POST /api/auth/passkeys/register/options`

Signed in. `options` is `@simplewebauthn/server` `generateRegistrationOptions`. The page forces a platform authenticator, a resident key, and user verification. It does not ask for a camera.

```json
{
  "challengeId": "opaque-id",
  "options": {
    "challenge": "base64url",
    "rp": { "name": "Stayblz", "id": "stayblz-app.com" },
    "user": { "id": "base64url", "name": "member@example.com", "displayName": "Member User" },
    "pubKeyCredParams": [{ "type": "public-key", "alg": -7 }, { "type": "public-key", "alg": -257 }],
    "timeout": 60000,
    "excludeCredentials": []
  }
}
```

## `POST /api/auth/passkeys/register/verify`

Body: `{ "challengeId", "label", "credential" }`. `label` is a short device name from the browser (“iPhone”, “Mac”), at most 80 characters. `credential.response` includes `clientDataJSON` and `attestationObject` (registration JSON for `verifyRegistrationResponse`). Store the public key and the label. Do not store biometrics.

`200`: `{ "passkey": { "id", "label", "createdAt", "lastUsedAt": null } }`.

## `DELETE /api/auth/passkeys/:id`

Signed in. `Content-Type: application/json`. `200`: `{ "ok": true }`. `404` when that passkey is already gone.

## What Jason sets up

This app has no Google client id and no new environment variable. On the API, when the routes above exist:

- A Google OAuth web client whose redirect URI is `https://stayblz-app.com/api/auth/google/callback`, and whose JavaScript origin is `https://stayblz-app.com`.
- The client id and secret only on the API. `GET /api/auth/providers` returns `google: true` only after that.
- WebAuthn relying party id `stayblz-app.com` and origin `https://stayblz-app.com`. `passkeys: true` only after that.

Until both are on, the sign-in card keeps email and password only.
