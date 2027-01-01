# Google sign-in and device passkeys

The sign-in card calls the routes in `stayblz-backend` `docs/google-and-passkeys.md`. `googleSignIn` and `passkeys` come from `GET /api/features`. The page does not call `GET /api/auth/providers`. A missing or false flag hides that button.

Session cookies match email sign-in: HttpOnly cookies set by the API, through the same-origin `/api` proxy. The JSON user is the same object `POST /api/auth/login` returns. No face image is uploaded or stored. Passkeys are WebAuthn on the device (Face ID, Touch ID, a fingerprint, or Windows Hello).

## `GET /api/features`

No session. The sign-in card reads `googleSignIn` and `passkeys`. Each is on only when the value is `true` or `"on"`.

`googleSignIn` is true only when the API flag is exactly `on` and a Google client id is set. `passkeys` is true only when `FEATURE_PASSKEYS` is exactly `on`.

## `GET /api/auth/google/config`

Called only when `googleSignIn` is true.

Ready **200**: `{ "enabled": true, "clientId": "<web client id ending in .apps.googleusercontent.com>" }`.

The page then loads `https://accounts.google.com/gsi/client` and posts the ID token. The site sends `Referrer-Policy: strict-origin-when-cross-origin` so Google receives the origin. An iPhone or iPad home-screen app cannot finish the Google popup, so that mode asks the person to open `https://stayblz-app.com/login` in Safari. Email, password, and Face ID stay on the home-screen form.

## `POST /api/auth/google`

JSON body. `idToken` is the Google Identity Services credential. Sign-up also sends the same agreement fields as email sign-up when the box is checked. A new account without them answers **409** `signup_required`, and the page asks for the name and agreement, then posts the same token again.

```json
{
  "idToken": "<Google JWT>",
  "remember": true,
  "acceptTerms": true,
  "ageConfirmed": true,
  "termsVersion": "2026-12-03",
  "firstName": "Ada",
  "lastName": "Lovelace",
  "marketingOptIn": false
}
```

**200**: `{ "user": { "...login user..." }, "created": false, "googleLinked": true }` and the same session cookies as password login. **404** `route_not_found` hides the button.

## `POST /api/auth/passkeys/login/options`

Signed out. Body: `{}`.

**200** `{ "options": { "challenge", "rpId": "stayblz-app.com", "userVerification": "required" } }`. No credential list. **404** hides the button.

## `POST /api/auth/passkeys/login/verify`

Body: `{ "remember": true, "credential": { "...browser assertion..." } }`.

**200**: `{ "user": { "...login user..." } }`. **401** `passkey_invalid` when it does not match a saved passkey.

## `GET /api/auth/passkeys`

Signed in.

```json
{
  "passkeys": [
    { "id": "opaque-id", "name": "iPhone", "createdAt": "2026-12-18T00:00:00.000Z", "lastUsedAt": null, "deviceType": "singleDevice", "backedUp": false }
  ]
}
```

`id` is `[A-Za-z0-9_-]`, up to 128 characters. `404` or `passkeys_unconfigured` shows “Face ID sign-in isn't available on Stayblz yet.” After email or Google sign-in, a device with a platform authenticator and no saved passkey for this device is offered Face ID setup. Account → Security labels that section Face ID / Touch ID sign-in.

## `POST /api/auth/passkeys/register/options`

Signed in. `options` is `@simplewebauthn/server` `generateRegistrationOptions`. The page forces a platform authenticator, a resident key, and user verification. It does not ask for a camera.

```json
{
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

Body: `{ "name", "credential" }`. `name` is a short device name from the browser (“iPhone”, “Mac”), at most 80 characters. `credential.response` includes `clientDataJSON` and `attestationObject`. Store the public key and the name. Do not store biometrics.

**201**: `{ "passkey": { "id", "name", "createdAt", "lastUsedAt": null } }`.

## `DELETE /api/auth/passkeys/:id`

Signed in. `Content-Type: application/json`. `200`: `{ "ok": true }`. `404` when that passkey is already gone.

## What Jason sets up

This app has no Google client id and no new environment variable. On the API, when the routes above exist:

- A Google OAuth web client. Authorized JavaScript origin: `https://stayblz-app.com`. The client id stays on the API. `GET /api/features` returns `googleSignIn: true` only after `FEATURE_GOOGLE_SIGNIN=on` and that id are set.
- WebAuthn relying party id `stayblz-app.com` and origin `https://stayblz-app.com`. `passkeys: true` only after `FEATURE_PASSKEYS=on`.

Until both are on, the sign-in card keeps email and password only.
