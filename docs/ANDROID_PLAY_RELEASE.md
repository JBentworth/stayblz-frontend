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

## Build and upload from GitHub Actions

`.github/workflows/android-play-release.yml` builds a signed Android App Bundle on a GitHub `ubuntu-latest` runner. Start it from **Actions → Android Play release → Run workflow**.

Inputs:

- `version_code`: empty uses the workflow run number. Each Play upload needs a higher `versionCode` than the last.
- `version_name`: default `1.0`.
- `track`: `internal`, `alpha`, `beta`, or `production`. Default `internal`.
- `upload_to_play`: default `false`, so the workflow saves the signed `.aab` artifact even before the Play Developer API is enabled.

The workflow uses Java 21, Node 22, `npm ci`, `npm run build`, and `npm run android:sync`, then runs `./gradlew bundleRelease`. It checks the bundle is signed and saves `stayblz-<versionName>-<versionCode>.aab` as an artifact for 7 days. When `upload_to_play` is `true`, it uploads to the chosen track with `r0adkll/upload-google-play@v1`.

`android/app/build.gradle` reads release signing from Gradle properties `STAYBLZ_UPLOAD_STORE_FILE`, `STAYBLZ_UPLOAD_STORE_PASSWORD`, `STAYBLZ_UPLOAD_KEY_ALIAS`, and `STAYBLZ_UPLOAD_KEY_PASSWORD` (or the same names as environment variables). The workflow passes them through `ORG_GRADLE_PROJECT_*` environment variables. Versions come from `STAYBLZ_VERSION_CODE` and `STAYBLZ_VERSION_NAME`. When none of these are set, local debug builds and Android Studio behave as before and the release build stays unsigned.

Repository secrets (Settings → Secrets and variables → Actions):

- Required: `ANDROID_KEYSTORE_BASE64` (Play upload keystore, base64), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
- Optional: `ANDROID_GOOGLE_SERVICES_JSON_BASE64` (Firebase `google-services.json`, base64). When set, it is written to `android/app/google-services.json` for the build so push is included.
- Required only for `upload_to_play`: `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON_BASE64` (Play Console service account JSON, base64).

If required secrets are missing, the workflow stops before building and lists the missing secret names. The keystore is decoded to the runner temp folder, outside Git, and removed at the end.
