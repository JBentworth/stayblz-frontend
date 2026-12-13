# Stayblz iOS and Android

The native apps are this Vite/React site inside Capacitor. App id `com.stayblz.app`. Display name Stayblz. There is no second UI.

`FEATURE_NATIVE_PUSH` stays off until `GET /api/features` sends `nativePush: true` or `FEATURE_NATIVE_PUSH: true`. A missing key stays off. The website does not ask for native permission and does not call the native token endpoint. Existing web push is unchanged.

## What the app does

- Safe area: the site already uses `viewport-fit=cover` and `env(safe-area-inset-*)`. The native status bar overlays the webview so those insets are real.
- Status bar: light glass `#eef2f9` with dark icons, or forest `#08170f` with light icons, following the Stayblz theme.
- Sign-in: the API accepts `Authorization: Bearer`. The app stores that token in Capacitor Preferences. The website keeps the HttpOnly cookie.
- Push is never requested on a cold start. It is requested after the member follows a horse, or the first time they open Settings > Account > Notifications. The token is sent as `POST /api/push/native-token` with `{ token, platform }` where `platform` is `ios` or `android`. A 404 is ignored.
- A notification tap opens an in-app path from `url`, `path`, or `link` in the payload, an `https://stayblz-app.com/...` link, or a `stayblz://` link. Other hosts are ignored.
- Hover-only controls that have no touch fallback are shown in the native shell, and the smallest of those targets are at least 44px. Chat message actions already open from a long-press on a touch screen.

## Native projects

Capacitor 8 is used because this repo and CI run on Node 22. Capacitor CLI 9 refuses to start before Node 24.

`android/` and `ios/` are already in the repo. They were created headless with:

```
npm run build
npx cap add android
npx cap add ios
```

After a later web build, copy it into the native projects:

```
npx cap sync
```

To recreate the projects from scratch, remove `android/` and `ios/` and run the `cap add` commands again.

Open them on a machine with the SDKs:

```
npx cap open ios
npx cap open android
```

`cap open ios` needs a Mac with Xcode. `cap open android` needs Android Studio.

## Signing and store submission

iOS, on a Mac:

1. In Xcode, select the App target. Signing & Capabilities: choose the Apple team and the bundle id `com.stayblz.app`.
2. Add the Push Notifications capability.
3. Product > Archive, then Distribute App to App Store Connect.
4. In App Store Connect, complete the privacy questionnaire and the review notes. Account deletion is a separate frontend change and must be on before review.

Android:

1. Create a Play App Signing key in Play Console. Android Studio: Build > Generate Signed Bundle, and use that key.
2. Upload the `.aab` to the Play Console production or internal track.
3. Push needs a Firebase Android app and `google-services.json` in `android/app/`. That file is not in this repo. Add it locally, then `npx cap sync`.

Do not commit keystores, provisioning profiles, or `google-services.json`.

## Backend this app expects

- Login and `POST /api/auth/refresh` may return `{ token }` for the native shell. The website ignores it and keeps the cookie.
- `POST /api/push/native-token` `{ token, platform }` when native push is on.
- `GET /api/features` with `nativePush: true` or `FEATURE_NATIVE_PUSH: true` to turn the prompt on.

## Take it down

See the Native app section in `docs/rollback.md`.
