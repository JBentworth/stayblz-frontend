import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  isNativeAndroidApp,
  isNativeIosApp,
  isNativeStayblzApp,
  STAYBLZ_ANDROID_UA,
  STAYBLZ_IOS_UA,
} from "../src/lib/native-app.ts";

test("isNativeIosApp is true when the Capacitor iOS user-agent token is present", () => {
  assert.equal(STAYBLZ_IOS_UA, "StayblziOSApp");
  assert.equal(
    isNativeIosApp(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 StayblziOSApp",
    ),
    true,
  );
});

test("isNativeAndroidApp is true when the Capacitor Android user-agent token is present", () => {
  assert.equal(STAYBLZ_ANDROID_UA, "StayblzAndroidApp");
  assert.equal(
    isNativeAndroidApp(
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 StayblzAndroidApp",
    ),
    true,
  );
  assert.equal(
    isNativeStayblzApp(
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 StayblzAndroidApp",
    ),
    true,
  );
});

test("native app checks are false in ordinary Safari and desktop browsers", () => {
  const safari =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
  const chrome =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  assert.equal(isNativeIosApp(safari), false);
  assert.equal(isNativeAndroidApp(safari), false);
  assert.equal(isNativeStayblzApp(chrome), false);
});

test("the installed-app check treats the native store wrappers as already installed", () => {
  const pwa = readFileSync("src/pwa.ts", "utf8");
  assert.match(pwa, /isNativeStayblzApp/);
});

test("Capacitor config matches the iOS and Android store wrapper settings", () => {
  const config = readFileSync("capacitor.config.ts", "utf8");
  assert.match(config, /appId:\s*'com\.stayblz\.app'/);
  assert.match(config, /appName:\s*'Stayblz'/);
  assert.match(config, /webDir:\s*'dist'/);
  assert.match(config, /appendUserAgent:\s*'StayblziOSApp'/);
  assert.match(config, /appendUserAgent:\s*'StayblzAndroidApp'/);
  assert.match(config, /url:\s*'https:\/\/stayblz-app\.com'/);
  assert.match(config, /cleartext:\s*false/);
  assert.match(config, /presentationOptions:\s*\['badge',\s*'sound',\s*'alert'\]/);
});

test("iOS project keeps APNs forwarding, entitlements, and required Xcode files in Git", () => {
  const delegate = readFileSync("ios/App/App/AppDelegate.swift", "utf8");
  assert.match(delegate, /capacitorDidRegisterForRemoteNotifications/);
  assert.match(delegate, /capacitorDidFailToRegisterForRemoteNotifications/);
  assert.match(readFileSync("ios/App/App/AppDebug.entitlements", "utf8"), /<string>development<\/string>/);
  assert.match(readFileSync("ios/App/App/AppRelease.entitlements", "utf8"), /<string>production<\/string>/);
  const pbx = readFileSync("ios/App/App.xcodeproj/project.pbxproj", "utf8");
  assert.match(pbx, /CODE_SIGN_ENTITLEMENTS = App\/AppDebug\.entitlements;/);
  assert.match(pbx, /CODE_SIGN_ENTITLEMENTS = App\/AppRelease\.entitlements;/);
  assert.match(pbx, /PRODUCT_BUNDLE_IDENTIFIER = com\.stayblz\.app;/);
  for (const required of [
    "ios/App/App.xcodeproj/project.pbxproj",
    "ios/App/App/AppDelegate.swift",
    "ios/App/App/Info.plist",
    "ios/App/App/Assets.xcassets/Contents.json",
    "ios/App/App/AppDebug.entitlements",
    "ios/App/App/AppRelease.entitlements",
  ]) {
    assert.equal(isIgnored(required), false, `${required} must not be gitignored`);
  }
});

test("Android project keeps the Stayblz application id, network and push permissions, and required Gradle files in Git", () => {
  const manifest = readFileSync("android/app/src/main/AndroidManifest.xml", "utf8");
  assert.match(manifest, /android.permission.INTERNET/);
  assert.match(manifest, /android.permission.ACCESS_NETWORK_STATE/);
  assert.match(manifest, /android.permission.POST_NOTIFICATIONS/);
  assert.match(manifest, /android:usesCleartextTraffic="false"/);
  const gradle = readFileSync("android/app/build.gradle", "utf8");
  assert.match(gradle, /applicationId "com.stayblz.app"/);
  assert.match(readFileSync("android/app/src/main/res/values/strings.xml", "utf8"), /Stayblz/);
  for (const required of [
    "android/app/build.gradle",
    "android/app/src/main/AndroidManifest.xml",
    "android/app/src/main/java/com/stayblz/app/MainActivity.java",
    "android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png",
    "android/settings.gradle",
  ]) {
    assert.equal(isIgnored(required), false, `${required} must not be gitignored`);
  }
});

function isIgnored(path: string) {
  try {
    execFileSync("git", ["check-ignore", "-q", path], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}
