import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isNativeIosApp, STAYBLZ_IOS_UA } from "../src/lib/native-app.ts";

test("isNativeIosApp is true when the Capacitor iOS user-agent token is present", () => {
  assert.equal(STAYBLZ_IOS_UA, "StayblziOSApp");
  assert.equal(
    isNativeIosApp(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 StayblziOSApp",
    ),
    true,
  );
});

test("isNativeIosApp is false in ordinary Safari and desktop browsers", () => {
  assert.equal(
    isNativeIosApp(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    ),
    false,
  );
  assert.equal(
    isNativeIosApp(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    ),
    false,
  );
});

test("the installed-app check treats the native iOS wrapper as already installed", () => {
  const pwa = readFileSync("src/pwa.ts", "utf8");
  assert.match(pwa, /isNativeIosApp/);
});

test("Capacitor iOS config matches the App Store wrapper settings", () => {
  const config = readFileSync("capacitor.config.ts", "utf8");
  assert.match(config, /appId:\s*'com\.stayblz\.app'/);
  assert.match(config, /appName:\s*'Stayblz'/);
  assert.match(config, /webDir:\s*'dist'/);
  assert.match(config, /appendUserAgent:\s*'StayblziOSApp'/);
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
    let ignored = false;
    try {
      execFileSync("git", ["check-ignore", "-q", required], { stdio: "ignore" });
      ignored = true;
    } catch {
      ignored = false;
    }
    assert.equal(ignored, false, `${required} must not be gitignored`);
  }
});
