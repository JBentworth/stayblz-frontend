import assert from "node:assert/strict";
import test from "node:test";
import { COMPATIBLE_CAMERAS, camerasForFilter, WONT_WORK } from "../src/barn-view/catalog.ts";
import { clampSampleSeconds, watchModeLabel } from "../src/barn-view/copy.ts";
import { grantDisplayName } from "../src/barn-view/copy.ts";
import { parseAccess, parseCamera, parseCompatibleCameras, parsePlayback, parseWatchMode } from "../src/barn-view/parse.ts";
import { qrMatrix } from "../src/barn-view/qr.ts";

test("compatible camera fallback keeps the verified Amazon picks", () => {
  assert.equal(COMPATIBLE_CAMERAS.length, 9);
  assert.equal(COMPATIBLE_CAMERAS[0].amazonUrl, "https://www.amazon.com/dp/B08LKC9BJ8");
  assert.equal(camerasForFilter("cable").every((camera) => camera.filter === "cable"), true);
  assert.match(WONT_WORK, /Ring, Blink, Google Nest, Arlo/);
  const parsed = parseCompatibleCameras({});
  assert.equal(parsed.cameras.length, 9);
  const fromApi = parseCompatibleCameras({ compatible: COMPATIBLE_CAMERAS.slice(0, 1) });
  assert.equal(fromApi.cameras[0].id, COMPATIBLE_CAMERAS[0].id);
});

test("watch modes and playback tokens stay plain and complete", () => {
  assert.equal(watchModeLabel("foaling"), "Foaling Watch");
  assert.equal(parseWatchMode("sick / colic"), "sick_colic");
  assert.equal(clampSampleSeconds(20), 15);
  const camera = parseCamera({
    id: "cam-1",
    stall_label: "Stall 4",
    watch_mode: "foaling_watch",
    horses: [{ horse_id: "h1", barn_horse_id: "barn-1", horse_name: "Silver Mare" }],
    unackedAlertCount: 2,
    sampleIntervalSec: 45,
    customWatchPrompt: "",
    connectionType: "spare_phone",
    lastFrameUrl: "/frame.jpg",
  });
  assert.equal(camera?.stallLabel, "Stall 4");
  assert.equal(camera?.watchMode, "foaling");
  assert.equal(camera?.horses[0].name, "Silver Mare");
  assert.equal(camera?.unackedAlertCount, 2);
  assert.equal(camera?.connectionType, "spare_phone");
  assert.equal(parseWatchMode("training"), "training");
  const grant = parseAccess({ id: "g1", name: "Dr. Lee", email: "vet@example.com", granteeRole: "vet", level: "alert" });
  assert.equal(grantDisplayName(grant?.name ?? "", grant?.email ?? ""), "Dr. Lee · vet@example.com");
  assert.equal(grantDisplayName("", "vet@example.com"), "vet@example.com");
  const playback = parsePlayback({ hls_url: "https://example.test/live.m3u8", snapshot_url: "/snap.jpg", expires_at: "2026-12-28T00:00:00Z" });
  assert.equal(playback.hlsUrl.includes("m3u8"), true);
});

test("spare-phone QR matrix is square and has finder corners", () => {
  const matrix = qrMatrix("https://stayblz-app.com/barn-view/spare/demo-camera");
  assert.ok(matrix.length >= 21);
  assert.equal(matrix.length, matrix[0].length);
  assert.equal(matrix[0][0], true);
  assert.equal(matrix[0][6], true);
  assert.equal(matrix[3][3], true);
});
