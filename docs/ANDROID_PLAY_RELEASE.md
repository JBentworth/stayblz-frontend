# Stayblz Android Play release

This is the Capacitor Android wrapper for Stayblz. The native app loads `https://stayblz-app.com` and is ready to open in Android Studio and upload to Google Play.

- Application ID: `com.stayblz.app`
- Display name: Stayblz
- Project: `android/`
- Capacitor: 8.x (Node 22; Capacitor 9 needs Node 24)
- Min SDK: 24

## Sync the native project

```bash
npm ci
npm run android:sync
```

`android:sync` builds the web app and runs `npx cap sync android`. Capacitor copies `dist/` into the ignored `android/app/src/main/assets/public` folder and refreshes plugin config. The live app still loads `https://stayblz-app.com` because `capacitor.config.ts` sets `server.url`.

Open the project:

```bash
npx cap open android
```

Or open the `android/` folder in Android Studio.

## Permissions

`android/app/src/main/AndroidManifest.xml` already includes:

- `INTERNET` and `ACCESS_NETWORK_STATE`
- `POST_NOTIFICATIONS` for Android 13+ push
- Camera, microphone, and photo permissions used by Paddock, Stayblz AI, and uploads
- `usesCleartextTraffic="false"` so the app stays on HTTPS

## Push notifications

The repo already wires `@capacitor/push-notifications`. Android push also needs a Firebase project:

1. Create a Firebase Android app with package name `com.stayblz.app`.
2. Download `google-services.json`.
3. Place it at `android/app/google-services.json`. Do not commit that file.
4. Rebuild. `android/app/build.gradle` applies the Google Services plugin only when that file is present.

The website still uses Web Push. Native FCM delivery also needs the backend to accept the Android device token. Keep Firebase keys out of Git.

## Build a Play upload

1. In Android Studio, set a release signing config with a Play upload keystore stored outside Git.
2. Bump `versionCode` and `versionName` in `android/app/build.gradle` if this is not the first upload.
3. **Build → Generate Signed Bundle / APK** and create an Android App Bundle (`.aab`).
4. In [Google Play Console](https://play.google.com/console), create the Stayblz app with package `com.stayblz.app`.
5. Upload the `.aab` to internal testing, then promote to production after review.

Command-line release build, after the SDK and signing config are in place:

```bash
cd android
./gradlew bundleRelease
```

## Play submission checklist

- [ ] Stayblz launcher icons and splash screens are in `android/app/src/main/res`
- [ ] Privacy policy URL: `https://stayblz-app.com/privacy`
- [ ] Store listing screenshots
- [ ] Data safety form (account, photos, camera, microphone, notifications)
- [ ] `google-services.json` is present locally for push, and not committed
- [ ] Review notes: Stayblz is a signed-in racing app; provide a demo account if review needs one

## After a web release

The native shell loads the live site, so most web deploys appear without a new Play build. Ship a new Android build when native code, permissions, icons, Capacitor plugins, or `capacitor.config.ts` change:

```bash
npm run android:sync
```

Then rebuild and upload again.
