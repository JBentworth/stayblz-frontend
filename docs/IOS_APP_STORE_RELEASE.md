# Stayblz iOS App Store release

This is the Capacitor iOS wrapper for Stayblz. The native app loads `https://stayblz-app.com` and is ready to open in Xcode, archive, and upload to TestFlight / the App Store.

- Bundle ID: `com.stayblz.app`
- Display name: Stayblz
- Project: `ios/App/App.xcodeproj`
- Capacitor: 8.x (Node 22; Capacitor 9 needs Node 24)

## One-time Apple setup

1. Enroll in the Apple Developer Program.
2. In [Certificates, Identifiers & Profiles](https://developer.apple.com/account/resources/identifiers/list), create an App ID:
   - Description: Stayblz
   - Bundle ID: Explicit, `com.stayblz.app`
   - Capabilities: **Push Notifications**
3. Create an APNs Auth Key (Keys → + → Apple Push Notifications service). Download the `.p8` once and store the Key ID and Team ID outside Git.
4. In [App Store Connect](https://appstoreconnect.apple.com), create the Stayblz iOS app with bundle ID `com.stayblz.app`.

## Sync the native project

On a Mac with Node 22:

```bash
npm ci
npm run ios:sync
```

`ios:sync` builds the web app and runs `npx cap sync ios`. Capacitor copies `dist/` into the ignored `ios/App/App/public` folder and refreshes plugin config. The live app still loads `https://stayblz-app.com` because `capacitor.config.ts` sets `server.url`.

Open the project:

```bash
npx cap open ios
```

Or open `ios/App/App.xcodeproj` in Xcode.

## Xcode signing

1. Select the **App** target → **Signing & Capabilities**.
2. Check **Automatically manage signing**.
3. Choose the Stayblz Team.
4. Confirm Bundle Identifier is `com.stayblz.app`.
5. Confirm **Push Notifications** is listed. If it is missing, click **+ Capability** and add **Push Notifications**.
6. Confirm **Background Modes** includes **Remote notifications**.
7. Debug builds use `App/AppDebug.entitlements` (`aps-environment` = `development`).
8. Release / Archive builds use `App/AppRelease.entitlements` (`aps-environment` = `production`).

## Push Notifications capability

The repo already wires:

- `@capacitor/push-notifications`
- `AppDelegate.swift` forwards APNs success and failure to Capacitor
- Debug and Release entitlements
- `UIBackgroundModes` = `remote-notification`

On a physical iPhone (push does not work in the Simulator):

1. Run a Debug build from Xcode.
2. Allow notifications when Stayblz asks, or trigger registration from the web app once native push is connected on the server.
3. Confirm Xcode logs an APNs device token and no `registrationError`.

The website still uses Web Push. Native APNs delivery also needs the backend to accept the iOS device token and send through APNs with the `.p8` key. Keep that key out of Git.

## Archive and upload to TestFlight

1. In Xcode, set the scheme destination to **Any iOS Device (arm64)**.
2. Bump **Version** (`MARKETING_VERSION`) and **Build** (`CURRENT_PROJECT_VERSION`) on the App target if this is not the first upload.
3. **Product → Archive**.
4. When the Organizer opens, select the archive → **Distribute App**.
5. Choose **App Store Connect** → **Upload**.
6. Leave the default signing options (Automatically manage signing) and upload.
7. In App Store Connect → Stayblz → **TestFlight**, wait for processing, add internal testers, and install from the TestFlight app.

## App Store submission checklist

- [ ] 1024×1024 App Store icon is the Stayblz mark, RGB, no alpha (`ios/App/App/Assets.xcassets/AppIcon.appiconset`)
- [ ] Screenshots for required iPhone and iPad sizes
- [ ] Privacy policy URL: `https://stayblz-app.com/privacy`
- [ ] Support URL
- [ ] Age rating questionnaire
- [ ] App Privacy nutrition labels (account, photos, camera, microphone, notifications)
- [ ] Export compliance: `ITSAppUsesNonExemptEncryption` is already `false` in `Info.plist`
- [ ] Camera, microphone, and photo library usage strings are in `Info.plist`
- [ ] Review notes: Stayblz is a signed-in racing app; provide a demo account if review needs one
- [ ] Submit the processed TestFlight build for review

## After a web release

The native shell loads the live site, so most web deploys appear without a new App Store build. Ship a new iOS build when native code, entitlements, icons, Capacitor plugins, or `capacitor.config.ts` change:

```bash
npm run ios:sync
```

Then archive and upload again.

## Build and upload from GitHub Actions

`.github/workflows/ios-app-store-release.yml` builds, signs, and uploads the iOS app on a GitHub `macos-latest` runner, so no Mac is needed locally. Start it from **Actions → iOS App Store release → Run workflow**.

Inputs:

- `build_number`: `CURRENT_PROJECT_VERSION`. Empty uses the workflow run number.
- `marketing_version`: `MARKETING_VERSION`. Default `1.0`.
- `upload_to_testflight`: default `true`. Set `false` to only save the signed `.ipa` artifact.

The workflow uses Node 22 (this repo requires Node 22.12 or newer), runs `npm ci`, `npm run build`, and `npm run ios:sync`, archives the shared `App` scheme (`ios/App/App.xcodeproj/xcshareddata/xcschemes/App.xcscheme`), exports with method `app-store-connect`, saves `Stayblz-<version>-<build>.ipa` as an artifact for 7 days, and uploads with `xcrun altool --upload-app`.

Repository secrets (Settings → Secrets and variables → Actions). Use one signing option:

- Option A, manual signing: `APPLE_DIST_CERT_P12_BASE64` (Apple Distribution certificate exported as `.p12`, base64), `APPLE_DIST_CERT_PASSWORD`, `APPLE_PROVISIONING_PROFILE_BASE64` (App Store profile for `com.stayblz.app` with Push Notifications, base64).
- Option B, automatic signing: `APP_STORE_CONNECT_API_KEY_ID`, `APP_STORE_CONNECT_ISSUER_ID`, `APP_STORE_CONNECT_API_KEY_P8_BASE64` (the `.p8` key, base64), and `APPLE_TEAM_ID`.

Uploading to TestFlight always needs the App Store Connect API key: `APP_STORE_CONNECT_API_KEY_ID`, `APP_STORE_CONNECT_ISSUER_ID`, `APP_STORE_CONNECT_API_KEY_P8_BASE64`.

Encode a file with `base64 -i <file> | tr -d '\n'`. If signing secrets are missing, the workflow stops before building and lists the missing secret names. Signing files are written only to the runner temp folder and removed at the end.
