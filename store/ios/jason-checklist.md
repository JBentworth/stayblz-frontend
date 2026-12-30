# What Jason does in App Store Connect and GitHub

The code can ship. These steps need the Apple Developer account.

## App Store Connect

1. Create the app record for bundle ID `com.stayblz.app`.
2. Create these in-app purchase products with the same ids:
   - com.stayblz.app.tv.monthly
   - com.stayblz.app.tv.yearly
   - com.stayblz.app.ai.monthly
   - com.stayblz.app.hip.month
   - com.stayblz.app.stallion.showcase
   - com.stayblz.app.hip.single
   - com.stayblz.app.hip.pack10
   - com.stayblz.app.hip.sale
   - com.stayblz.app.catalog.page
   - com.stayblz.app.listing.feature7
   - com.stayblz.app.listing.feature30
   - com.stayblz.app.stallion.feature7
   - com.stayblz.app.stallion.feature30
3. Turn on Sign in with Apple for `com.stayblz.app`. For the website, create a Services ID and add it to `APPLE_SIGNIN_CLIENT_IDS`.
4. Add a reviewer demo account in App Review notes.
5. Paste the listing draft from `store/ios/listing.md`.
6. Replace `TEAMID` in `public/.well-known/apple-app-site-association` with the Apple Team ID, then redeploy the website. Passkeys in the app need that file.
7. Native push can stay off for version 1.0. If you turn it on later, create an APNs key.

## GitHub secrets for `.github/workflows/ios-app-store-release.yml`

Use one signing option.

Option A, manual signing:
- `APPLE_DIST_CERT_P12_BASE64`
- `APPLE_DIST_CERT_PASSWORD`
- `APPLE_PROVISIONING_PROFILE_BASE64`

Option B, automatic signing:
- `APP_STORE_CONNECT_API_KEY_ID`
- `APP_STORE_CONNECT_ISSUER_ID`
- `APP_STORE_CONNECT_API_KEY_P8_BASE64`
- `APPLE_TEAM_ID`

Uploading to TestFlight always needs:
- `APP_STORE_CONNECT_API_KEY_ID`
- `APP_STORE_CONNECT_ISSUER_ID`
- `APP_STORE_CONNECT_API_KEY_P8_BASE64`

## API settings after the backend is deployed

- `FEATURE_ACCOUNT_DELETION=on` after the deletion migration
- `FEATURE_REPORTS=on` after the App Store readiness migration
- `FEATURE_APPLE_SIGNIN=on`
- `APPLE_SIGNIN_CLIENT_IDS=com.stayblz.app` plus the Services ID
- `FEATURE_APPLE_IAP=on`
- `APPLE_BUNDLE_ID=com.stayblz.app`
- App Store Server Notifications V2 URL: `https://api.stayblz-app.com/api/iap/notifications`
