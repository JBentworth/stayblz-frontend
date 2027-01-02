import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page, type Route } from "@playwright/test";

const ART = "/opt/cursor/artifacts";
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const cameraId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };
const fixtureDir = join(process.cwd(), "tests/fixtures/barn-watch");

const viewerSam = "22222222-2222-4222-8222-222222222222";
const viewerRiley = "33333333-3333-4333-8333-333333333333";

function cameraRow(id: string, name: string, live = false) {
  return {
    id,
    name,
    hasMain: true,
    hasSnapshot: false,
    status: live ? ("live" as const) : ("test" as const),
    isTest: !live,
    playbackPath: `/api/barns/${stable}/cameras/${id}/hls/index.m3u8`,
    mainPlaybackPath: `/api/barns/${stable}/cameras/${id}/hls/main/index.m3u8`,
    snapshotPath: null,
  };
}

const cameras = [cameraRow(cameraId, "Foaling stall")];

function manyCameras(count: number) {
  return Array.from({ length: count }, (_, index) => {
    const id = index === 0 ? cameraId : `dddddddd-dddd-4ddd-8ddd-${String(index).padStart(12, "0")}`;
    return cameraRow(id, index === 0 ? "Foaling stall" : `Stall ${index + 1}`);
  });
}

type MockOpts = {
  camerasStatus?: number;
  camerasBody?: unknown;
  hlsStatus?: number;
  alarm?: boolean;
  history?: boolean;
  empty?: boolean;
  barnWatch?: boolean;
  monitoringDelay?: Promise<void>;
  monitoringControl?: { fail: boolean };
  hlsGate?: { hold: Promise<void> | null };
  hlsLiveLoop?: boolean;
  alertControls?: boolean;
  viewerDenied?: boolean;
  alertEvents?: Record<string, unknown>[];
  camerasPausedUntil?: string | null;
  foalingIds?: string[];
  role?: "owner" | "manager" | "member";
  omitFeedbackFields?: boolean;
};

async function mockBarnWatch(page: Page, opts: MockOpts = {}) {
  const tokens: string[] = [];
  const hlsHits: { id: string; quality: string; path: string; search: string }[] = [];
  const snapshots: string[] = [];
  const eventSnapshots: string[] = [];
  const monitoringPuts: unknown[] = [];
  const setup = { paired: false, added: false };
  const pauseState = new Map<string, { pausedUntil: string | null; pausedBy: string | null }>();
  const liveEvents = (opts.alertEvents ?? []).map((row) => ({ ...row }));
  const actionPosts: { path: string; body: unknown }[] = [];
  const ackPosts: { path: string; body: unknown }[] = [];
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    sessionStorage.setItem("stayblz.screenshot", "1");
  });
  await page.route("**/api/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ barnAssistant: true, reproduction: true, barnWatch: opts.barnWatch !== false, barnWatchCalls: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "Supreme Q Racing", role: opts.role ?? "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/inventory") return json({ items: [] });
    if (path === `/api/barns/${stable}/cameras`) {
      if (opts.camerasStatus && opts.camerasStatus !== 200) return json({ error: "Not found" }, opts.camerasStatus);
      const listed = opts.empty ? [] : ((opts.camerasBody ?? cameras) as Record<string, unknown>[]);
      if (!opts.alertControls) return json(listed);
      return json(
        listed.map((row) => {
          const id = String(row.id ?? "");
          const pause = pauseState.get(id);
          return {
            ...row,
            pausedUntil: pause?.pausedUntil ?? opts.camerasPausedUntil ?? null,
            pausedBy: pause?.pausedBy ?? null,
          };
        }),
      );
    }
    if (path === `/api/barns/${stable}/watch-invites` && route.request().method() === "GET") {
      return json([
        {
          id: "44444444-4444-4444-8444-444444444441",
          name: "Sam Watcher",
          email: "sam@example.test",
          phone: null,
          inviteUrl: `http://127.0.0.1:5178/barn-watch/invite/inviteTokSam`,
          createdAt: "2027-01-01T03:00:00.000Z",
          acceptedAt: "2027-01-01T03:10:00.000Z",
          acceptedUserId: viewerSam,
          livePath: `/barn-watch/${stable}`,
        },
        {
          id: "44444444-4444-4444-8444-444444444442",
          name: "Riley Night",
          email: "riley@example.test",
          phone: null,
          inviteUrl: `http://127.0.0.1:5178/barn-watch/invite/inviteTokRiley`,
          createdAt: "2027-01-01T03:00:00.000Z",
          acceptedAt: "2027-01-01T03:10:00.000Z",
          acceptedUserId: viewerRiley,
          livePath: `/barn-watch/${stable}`,
        },
        {
          id: "44444444-4444-4444-8444-444444444443",
          name: "Pat",
          email: "pat@example.test",
          phone: null,
          inviteUrl: `http://127.0.0.1:5178/barn-watch/invite/inviteTok1`,
          createdAt: "2027-01-01T03:00:00.000Z",
          acceptedAt: null,
          acceptedUserId: null,
          livePath: `/barn-watch/${stable}`,
        },
      ]);
    }
    if (path === `/api/barns/${stable}/watch-invites` && route.request().method() === "POST") {
      return json({
        id: "44444444-4444-4444-8444-444444444444",
        email: "new@example.test",
        phone: null,
        name: null,
        inviteUrl: `http://127.0.0.1:5178/barn-watch/invite/inviteTok2`,
        createdAt: "2027-01-01T03:20:00.000Z",
        acceptedAt: null,
        acceptedUserId: null,
        livePath: `/barn-watch/${stable}`,
        delivered: false,
        emailSent: false,
        smsSent: false,
        copyableLink: `http://127.0.0.1:5178/barn-watch/invite/inviteTok2`,
      }, 201);
    }
    if (path.startsWith(`/api/barns/${stable}/watch-invites/`) && route.request().method() === "DELETE") {
      return json({ ok: true });
    }
    if (path === `/api/barns/${stable}/watch-alerts/me`) {
      if (route.request().method() === "PUT") return json(route.request().postDataJSON());
      return json({ inApp: true, sms: false, email: false, call: false });
    }
    if (path === `/api/barns/${stable}/watch-oncall`) {
      if (route.request().method() === "PUT") return json(route.request().postDataJSON());
      return json({ userIds: [viewerSam, viewerRiley] });
    }
    if (path === `/api/barns/${stable}/watch-events`) {
      const activeOnly = url.searchParams.get("active") === "1";
      const rows = liveEvents.length
        ? liveEvents
        : opts.alarm
        ? [{
            id: "event-1",
            cameraId,
            cameraName: "Foaling stall",
            type: "foaling",
            severity: "high",
            createdAt: "2027-01-01T08:00:00.000Z",
          }]
        : opts.history
          ? [{
              id: "event-1",
              cameraId,
              cameraName: "Foaling stall",
              type: "restless",
              severity: "warning",
              createdAt: "2027-01-01T13:12:00.000Z",
              at: "2027-01-01T13:12:00.000Z",
              timezone: "America/Denver",
              hasSnapshot: true,
              snapshotStatus: "available",
              snapshotPath: `/api/barns/${stable}/watch-events/event-1/snapshot.jpg`,
              snapshotUrl: `/api/barns/${stable}/watch-events/event-1/snapshot.jpg`,
            }]
          : [];
      const visible = activeOnly
        ? rows.filter((row) => !("acknowledgedBy" in row) && row.acknowledged !== true && !row.suppressedReason)
        : rows;
      if (!opts.omitFeedbackFields) return json(visible);
      return json(visible.map((row) => {
        const copy = { ...row };
        delete copy.feedbackNote;
        delete copy.feedbackAction;
        delete copy.feedbackBy;
        delete copy.feedbackAt;
        delete copy.note;
        return copy;
      }));
    }
    const eventShot = path.match(new RegExp(`^/api/barns/${stable}/watch-events/([^/]+)/snapshot\\.jpg$`));
    if (eventShot) {
      eventSnapshots.push(eventShot[1] ?? "");
      return route.fulfill({ status: 200, contentType: "image/jpeg", body: readFileSync(join(fixtureDir, "snapshot.jpg")) });
    }
    if (path === `/api/barns/${stable}/watch-training`) {
      return json({
        barnId: stable,
        cameras: [{
          cameraId,
          cameraName: "Foaling stall",
          timezone: "America/Denver",
          learned: "Less sensitive to restlessness 6:00 AM-6:30 AM on Foaling stall (chores).",
          resetAt: null,
        }],
      });
    }
    if (path === `/api/barns/${stable}/cameras/${cameraId}/training/reset` && route.request().method() === "POST") {
      return json({ cameraId, resetAt: "2027-01-01T14:00:00.000Z", learned: "No training changes on Foaling stall yet." });
    }
    if (path === `/api/barns/${stable}/watch-events/event-1/feedback` && route.request().method() === "POST") {
      const body = route.request().postDataJSON() as { label?: string; reason?: string };
      return json({
        eventId: "event-1",
        label: body.label ?? "real",
        reason: body.reason ?? null,
        note: null,
        cameraId,
        learned: "Less sensitive to restlessness 6:00 AM-6:30 AM on Foaling stall (chores).",
      });
    }
    if (path === `/api/barns/${stable}/watch-devices/pairing-code` && route.request().method() === "POST") {
      setup.paired = true;
      return json({ code: "AB12CD", expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() });
    }
    if (path === `/api/barns/${stable}/watch-devices`) {
      return json(setup.paired ? [{ id: "box-1", name: "Barn box", hwInfo: {}, pairedAt: "2027-01-01T03:00:00.000Z", lastSeenAt: "2027-01-01T03:01:00.000Z", online: true }] : []);
    }
    if (path === `/api/barns/${stable}/discovered-cameras`) {
      return json(setup.added ? [] : [{ id: "55555555-5555-4555-8555-555555555555", ip: "10.0.0.8", mac: "aa:bb:cc:dd:ee:ff", model: "New stall cam", manufacturer: "Reolink", rtspOk: true, onvifOk: true, needsCredentials: true, added: false, addedCameraId: null, seenAt: "2027-01-01T03:00:00.000Z" }]);
    }
    if (path === `/api/barns/${stable}/discovered-cameras/55555555-5555-4555-8555-555555555555/add` && route.request().method() === "POST") {
      setup.added = true;
      return json({ ok: true });
    }
    const monitoringMatch = path.match(new RegExp(`^/api/barns/${stable}/cameras/([^/]+)/monitoring$`));
    if (monitoringMatch) {
      if (route.request().method() === "PUT") {
        const body = route.request().postDataJSON();
        monitoringPuts.push(body);
        return json(body);
      }
      if (opts.monitoringDelay) await opts.monitoringDelay;
      if (opts.monitoringControl?.fail) return json({ error: "Camera settings could not be loaded." }, 500);
      return json({
        mode: (opts.foalingIds ?? [cameraId]).includes(monitoringMatch[1] ?? "") ? "foaling" : "watch",
        sensitivity: (opts.foalingIds ?? [cameraId]).includes(monitoringMatch[1] ?? "") ? "high" : "med",
        threshold: 0.65,
        timezone: "America/Denver",
        schedule: "always",
        zones: [],
        recipients: null,
      });
    }
    const ackMatch = path.match(new RegExp(`^/api/barns/${stable}/watch-events/([^/]+)/ack$`));
    if (ackMatch && route.request().method() === "POST") {
      const raw = route.request().postData();
      ackPosts.push({ path, body: raw ? route.request().postDataJSON() : {} });
      const eventId = ackMatch[1] ?? "";
      const event = liveEvents.find((row) => row.id === eventId);
      if (event) {
        event.acknowledged = true;
        event.acknowledgedBy = member.displayName;
      }
      return json({ acknowledged: true, eventId, via: "app", already: false });
    }
    if (path.startsWith("/api/public/barn-watch/invites/")) {
      return json({ barnName: "Supreme Q Racing", inviterName: "Ada Owner", status: "pending" });
    }
    if (path.startsWith("/api/barns/watch-invites/") && path.endsWith("/accept")) {
      return json({ barnId: stable, livePath: `/barn-watch/${stable}`, access: "viewer" });
    }
    const tokenMatch = path.match(new RegExp(`^/api/barns/${stable}/cameras/([^/]+)/token$`));
    if (tokenMatch) {
      const token = `tok-${tokens.length + 1}`;
      tokens.push(token);
      const id = tokenMatch[1] ?? cameraId;
      return json({
        token,
        expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
        playbackPath: `/api/barns/${stable}/cameras/${id}/hls/index.m3u8?t=${token}`,
      });
    }
    const hlsMatch = path.match(new RegExp(`^/api/barns/${stable}/cameras/([^/]+)/hls/`));
    if (hlsMatch) {
      hlsHits.push({ id: hlsMatch[1] ?? "", quality: path.includes("/hls/main/") ? "main" : "sub", path, search: url.search });
      if (opts.hlsGate?.hold) await opts.hlsGate.hold;
      if (opts.hlsStatus && opts.hlsStatus !== 200) return route.fulfill({ status: opts.hlsStatus, body: "bad gateway" });
      const name = path.split("/").pop() || "index.m3u8";
      if (opts.hlsLiveLoop && (name === "stream.m3u8" || name.endsWith(".m4s"))) {
        if (name === "stream.m3u8") {
          const seq = Math.floor(Date.now() / 1000);
          const lines = ["#EXTM3U", "#EXT-X-VERSION:7", "#EXT-X-TARGETDURATION:1", `#EXT-X-MEDIA-SEQUENCE:${seq}`, '#EXT-X-MAP:URI="init.mp4"'];
          for (let i = 0; i < 3; i += 1) {
            lines.push("#EXTINF:1.000000,", `seg${(seq + i) % 3}.m4s`);
          }
          return route.fulfill({ status: 200, contentType: "application/vnd.apple.mpegurl", body: `${lines.join("\n")}\n` });
        }
        const index = Number((name.match(/seg(\d+)/) ?? [])[1] ?? 0) % 3;
        return route.fulfill({ status: 200, contentType: "video/mp4", body: readFileSync(join(fixtureDir, `seg${index}.m4s`)) });
      }
      const file = join(fixtureDir, name === "index.m3u8" ? "master.m3u8" : name);
      const body = readFileSync(file);
      const type = name.endsWith(".m3u8")
        ? "application/vnd.apple.mpegurl"
        : name.endsWith(".mp4") || name.endsWith(".m4s")
          ? "video/mp4"
          : "video/mp2t";
      return route.fulfill({ status: 200, contentType: type, body });
    }
    if (path.match(new RegExp(`^/api/barns/${stable}/cameras/([^/]+)/snapshot\\.jpg$`))) {
      snapshots.push(path);
      return route.fulfill({ status: 200, contentType: "image/jpeg", body: readFileSync(join(fixtureDir, "snapshot.jpg")) });
    }
    if (path.startsWith("/api/barn-watch/")) {
      if (opts.viewerDenied) {
        return json({ error: "Only this barn's owner, managers, and members can do that.", code: "barn_watch_staff_only" }, 403);
      }
      if (!opts.alertControls) return json({ error: "Route not found.", code: "route_not_found" }, 404);
      const pauseMatch = path.match(new RegExp(`^/api/barn-watch/${stable}/cameras/([^/]+)/pause$`));
      if (pauseMatch) {
        const id = pauseMatch[1] ?? cameraId;
        const method = route.request().method();
        if (method === "GET") {
          const pause = pauseState.get(id);
          return json({ cameraId: id, pausedUntil: pause?.pausedUntil ?? opts.camerasPausedUntil ?? null, pausedBy: pause?.pausedBy ?? null });
        }
        if (method === "POST") {
          const body = route.request().postDataJSON() as { minutes?: number };
          actionPosts.push({ path, body });
          const minutes = body.minutes === 15 || body.minutes === 60 ? body.minutes : 30;
          const pausedUntil = new Date(Date.now() + minutes * 60_000).toISOString();
          pauseState.set(id, { pausedUntil, pausedBy: member.id });
          return json({ cameraId: id, pausedUntil, pausedBy: member.id, minutes });
        }
        if (method === "DELETE") {
          actionPosts.push({ path, body: null });
          pauseState.set(id, { pausedUntil: null, pausedBy: null });
          return json({ cameraId: id, pausedUntil: null, pausedBy: null });
        }
      }
      const actionMatch = path.match(new RegExp(`^/api/barn-watch/${stable}/alerts/([^/]+)/action$`));
      if (actionMatch && route.request().method() === "POST") {
        const eventId = actionMatch[1] ?? "";
        const body = route.request().postDataJSON() as { action?: string; pauseMinutes?: number; reason?: string; note?: string };
        actionPosts.push({ path, body });
        const event = liveEvents.find((row) => row.id === eventId) ?? { id: eventId, cameraId, type: "restless", cameraName: "Foaling stall" };
        const action = body.action === "cleaning" || body.action === "normal" || body.action === "real" || body.action === "false_alarm" ? body.action : "real";
        event.acknowledged = true;
        event.acknowledgedBy = member.displayName;
        event.action = action;
        let pausedUntil: string | null = null;
        let quietUntil: string | null = null;
        if (action === "cleaning") {
          const minutes = body.pauseMinutes === 15 || body.pauseMinutes === 60 ? body.pauseMinutes : 30;
          pausedUntil = new Date(Date.now() + minutes * 60_000).toISOString();
          pauseState.set(String(event.cameraId ?? cameraId), { pausedUntil, pausedBy: member.id });
        }
        if (action === "normal" || action === "false_alarm") quietUntil = new Date(Date.now() + 60 * 60_000).toISOString();
        if (action === "false_alarm") {
          event.feedback = "false_alarm";
          event.feedbackReason = body.reason ?? "";
        }
        const note = typeof body.note === "string" ? body.note.trim() : "";
        if (note.length > 500) {
          return json({
            error: "Note must be 500 characters or fewer.",
            code: "barn_watch_alert_note_invalid",
            ...(action === "false_alarm" ? { alias: "barn_watch_false_alarm_note_invalid" } : {}),
          }, 400);
        }
        if (note) event.feedbackNote = note;
        event.feedbackAction = action;
        event.feedbackBy = member.id;
        event.feedbackAt = new Date().toISOString();
        event.actionBy = member.displayName;
        event.actionAt = event.feedbackAt;
        const severity = String(event.severity ?? "").toLowerCase();
        const critical = severity === "critical" || severity === "high" || ["down_long", "foaling", "foaling_suspected", "mare_down_prolonged"].includes(String(event.type ?? ""));
        if (action === "false_alarm" && critical) quietUntil = null;
        return json({
          eventId,
          cameraId: event.cameraId ?? cameraId,
          type: event.type ?? "restless",
          action,
          actionBy: member.id,
          actionAt: new Date().toISOString(),
          acknowledged: true,
          pausedUntil,
          pausedBy: pausedUntil ? member.id : null,
          quietUntil,
          quietTapCount: action === "normal" || (action === "false_alarm" && !critical) ? 1 : 0,
          reason: action === "false_alarm" ? body.reason ?? null : null,
          note: note || null,
          feedbackReason: action === "false_alarm" ? body.reason ?? null : null,
          feedbackNote: note || null,
          feedbackAction: action,
          feedbackBy: member.id,
          feedbackAt: event.feedbackAt,
        });
      }
      if (path === `/api/barn-watch/${stable}/alerts/clear-all` && route.request().method() === "POST") {
        const body = (route.request().postDataJSON() ?? {}) as { cameraId?: string };
        actionPosts.push({ path, body });
        const cleared: string[] = [];
        const skippedCritical: string[] = [];
        for (const event of liveEvents) {
          if (event.acknowledged === true) continue;
          if (body.cameraId && event.cameraId !== body.cameraId) continue;
          const severity = String(event.severity ?? "").toLowerCase();
          const type = String(event.type ?? "");
          const critical =
            severity === "critical" ||
            severity === "high" ||
            type === "foaling" ||
            type === "foaling_suspected" ||
            type === "mare_down_prolonged" ||
            type === "down_long" ||
            type === "foal_watch_offline" ||
            type === "no_video" ||
            type === "offline" ||
            type === "test_alert";
          if (critical) skippedCritical.push(String(event.id));
          else {
            event.acknowledged = true;
            cleared.push(String(event.id));
          }
        }
        return json({ cleared, skippedCritical, cameraId: body.cameraId ?? null });
      }
      return json({ error: "Route not found.", code: "route_not_found" }, 404);
    }
    return json({});
  });
  return { tokens, hlsHits, snapshots, eventSnapshots, monitoringPuts, actionPosts, ackPosts, liveEvents, pauseState };
}

async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

async function inViewport(page: Page, locator: ReturnType<Page["locator"]>) {
  const box = await locator.boundingBox();
  const viewport = page.viewportSize();
  expect(box).toBeTruthy();
  expect(viewport).toBeTruthy();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual((viewport?.height ?? 0) + 1);
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual((viewport?.width ?? 0) + 1);
}

async function assertSheetScroll(page: Page, sheet: ReturnType<Page["getByTestId"]>, last: ReturnType<Page["locator"]>) {
  const close = sheet.getByRole("button", { name: "Close", exact: true });
  await expect(close).toBeVisible();
  await inViewport(page, close);
  const body = sheet.getByTestId("barn-watch-sheet-body");
  await body.evaluate((node) => {
    node.scrollTop = node.scrollHeight;
  });
  await expect(close).toBeVisible();
  await inViewport(page, close);
  await expect(last).toBeVisible();
  await inViewport(page, last);
  await expect(last).toBeEnabled();
}

for (const width of [390, 1440] as const) {
  test(`Barn Watch player mounts with a badge at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const mock = await mockBarnWatch(page);
    await page.goto("/workspace/barn-watch");
    await expect(page.getByRole("heading", { name: "Barn Watch" })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".bw-tile-open").filter({ hasText: "Foaling stall" })).toBeVisible();
    await expect(page.getByText("TEST FEED").first()).toBeVisible();
    await page.locator(".bw-tile-open").filter({ hasText: "Foaling stall" }).click();
    const player = page.getByTestId("barn-watch-player");
    await expect(player).toBeVisible();
    await expect.poll(() => mock.hlsHits.some((hit) => hit.path.endsWith("/index.m3u8"))).toBeTruthy();
    await expect.poll(() => mock.hlsHits.some((hit) => hit.path.endsWith("/hls/stream.m3u8") || hit.path.endsWith("/hls/main/stream.m3u8"))).toBeTruthy();
    expect(mock.hlsHits.every((hit) => hit.path.startsWith(`/api/barns/${stable}/cameras/`))).toBeTruthy();
    await expect(page.getByTestId("barn-watch-fullscreen").locator(".bw-badge", { hasText: "TEST FEED" })).toBeVisible();
    await expect(player).toHaveJSProperty("muted", true);
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `${ART}/barn-watch-${width}.png`, fullPage: true });
  });

  test(`Barn Watch fMP4 playback advances currentTime at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const mock = await mockBarnWatch(page);
    await page.goto(`/workspace/barn-watch/${cameraId}`);
    const player = page.getByTestId("barn-watch-player");
    await expect(player).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => mock.hlsHits.some((hit) => hit.path.endsWith("/index.m3u8"))).toBeTruthy();
    await expect.poll(() => mock.hlsHits.some((hit) => hit.path.endsWith("/init.mp4") || hit.path.endsWith(".m4s"))).toBeTruthy();
    expect(mock.hlsHits.every((hit) => hit.search.includes("t="))).toBeTruthy();
    await expect.poll(async () => player.evaluate((element: HTMLVideoElement) => element.currentTime), { timeout: 15_000 }).toBeGreaterThan(0.2);
    await expect(page.getByText("Connecting to the camera…")).toHaveCount(0);
  });

  test(`Barn Watch reconnects on HLS 502 at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockBarnWatch(page, { hlsStatus: 502 });
    await page.goto(`/workspace/barn-watch/${cameraId}`);
    await expect(page.getByTestId("barn-watch-player")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Reconnecting…")).toBeVisible({ timeout: 25_000 });
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `${ART}/barn-watch-offline-${width}.png`, fullPage: true });
  });
}

test("Barn Watch stays hidden when the feature flag is off", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mockBarnWatch(page, { barnWatch: false });
  await page.goto("/dashboard");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Barn office" })).toBeVisible({ timeout: 20_000 });
  await expect(nav.getByRole("link", { name: "Barn Watch" })).toHaveCount(0);
  await page.goto("/workspace/barn-watch");
  await expect(page.getByText("Barn Watch isn't available for this barn.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("barn-watch-grid")).toHaveCount(0);
});

test("Barn Watch stays hidden when the cameras endpoint is off", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mockBarnWatch(page, { camerasStatus: 404 });
  await page.goto("/dashboard");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Barn office" })).toBeVisible({ timeout: 20_000 });
  await expect(nav.getByRole("link", { name: "Barn Watch" })).toHaveCount(0);
});

test("Barn Watch nav appears when cameras return 200", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mockBarnWatch(page);
  await page.goto("/dashboard");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Barn Watch" })).toBeVisible({ timeout: 20_000 });
});

for (const width of [390, 1440] as const) {
  test(`Who can watch and Alerts render at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockBarnWatch(page);
    await page.goto("/workspace/barn-watch");
    await expect(page.getByRole("tab", { name: "Cameras" })).toBeVisible({ timeout: 20_000 });
    await page.getByRole("tab", { name: "Alerts" }).click();
    await expect(page.getByRole("heading", { name: "Alerts" })).toBeVisible();
    await expect(page.getByText("Text, email, and phone call alerts need the barn's messaging set up.")).toBeVisible();
    await expect(page.getByLabel("Phone call")).toBeVisible();
    await page.getByRole("tab", { name: "People" }).click();
    await expect(page.getByRole("heading", { name: "Who can watch" })).toBeVisible();
    await expect(page.locator(".bw-people").getByText("Sam Watcher")).toBeVisible();
    await expect(page.getByText("pat@example.test")).toBeVisible();
    await expect(page.getByRole("heading", { name: "On-call order" })).toBeVisible();
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("Enter an email or a phone number.")).toBeVisible();
    await page.getByRole("textbox", { name: "Email" }).fill("new@example.test");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("Text and email aren't set up for this barn. Copy the link and send it yourself.")).toBeVisible();
    await expect(page.getByLabel("Invite link")).toHaveValue(/barn-watch\/invite\/inviteTok2/);
    await page.getByRole("tab", { name: "Alerts" }).click();
    await page.getByRole("checkbox", { name: "Text" }).check();
    await page.getByRole("checkbox", { name: "Phone call" }).check();
    await page.getByRole("tab", { name: "People" }).click();
    await page.getByRole("button", { name: "Down" }).first().click();
    await expect(page.locator(".bw-oncall li").first()).toContainText("Riley Night");
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `${ART}/barn-watch-share-${width}.png`, fullPage: true });
  });

  test(`foaling alarm banner can be acknowledged at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockBarnWatch(page, { alarm: true });
    await page.goto("/workspace/barn-watch");
    await expect(page.getByRole("button", { name: "1 alarm" })).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "1 alarm" }).click();
    await expect(page.getByRole("heading", { name: "Foaling · Foaling stall" })).toBeVisible();
    await expect(page.getByText("Foaling alarm")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "I've got it" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Cleaning" })).toHaveCount(0);
    await page.screenshot({ path: `${ART}/barn-watch-alarm-${width}.png`, fullPage: true });
    const alarmBar = page.getByRole("button", { name: "1 alarm" });
    if ((await alarmBar.getAttribute("aria-expanded")) !== "true") await alarmBar.click();
    await page.getByRole("button", { name: "I've got it" }).click();
    await expect(page.getByRole("button", { name: "1 alarm" })).toHaveCount(0);
    await noHorizontalOverflow(page);
  });

  test(`Barn Watch invite landing asks signed-out visitors to join at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.route("**/api/**", async (route: Route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/auth/session" || path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "signed out" } });
      if (path.startsWith("/api/public/barn-watch/invites/")) {
        return route.fulfill({ json: { barnName: "Supreme Q Racing", inviterName: "Ada Owner", status: "pending" } });
      }
      return route.fulfill({ json: {} });
    });
    await page.goto("/barn-watch/invite/inviteTok1");
    await expect(page.getByRole("heading", { name: "You've been invited to watch Supreme Q Racing live on Stayblz" })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByRole("link", { name: "Sign up" })).toHaveAttribute("href", /\/signup\?returnTo=/);
    await expect(page.getByRole("link", { name: "Log in" })).toHaveAttribute("href", /\/login\?returnTo=/);
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `${ART}/barn-watch-invite-${width}.png`, fullPage: true });
  });
}

for (const width of [390, 1440] as const) {
  test(`Barn Watch grid of 12 cameras streams only visible tiles at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const rows = manyCameras(12);
    const mock = await mockBarnWatch(page, { camerasBody: rows });
    await page.goto("/workspace/barn-watch");
    await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "4", exact: true }).click();
    await expect(page.getByTestId("barn-watch-grid")).toHaveAttribute("data-layout", "4");
    await expect(page.locator(".bw-tile")).toHaveCount(4);
    await expect(page.locator(".bw-tile-open").filter({ hasText: "Foaling stall" })).toBeVisible();
    await expect.poll(() => page.locator('.bw-tile[data-live="true"]').count()).toBeGreaterThan(0);
    expect(await page.locator('.bw-tile[data-live="true"]').count()).toBeLessThanOrEqual(4);
    expect(await page.locator(".bw-tile").count()).toBeLessThan(rows.length);
    expect(mock.hlsHits.some((hit) => hit.quality === "sub")).toBeTruthy();
    expect(mock.hlsHits.every((hit) => hit.quality === "sub")).toBeTruthy();
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `${ART}/barn-watch-grid-${width}.png`, fullPage: true });

    await page.locator(".bw-tile-open").filter({ hasText: "Foaling stall" }).click();
    await expect(page.getByTestId("barn-watch-fullscreen")).toBeVisible();
    await expect(page.getByTestId("barn-watch-player")).toBeVisible();
    await expect.poll(() => mock.hlsHits.some((hit) => hit.quality === "main")).toBeTruthy();
    await page.getByRole("button", { name: "Next camera" }).click();
    await expect(page.getByTestId("barn-watch-fullscreen").getByRole("heading", { name: "Stall 2" }).first()).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-full-${width}.png` });
    const fullSettings = page.getByTestId("barn-watch-fullscreen").getByRole("button", { name: "Settings for Stall 2" });
    await expect(fullSettings).toBeVisible();
    await expect(fullSettings).toHaveAttribute("title", "Settings");
    await page.getByRole("button", { name: "All cameras" }).click();
    await expect(page.getByTestId("barn-watch-grid")).toBeVisible();

    await page.getByRole("button", { name: "Thumbnails" }).click();
    await expect(page.locator(".bw-tile .bw-preview").filter({ hasText: "No snapshot" }).first()).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-thumbs-${width}.png`, fullPage: true });
  });
}

for (const width of [390, 1440] as const) {
  test(`camera monitoring settings and alert history work at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockBarnWatch(page, { history: true });
    await page.goto("/workspace/barn-watch");
    await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".bw-mode.is-foaling")).toHaveText("Foaling");
    const tileSettings = page.getByRole("button", { name: "Settings for Foaling stall" });
    await expect(tileSettings).toBeVisible();
    await expect(tileSettings).toHaveAttribute("title", "Settings");
    await tileSettings.click();
    await expect(page.getByTestId("barn-watch-settings")).toBeVisible();
    const settings = page.getByTestId("barn-watch-settings");
    await expect(settings.getByRole("button", { name: /Just watch/ })).toBeVisible();
    await expect(settings.getByRole("button", { name: /Foaling/ })).toBeVisible();
    await expect(settings.getByRole("button", { name: /Security/ })).toBeVisible();
    await expect(settings.getByRole("button", { name: /Vet high alert/ })).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-settings-top-${width}.png` });
    await settings.getByRole("button", { name: /Security/ }).click();
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByTestId("barn-watch-settings")).toHaveCount(0);
    await expect(page.locator(".bw-mode.is-security")).toHaveText("Security");

    await page.getByRole("button", { name: "History" }).click();
    await expect(page.getByTestId("barn-watch-history")).toBeVisible();
    await expect(page.getByText("Only repeated barn-chore false alarms")).toBeVisible();
    await expect(page.getByText("What Barn Watch learned")).toBeVisible();
    await expect(page.getByText("Jan 1, 6:12 AM")).toBeVisible();
    await expect(page.getByText("Warning")).toBeVisible();
    await expect(page.getByRole("img", { name: /Snapshot for/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Enlarge snapshot for Foaling stall" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Real" })).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-history-${width}.png` });
    await page.getByRole("button", { name: "Enlarge snapshot for Foaling stall" }).click();
    const viewer = page.getByTestId("barn-watch-snapshot-viewer");
    await expect(viewer).toBeVisible();
    await expect(viewer.getByText("Foaling stall")).toBeVisible();
    await expect(viewer.getByText("Jan 1, 6:12 AM")).toBeVisible();
    await expect(viewer.getByRole("img", { name: /Snapshot for/ })).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-snapshot-viewer-${width}.png` });
    await viewer.getByRole("button", { name: "Close", exact: true }).click();
    await expect(viewer).toHaveCount(0);
    await expect(page.getByTestId("barn-watch-history")).toBeVisible();
    await page.getByRole("button", { name: "False alarm" }).click();
    await expect(page.getByRole("button", { name: "Barn chores / turnout / walker" })).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-alert-card-${width}.png` });
    await page.getByRole("button", { name: "Barn chores / turnout / walker" }).click();
    await expect(page.getByText("Marked false: barn chores")).toBeVisible();
    await noHorizontalOverflow(page);
  });
}

for (const width of [390, 1440] as const) {
  test(`Set up Barn Watch walks through gear, plug-in, pair, and add at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockBarnWatch(page, { empty: true });
    await page.goto("/workspace/barn-watch");
    await expect(page.getByTestId("barn-watch-setup")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "Get the gear" })).toBeVisible();
    await expect(page.locator('a[href*="amazon.com/dp/B07K74GWX5"]')).toBeVisible();
    await expect(page.getByTestId("barn-watch-kit-box")).toBeVisible();
    await expect(page.getByTestId("barn-watch-kit-box").getByText("Barn box", { exact: true })).toBeVisible();
    await expect(page.getByTestId("barn-watch-kit-box").getByRole("heading", { name: /Beelink/ })).toBeVisible();
    await expect(page.getByTestId("barn-watch-kit-total")).toBeVisible();
    await expect(page.getByText("Prices as of Dec 31, 2026, may change").first()).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-setup-gear-${width}.png` });
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByTestId("barn-watch-setup-plug")).toBeVisible();
    await expect(page.getByText("Plug each camera into the PoE switch.")).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-setup-plug-${width}.png` });
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("button", { name: "Get code" }).click();
    await expect(page.getByTestId("barn-watch-pair-code")).toHaveText("AB12CD");
    await expect(page.getByText(/Code expires in \d+:\d{2}/)).toBeVisible();
    await expect(page.getByText("Barn box online")).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: `${ART}/barn-watch-setup-pair-${width}.png` });
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByTestId("barn-watch-setup-add")).toBeVisible();
    await page.getByLabel("Camera password").fill("secret");
    await page.screenshot({ path: `${ART}/barn-watch-setup-add-${width}.png` });
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByText("No new cameras found yet. You can finish and add them later.")).toBeVisible();
    await noHorizontalOverflow(page);
  });
}

for (const width of [390, 1440] as const) {
  test(`Barn Watch sheets scroll and keep close in view at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockBarnWatch(page, { history: true });
    await page.goto("/workspace/barn-watch");
    await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });

    await page.getByRole("button", { name: "Settings for Foaling stall" }).click();
    const settings = page.getByTestId("barn-watch-settings");
    await expect(settings).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-settings-top-${width}.png` });
    const zone = settings.getByTestId("barn-watch-zone-editor");
    await zone.scrollIntoViewIfNeeded();
    const box = await zone.boundingBox();
    expect(box).toBeTruthy();
    for (const [dx, dy] of [
      [0.2, 0.2],
      [0.8, 0.2],
      [0.5, 0.8],
    ] as const) {
      await page.mouse.click(box!.x + box!.width * dx, box!.y + box!.height * dy);
    }
    const saveZone = settings.getByRole("button", { name: "Save zone" });
    await assertSheetScroll(page, settings, saveZone);
    await page.screenshot({ path: `${ART}/barn-watch-settings-bottom-${width}.png` });
    await saveZone.click();
    await settings.getByRole("button", { name: "Close", exact: true }).click();
    await expect(settings).toHaveCount(0);

    await page.getByRole("button", { name: "History" }).click();
    const history = page.getByTestId("barn-watch-history");
    await expect(history).toBeVisible();
    await assertSheetScroll(page, history, history.getByRole("button", { name: "False alarm" }));
    await history.getByRole("button", { name: "Close", exact: true }).click();
    await expect(history).toHaveCount(0);

    await page.locator(".bw-tile-open").filter({ hasText: "Foaling stall" }).click();
    const full = page.getByTestId("barn-watch-fullscreen");
    await expect(full).toBeVisible();
    await assertSheetScroll(page, full, full.getByRole("button", { name: "Next camera" }));
    await full.getByRole("button", { name: "Close", exact: true }).click();
    await expect(full).toHaveCount(0);
    await noHorizontalOverflow(page);
  });

  test(`setup wizard sheet keeps Next and Add in view at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockBarnWatch(page, { empty: true });
    await page.goto("/workspace/barn-watch");
    const setup = page.getByTestId("barn-watch-setup");
    await expect(setup).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "Who can watch" })).toHaveCount(0);
    await expect(setup.getByTestId("barn-watch-kit-box")).toBeVisible();
    await assertSheetScroll(page, setup, setup.getByRole("button", { name: "Next" }));
    await setup.getByRole("button", { name: "Next" }).click();
    await expect(page.getByTestId("barn-watch-setup-plug")).toBeVisible();
    await assertSheetScroll(page, setup, setup.getByRole("button", { name: "Next" }));
    await setup.getByRole("button", { name: "Next" }).click();
    await setup.getByRole("button", { name: "Get code" }).click();
    await expect(page.getByText("Barn box online")).toBeVisible({ timeout: 10_000 });
    await assertSheetScroll(page, setup, setup.getByRole("button", { name: "Next" }));
    await setup.getByRole("button", { name: "Next" }).click();
    await expect(page.getByTestId("barn-watch-setup-add")).toBeVisible();
    await page.getByLabel("Camera password").fill("secret");
    await assertSheetScroll(page, setup, setup.getByRole("button", { name: "Add", exact: true }));
    await setup.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByText("No new cameras found yet. You can finish and add them later.")).toBeVisible();
    await assertSheetScroll(page, setup, setup.getByRole("button", { name: "Done" }));
    await setup.getByRole("button", { name: "Close", exact: true }).click();
    await expect(setup).toHaveCount(0);
    await noHorizontalOverflow(page);
  });
}

test("camera cards and settings wait for saved monitoring and never write defaults on load", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  let release!: () => void;
  const monitoringDelay = new Promise<void>((resolve) => {
    release = resolve;
  });
  const mock = await mockBarnWatch(page, { monitoringDelay });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".bw-mode.is-loading")).toHaveText("Loading…");
  await expect(page.locator(".bw-mode.is-watch")).toHaveCount(0);
  await expect(page.locator(".bw-mode.is-foaling")).toHaveCount(0);
  await expect(page.getByText("Just watch")).toHaveCount(0);
  await page.screenshot({ path: `${ART}/barn-watch-settings-loading-card.png`, fullPage: true });

  await page.getByRole("button", { name: "Settings for Foaling stall" }).click();
  const settings = page.getByTestId("barn-watch-settings");
  await expect(settings).toBeVisible();
  await expect(settings.getByRole("status", { name: "Loading settings…" })).toBeVisible();
  await expect(settings.getByRole("button", { name: /Just watch/ })).toHaveCount(0);
  await expect(settings.getByText("Medium")).toHaveCount(0);
  await expect(settings.getByRole("button", { name: "Save settings" })).toBeDisabled();
  expect(mock.monitoringPuts).toEqual([]);
  await page.screenshot({ path: `${ART}/barn-watch-settings-loading-dialog.png` });

  release();
  await expect(page.locator(".bw-mode.is-foaling")).toHaveText("Foaling");
  await expect(settings.getByRole("button", { name: /Foaling/ })).toHaveAttribute("aria-pressed", "true");
  await expect(settings.getByText("High", { exact: true })).toBeVisible();
  await expect(settings.getByRole("button", { name: "Save settings" })).toBeEnabled();
  await settings.getByRole("button", { name: "Close", exact: true }).click();
  await expect(settings).toHaveCount(0);
  expect(mock.monitoringPuts).toEqual([]);
});

test("failed camera monitoring load shows retry and never falls back to defaults", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const monitoringControl = { fail: true };
  const mock = await mockBarnWatch(page, { monitoringControl });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".bw-mode.is-error")).toHaveText("Couldn't load");
  await expect(page.locator(".bw-mode.is-watch")).toHaveCount(0);
  await expect(page.getByText("Just watch")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await page.screenshot({ path: `${ART}/barn-watch-settings-error-card.png`, fullPage: true });

  await page.getByRole("button", { name: "Settings for Foaling stall" }).click();
  const settings = page.getByTestId("barn-watch-settings");
  await expect(settings.getByRole("alert")).toBeVisible();
  await expect(settings.getByRole("button", { name: /Just watch/ })).toHaveCount(0);
  await expect(settings.getByText("Medium")).toHaveCount(0);
  await expect(settings.getByRole("button", { name: "Save settings" })).toBeDisabled();
  expect(mock.monitoringPuts).toEqual([]);
  await page.screenshot({ path: `${ART}/barn-watch-settings-error-dialog.png` });

  monitoringControl.fail = false;
  await settings.getByRole("button", { name: "Try again" }).click();
  await expect(settings.getByRole("button", { name: /Foaling/ })).toHaveAttribute("aria-pressed", "true");
  await expect(settings.getByText("High", { exact: true })).toBeVisible();
  await expect(settings.getByRole("button", { name: "Save settings" })).toBeEnabled();
  await settings.getByRole("button", { name: "Close", exact: true }).click();

  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".bw-mode.is-foaling")).toHaveText("Foaling");
  expect(mock.monitoringPuts).toEqual([]);
});

test("a stalled live feed reuses its token, recovers, and hides LIVE while frozen", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  const gate = { hold: null as Promise<void> | null };
  const mock = await mockBarnWatch(page, {
    camerasBody: [cameraRow(cameraId, "Foaling stall", true)],
    hlsGate: gate,
    hlsLiveLoop: true,
  });
  await page.goto(`/workspace/barn-watch/${cameraId}`);
  const player = page.getByTestId("barn-watch-player");
  const badge = page.getByTestId("barn-watch-player-badge");
  await expect(player).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => player.evaluate((element: HTMLVideoElement) => element.currentTime), { timeout: 20_000 }).toBeGreaterThan(0.2);
  await expect(badge).toHaveText("LIVE", { timeout: 10_000 });
  await page.screenshot({ path: `${ART}/barn-watch-live-badge.png` });
  const tokensBeforeStall = mock.tokens.length;
  expect(tokensBeforeStall).toBeGreaterThan(0);

  let releaseHold!: () => void;
  gate.hold = new Promise<void>((resolve) => {
    releaseHold = resolve;
  });
  await expect(badge).not.toHaveText("LIVE", { timeout: 20_000 });
  await expect(page.locator(".bw-status-chip")).toHaveText("Buffering…", { timeout: 10_000 });
  await expect(page.locator(".bw-overlay")).toHaveCount(0);
  await page.screenshot({ path: `${ART}/barn-watch-stalled-reconnecting.png` });
  expect(mock.tokens.length).toBe(tokensBeforeStall);

  releaseHold();
  gate.hold = null;
  await expect.poll(async () => player.evaluate((element: HTMLVideoElement) => element.currentTime), { timeout: 30_000 }).toBeGreaterThan(0.2);
  await expect(badge).toHaveText("LIVE", { timeout: 25_000 });
  expect(mock.tokens.length).toBe(tokensBeforeStall);
  await expect(page.getByText("Connecting to the camera…")).toHaveCount(0);
  await page.screenshot({ path: `${ART}/barn-watch-stall-recovered.png` });
});

test("signed-in invite continues to the Barn Watch live view", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mockBarnWatch(page);
  await page.goto("/barn-watch/invite/inviteTok1");
  await expect(page.getByRole("heading", { name: "Barn Watch" })).toBeVisible({ timeout: 20_000 });
  await expect(page).toHaveURL(new RegExp(`/workspace/barn-watch\\?barn=${stable}`));
});

function alertClock(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Denver" });
}

const stall2 = "dddddddd-dddd-4ddd-8ddd-000000000002";
const restlessId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1";
const downId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2";
const offlineId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee3";

function controlCameras() {
  return [cameraRow(cameraId, "Stall 1"), cameraRow(stall2, "Stall 2")];
}

for (const width of [360, 390] as const) {
  test(`alert actions, labels, pause, and clear-all work at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const quietUntilHint = Date.now();
    const mock = await mockBarnWatch(page, {
      alertControls: true,
      camerasBody: controlCameras(),
      alertEvents: [
        {
          id: restlessId,
          cameraId,
          cameraName: "Stall 1",
          type: "restless",
          severity: "warning",
          createdAt: "2027-01-01T20:05:00.000Z",
          at: "2027-01-01T20:05:00.000Z",
          rollupCount: 3,
          rollupSince: "2027-01-01T20:05:00.000Z",
        },
        {
          id: downId,
          cameraId: stall2,
          cameraName: "Stall 2",
          type: "down_long",
          severity: "critical",
          createdAt: "2027-01-01T20:06:00.000Z",
        },
      ],
    });
    await page.goto("/workspace/barn-watch");
    await expect(page.getByRole("button", { name: "2 alarms" })).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "2 alarms" }).click();
    await expect(page.getByRole("heading", { name: "Stall 1 · Restless" })).toBeVisible();
    await expect(page.getByText("Foaling alarm")).toHaveCount(0);
    await expect(page.getByText(`x 3 since ${alertClock("2027-01-01T20:05:00.000Z")}`)).toBeVisible();
    await expect(page.getByRole("button", { name: "False alarm for Stall 1" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Down a long time · Stall 2" })).toBeVisible();
    await expect(page.getByRole("button", { name: "False alarm for Stall 2" })).toBeVisible();
    await expect(page.getByRole("button", { name: "It's real for Stall 2" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Cleaning for Stall 2" })).toBeVisible();
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `${ART}/barn-watch-alert-controls-${width}.png`, fullPage: true });

    await page.getByRole("button", { name: "Clear all non-serious alerts", exact: true }).click();
    await expect(page.getByText("1 cleared, 1 serious alert still needs you")).toBeVisible();
    await expect(page.getByRole("button", { name: "1 alarm" })).toBeVisible();
    if ((await page.getByRole("button", { name: "1 alarm" }).getAttribute("aria-expanded")) !== "true") {
      await page.getByRole("button", { name: "1 alarm" }).click();
    }
    await expect(page.getByRole("heading", { name: "Down a long time · Stall 2" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Cleaning for Stall 1" })).toHaveCount(0);
    await page.screenshot({ path: `${ART}/barn-watch-alert-clear-${width}.png`, fullPage: true });

    await page.getByRole("button", { name: "Cleaning for Stall 2" }).click();
    await expect(page.getByRole("button", { name: "30 minutes, default" })).toBeVisible();
    await page.getByRole("button", { name: "30 minutes, default" }).click();
    await expect(page.getByText(/Stall 2 paused until /)).toBeVisible();
    expect(mock.actionPosts.some((row) => (row.body as { action?: string; pauseMinutes?: number })?.action === "cleaning")).toBeTruthy();
    await expect(page.getByText(/Cleaning: alerts paused until /)).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-alert-cleaning-${width}.png`, fullPage: true });
    expect(quietUntilHint).toBeGreaterThan(0);
    await noHorizontalOverflow(page);
  });

  test(`real action acknowledges a critical alert at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const mock = await mockBarnWatch(page, {
      alertControls: true,
      camerasBody: controlCameras(),
      alertEvents: [{
        id: downId,
        cameraId: stall2,
        cameraName: "Stall 2",
        type: "down_long",
        severity: "critical",
        createdAt: "2027-01-01T20:06:00.000Z",
      }],
    });
    await page.goto("/workspace/barn-watch");
    await expect(page.getByRole("button", { name: "1 alarm" })).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "1 alarm" }).click();
    await expect(page.getByRole("button", { name: "It's real for Stall 2" })).toBeVisible();
    await expect(page.getByRole("button", { name: "False alarm for Stall 2" })).toBeVisible();
    await page.getByRole("button", { name: "It's real for Stall 2" }).click();
    await expect(page.getByText("Stall 2: you're on it")).toBeVisible();
    expect(mock.actionPosts.some((row) => (row.body as { action?: string })?.action === "real")).toBeTruthy();
    await noHorizontalOverflow(page);
  });

  test(`normal movement, tile pause and resume, history labels at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const mock = await mockBarnWatch(page, {
      alertControls: true,
      camerasBody: controlCameras(),
      alertEvents: [
        {
          id: restlessId,
          cameraId,
          cameraName: "Stall 1",
          type: "up_down",
          severity: "warning",
          createdAt: "2027-01-01T20:05:00.000Z",
          at: "2027-01-01T20:05:00.000Z",
        },
        {
          id: offlineId,
          cameraId: stall2,
          cameraName: "Stall 2",
          type: "no_video",
          severity: "critical",
          createdAt: "2027-01-01T19:00:00.000Z",
          acknowledged: true,
          suppressedReason: "paused",
        },
        {
          id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee4",
          cameraId,
          cameraName: "Stall 1",
          type: "restless",
          severity: "warning",
          createdAt: "2027-01-01T18:00:00.000Z",
          acknowledged: true,
          suppressedReason: "quieted",
        },
        {
          id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee5",
          cameraId,
          cameraName: "Stall 1",
          type: "restless",
          severity: "info",
          createdAt: "2027-01-01T18:10:00.000Z",
          acknowledged: true,
          suppressedReason: "rolled_up",
          rollupCount: 2,
          rollupSince: "2027-01-01T18:00:00.000Z",
        },
        {
          id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee6",
          cameraId,
          cameraName: "Stall 1",
          type: "restless",
          severity: "warning",
          createdAt: "2027-01-01T17:00:00.000Z",
          acknowledged: true,
          suppressedReason: "watch_mode",
        },
      ],
    });
    await page.goto("/workspace/barn-watch");
    await expect(page.getByRole("button", { name: "1 alarm" })).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "1 alarm" }).click();
    await expect(page.getByRole("heading", { name: "Stall 1 · Up and down" })).toBeVisible();
    await page.getByRole("button", { name: "False alarm for Stall 1" }).click();
    await page.getByRole("button", { name: "Horse is standing" }).click();
    await expect(page.getByText("Thanks, marked as false alarm · quiet for 1 hour")).toBeVisible();
    expect(mock.actionPosts.some((row) => (row.body as { action?: string })?.action === "false_alarm")).toBeTruthy();

    await page.getByRole("button", { name: "Pause alerts for Stall 1" }).click();
    await page.getByRole("group", { name: "Pause duration for Stall 1" }).getByRole("button", { name: "15 minutes" }).click();
    await expect(page.getByText(/Cleaning: alerts paused until /)).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-alert-pause-${width}.png`, fullPage: true });
    await page.getByRole("button", { name: "Resume now" }).click();
    await expect(page.getByText(/Cleaning: alerts paused until /)).toHaveCount(0);

    await page.getByRole("button", { name: "History" }).first().click();
    const history = page.getByTestId("barn-watch-history");
    await expect(history).toBeVisible();
    await expect(history.getByText("Quieted (normal movement)")).toBeVisible();
    await expect(history.getByText("Grouped with earlier alert")).toBeVisible();
    await expect(history.getByText("Just watch mode")).toBeVisible();
    await expect(history.getByText(`x 2 since ${alertClock("2027-01-01T18:00:00.000Z")}`)).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-alert-history-${width}.png` });
    await history.getByRole("button", { name: "Close", exact: true }).click();

    await page.locator(".bw-tile").filter({ hasText: "Stall 2" }).getByRole("button", { name: "History" }).click();
    await expect(page.getByTestId("barn-watch-history").getByText("Paused for cleaning")).toBeVisible();
    await expect(page.getByTestId("barn-watch-history").getByText("Camera stopped watching · Stall 2")).toBeVisible();
    await noHorizontalOverflow(page);
  });
}

test("a read-only viewer cannot clear, act, or add an alert note", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const mock = await mockBarnWatch(page, {
    camerasBody: controlCameras(),
    alertControls: true,
    viewerDenied: true,
    alertEvents: [{
      id: restlessId,
      cameraId,
      cameraName: "Stall 1",
      type: "restless",
      severity: "warning",
      createdAt: "2027-01-01T20:05:00.000Z",
    }],
  });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByRole("button", { name: "1 alarm" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "1 alarm" }).click();
  await expect(page.getByRole("heading", { name: "Stall 1 · Restless" })).toBeVisible();
  await expect(page.getByRole("button", { name: "I've got it" })).toBeVisible();
  await expect(page.getByRole("button", { name: "False alarm" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "It's real" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cleaning for Stall 1" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Clear all" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add note" })).toHaveCount(0);
  await page.getByRole("button", { name: "I've got it" }).click();
  await expect(page.getByRole("button", { name: "1 alarm" })).toHaveCount(0);
  expect(mock.actionPosts).toEqual([]);
  expect(mock.ackPosts).toHaveLength(1);
  expect(mock.ackPosts[0]?.body ?? {}).toEqual({});
});

test("alert controls stay hidden and I've got it remains when the new endpoints 404", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockBarnWatch(page, {
    camerasBody: controlCameras(),
    alertEvents: [{
      id: restlessId,
      cameraId,
      cameraName: "Stall 1",
      type: "restless",
      severity: "warning",
      createdAt: "2027-01-01T20:05:00.000Z",
    }],
  });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByRole("button", { name: "1 alarm" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "1 alarm" }).click();
  await expect(page.getByRole("heading", { name: "Stall 1 · Restless" })).toBeVisible();
  await expect(page.getByRole("button", { name: "I've got it" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cleaning for Stall 1" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Clear all" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pause alerts for Stall 1" })).toHaveCount(0);
  await page.screenshot({ path: `${ART}/barn-watch-alert-404-390.png`, fullPage: true });
  await page.getByRole("button", { name: "I've got it" }).click();
  await expect(page.getByRole("button", { name: "1 alarm" })).toHaveCount(0);
});

test("ten alerts collapse, group, and keep cameras above the alarm bar on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const events = Array.from({ length: 9 }, (_, index) => ({
    id: `eeeeeeee-eeee-4eee-8eee-eeeeeeeeee${String(index + 10).padStart(2, "0")}`,
    cameraId,
    cameraName: "Stall 1",
    type: "restless",
    severity: "warning",
    createdAt: "2027-01-01T20:05:00.000Z",
  }));
  events.push({
    id: downId,
    cameraId: stall2,
    cameraName: "Stall 2",
    type: "down_long",
    severity: "critical",
    createdAt: "2027-01-01T20:06:00.000Z",
  });
  await mockBarnWatch(page, {
    alertControls: true,
    camerasBody: [cameraRow(cameraId, "Stall 1", true), cameraRow(stall2, "Stall 2", true)],
    alertEvents: events,
  });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByRole("button", { name: "10 alarms" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("barn-watch-grid")).toBeVisible();
  const gridBox = await page.getByTestId("barn-watch-grid").boundingBox();
  const alarmBox = await page.getByTestId("barn-watch-alarms").boundingBox();
  expect(gridBox && alarmBox && gridBox.y < alarmBox.y).toBeTruthy();
  await expect(page.locator(".bw-tile").first()).toBeVisible();
  await page.screenshot({ path: `${ART}/barn-watch-ten-alerts-390.png`, fullPage: true });
  await page.setViewportSize({ width: 360, height: 844 });
  await expect(page.getByRole("button", { name: "10 alarms" })).toBeVisible();
  await page.screenshot({ path: `${ART}/barn-watch-ten-alerts-360.png`, fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "10 alarms" }).click();
  const panel = page.locator("#bw-alarm-panel");
  await expect(panel).toBeVisible();
  const panelBox = await panel.boundingBox();
  expect(panelBox && panelBox.height <= 844 * 0.4 + 2).toBeTruthy();
  const headings = panel.getByRole("heading");
  await expect(headings.first()).toHaveText("Down a long time · Stall 2");
  await expect(page.getByRole("heading", { name: "Stall 1 · Restless ×9" })).toBeVisible();
  await expect(page.getByRole("button", { name: "False alarm for Stall 2" })).toBeVisible();
  await page.screenshot({ path: `${ART}/barn-watch-ten-alerts-expanded-390.png` });
  await page.getByRole("button", { name: "False alarm for Stall 1" }).click();
  await page.getByRole("button", { name: "Horse is standing" }).click();
  await expect(page.getByText("Thanks, marked as false alarm · quiet for 1 hour")).toBeVisible();
  await noHorizontalOverflow(page);
});

test("off-screen live tiles stay idle and Foaling tiles start within the live cap", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 520 });
  const rows = manyCameras(8).map((row, index) => cameraRow(row.id, row.name, true));
  const foalingId = rows[7]!.id;
  await mockBarnWatch(page, { camerasBody: rows, foalingIds: [foalingId] });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "16", exact: true }).click();
  await expect(page.locator(".bw-tile")).toHaveCount(8);
  await expect.poll(() => page.locator('.bw-tile[data-offscreen="true"]').count()).toBeGreaterThan(0);
  const offscreen = page.locator('.bw-tile[data-offscreen="true"]').first();
  await expect(offscreen.getByText("Paused (off screen)")).toBeVisible();
  await expect(offscreen.getByText("Tap to view")).toBeVisible();
  await expect(offscreen.getByText("Reconnecting…")).toHaveCount(0);
  await expect(offscreen.getByText("Waiting")).toHaveCount(0);
  const foalingTile = page.locator(`.bw-tile[data-camera-id="${foalingId}"]`);
  await expect(foalingTile).toHaveAttribute("data-foaling", "true");
  await expect(foalingTile).toHaveAttribute("data-live", "true");
  await page.screenshot({ path: `${ART}/barn-watch-offscreen-390.png`, fullPage: true });
  await noHorizontalOverflow(page);
});

test("tile pills fit, thumbnails stay neutral, and idle tiles say Tap to view at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 520 });
  const rows = manyCameras(8).map((row) => ({
    ...cameraRow(row.id, row.name, true),
    hasSnapshot: true,
    snapshotPath: `/api/barns/${stable}/cameras/${row.id}/snapshot.jpg`,
  }));
  await mockBarnWatch(page, { camerasBody: rows, foalingIds: [rows[7]!.id] });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "16", exact: true }).click();
  await expect(page.locator(".bw-tile")).toHaveCount(8);
  await expect(page.locator(".bw-tile .bw-mode", { hasText: "Just watch" }).first()).toBeVisible();
  await expect.poll(() => page.locator('.bw-tile[data-offscreen="true"]').count()).toBeGreaterThan(0);
  const idle = page.locator('.bw-tile[data-offscreen="true"]').first();
  await expect(idle.getByText("Tap to view")).toBeVisible();
  await expect(idle.getByText("Waiting")).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  for (const tile of await page.locator(".bw-tile").all()) {
    const tileBox = await tile.boundingBox();
    const badgeBox = await tile.locator(".bw-badge").boundingBox();
    expect(tileBox && badgeBox).toBeTruthy();
    expect(badgeBox!.x + badgeBox!.width).toBeLessThanOrEqual(tileBox!.x + tileBox!.width + 1);
    expect(badgeBox!.x).toBeGreaterThanOrEqual(tileBox!.x - 1);
    const clipped = await tile.locator(".bw-badge").evaluate((node) => node.scrollWidth > node.clientWidth + 1);
    expect(clipped).toBe(false);
  }
  await page.screenshot({ path: `${ART}/barn-watch-tile-live-390.png` });

  await page.getByRole("button", { name: "Thumbnails" }).click();
  await expect(page.locator(".bw-tile .bw-badge", { hasText: "Reconnecting…" })).toHaveCount(0);
  await expect(page.locator(".bw-tile .bw-badge", { hasText: "Thumbnail" }).first()).toBeVisible();
  await expect(page.locator(".bw-tile-shot").first()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 520 });
  await expect(page.locator('.bw-tile[data-visible="false"]').first().locator(".bw-preview")).toHaveText("Tap to view");
  await expect(page.locator(".bw-tile").getByText("Waiting")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".bw-tile .bw-badge", { hasText: "Thumbnail" }).first()).toBeVisible();
  await page.screenshot({ path: `${ART}/barn-watch-tile-pills-390.png` });
  await noHorizontalOverflow(page);
});

test("horse not in view and during cleaning pause labels stay distinct from lying down", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockBarnWatch(page, {
    alertControls: true,
    camerasBody: controlCameras(),
    alertEvents: [
      {
        id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeee21",
        cameraId,
        cameraName: "Stall 1",
        type: "horse_not_visible",
        severity: "info",
        createdAt: "2027-01-01T20:05:00.000Z",
      },
      {
        id: downId,
        cameraId: stall2,
        cameraName: "Stall 2",
        type: "down_long",
        severity: "critical",
        title: "Stall 2: down_long during cleaning pause",
        createdAt: "2027-01-01T20:06:00.000Z",
      },
    ],
  });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByRole("button", { name: "2 alarms" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "2 alarms" }).click();
  await expect(page.getByRole("heading", { name: "Stall 1 · Horse not in view" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Horse not in view/ })).not.toContainText("Down");
  await expect(page.getByText(/lying down/i)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Down a long time · Stall 2 · during cleaning pause" })).toBeVisible();
  await expect(page.getByRole("button", { name: "False alarm for Stall 1" })).toBeVisible();
  await page.screenshot({ path: `${ART}/barn-watch-horse-not-in-view-390.png`, fullPage: true });
  await noHorizontalOverflow(page);
});

test("pause and action 400 codes show the backend wording", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockBarnWatch(page, {
    alertControls: true,
    camerasBody: controlCameras(),
    alertEvents: [{
      id: restlessId,
      cameraId,
      cameraName: "Stall 1",
      type: "restless",
      severity: "warning",
      createdAt: "2027-01-01T20:05:00.000Z",
    }],
  });
  await page.route("**/api/barn-watch/**/pause", async (route) => {
    if (route.request().method() === "POST") {
      return route.fulfill({ status: 400, json: { error: "Pause minutes must be 15, 30, or 60.", code: "barn_watch_pause_invalid" } });
    }
    return route.fallback();
  });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByRole("button", { name: "Pause alerts for Stall 1" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Pause alerts for Stall 1" }).click();
  await page.getByRole("group", { name: "Pause duration for Stall 1" }).getByRole("button", { name: "30 minutes, default" }).click();
  await expect(page.getByText("Pause minutes must be 15, 30, or 60.")).toBeVisible();
  await page.route("**/api/barn-watch/**/action", async (route) => {
    return route.fulfill({ status: 400, json: { error: "Choose cleaning, normal, or real.", code: "barn_watch_alert_action_invalid" } });
  });
  await page.getByRole("button", { name: "1 alarm" }).click();
  await page.getByRole("button", { name: "It's real for Stall 1" }).click();
  await expect(page.getByText("Choose cleaning, normal, or real.")).toBeVisible();
});

test("a stalling stream at 390px shows Buffering and does not rebuild before 20s", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const gate = { hold: null as Promise<void> | null };
  const mock = await mockBarnWatch(page, {
    camerasBody: [cameraRow(cameraId, "Foaling stall", true)],
    hlsGate: gate,
    hlsLiveLoop: true,
  });
  await page.goto("/workspace/barn-watch");
  const tile = page.locator(".bw-tile").first();
  const player = tile.getByTestId("barn-watch-tile-player");
  await expect(player).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => player.evaluate((element: HTMLVideoElement) => element.currentTime), { timeout: 20_000 }).toBeGreaterThan(0.2);
  const masterHitsBefore = mock.hlsHits.filter((hit) => hit.path.endsWith("/index.m3u8")).length;
  expect(masterHitsBefore).toBeGreaterThan(0);

  let releaseHold!: () => void;
  gate.hold = new Promise<void>((resolve) => {
    releaseHold = resolve;
  });
  const stalledAt = Date.now();
  await expect(tile.locator(".bw-badge")).toHaveText("LIVE");
  await expect(tile.locator(".bw-overlay")).toHaveCount(0);
  await expect.poll(async () => player.evaluate((element: HTMLVideoElement) => element.readyState)).toBeGreaterThanOrEqual(2);
  while (Date.now() - stalledAt < 4_500) {
    await page.waitForTimeout(250);
    await expect(tile.locator(".bw-badge")).toHaveText("LIVE");
    await expect(tile.locator(".bw-overlay")).toHaveCount(0);
    await expect(tile.getByText("Reconnecting…")).toHaveCount(0);
    expect(mock.hlsHits.filter((hit) => hit.path.endsWith("/index.m3u8")).length).toBe(masterHitsBefore);
  }
  await expect(tile.locator(".bw-status-chip")).toHaveText("Buffering…", { timeout: 4_000 });
  while (Date.now() - stalledAt < 8_000) {
    await page.waitForTimeout(250);
    await expect(tile.getByText("Reconnecting…")).toHaveCount(0);
    expect(mock.hlsHits.filter((hit) => hit.path.endsWith("/index.m3u8")).length).toBe(masterHitsBefore);
  }
  await page.screenshot({ path: `${ART}/barn-watch-stall-buffering-390.png` });
  releaseHold();
  gate.hold = null;
});

test("1s stalls every 2s keep LIVE with no overlay and no reload", async ({ page }) => {
  test.setTimeout(45_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const gate = { hold: null as Promise<void> | null };
  const mock = await mockBarnWatch(page, {
    camerasBody: [cameraRow(cameraId, "Foaling Stall 1", true)],
    hlsGate: gate,
    hlsLiveLoop: true,
  });
  await page.goto("/workspace/barn-watch");
  const tile = page.locator(".bw-tile").first();
  const player = tile.getByTestId("barn-watch-tile-player");
  await expect(player).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => player.evaluate((element: HTMLVideoElement) => element.currentTime), { timeout: 20_000 }).toBeGreaterThan(0.2);
  await expect(tile.locator(".bw-badge")).toHaveText("LIVE", { timeout: 10_000 });
  const masterHitsBefore = mock.hlsHits.filter((hit) => hit.path.endsWith("/index.m3u8")).length;

  for (let cycle = 0; cycle < 4; cycle += 1) {
    let releaseHold!: () => void;
    gate.hold = new Promise<void>((resolve) => {
      releaseHold = resolve;
    });
    await page.waitForTimeout(1_000);
    await expect(tile.locator(".bw-overlay")).toHaveCount(0);
    await expect(tile.locator(".bw-status-chip")).toHaveCount(0);
    await expect(tile.getByText("Reconnecting…")).toHaveCount(0);
    await expect(tile.locator(".bw-badge")).toHaveText("LIVE");
    expect(mock.hlsHits.filter((hit) => hit.path.endsWith("/index.m3u8")).length).toBe(masterHitsBefore);
    releaseHold();
    gate.hold = null;
    await page.waitForTimeout(1_000);
    await expect(tile.locator(".bw-badge")).toHaveText("LIVE");
    await expect(tile.locator(".bw-overlay")).toHaveCount(0);
  }
  expect(mock.hlsHits.filter((hit) => hit.path.endsWith("/index.m3u8")).length).toBe(masterHitsBefore);
  await page.screenshot({ path: `${ART}/barn-watch-short-stalls-390.png` });
});

async function badgeFitsTile(page: Page) {
  const overflows = await page.locator(".bw-tile").evaluateAll((tiles) =>
    tiles.map((tile) => {
      const badge = tile.querySelector(".bw-badge");
      const tileBox = tile.getBoundingClientRect();
      const badgeBox = badge?.getBoundingClientRect();
      return badgeBox ? badgeBox.right - tileBox.right : 0;
    }),
  );
  return Math.max(0, ...overflows);
}

for (const width of [375, 390, 430] as const) {
  for (const layout of ["4", "9"] as const) {
    test(`status badges stay inside ${layout}-up tiles at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      const gate = { hold: new Promise<void>(() => undefined) };
      await mockBarnWatch(page, {
        camerasBody: manyCameras(layout === "4" ? 4 : 9).map((camera) => ({ ...camera, status: "live", isTest: false })),
        hlsGate: gate,
      });
      await page.goto("/workspace/barn-watch");
      await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
      await page.getByRole("button", { name: layout, exact: true }).click();
      await expect(page.locator(".bw-tile .bw-badge").first()).toHaveText(/Reconnecting/i, { timeout: 20_000 });
      expect(await badgeFitsTile(page)).toBeLessThanOrEqual(1);
      await noHorizontalOverflow(page);
      await page.screenshot({ path: `${ART}/barn-watch-badges-${layout}up-${width}.png`, fullPage: true });
    });
  }
}

test("a steady Chromium stream stays LIVE and does not sit in Reconnecting", async ({ page }) => {
  test.setTimeout(45_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await mockBarnWatch(page, {
    camerasBody: [cameraRow(cameraId, "Foaling Stall 1", true)],
    hlsLiveLoop: true,
  });
  await page.goto("/workspace/barn-watch");
  const tile = page.locator(".bw-tile").first();
  const player = tile.getByTestId("barn-watch-tile-player");
  await expect(player).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => player.evaluate((element: HTMLVideoElement) => element.currentTime), { timeout: 20_000 }).toBeGreaterThan(0.2);
  await expect(tile.locator(".bw-badge")).toHaveText("LIVE", { timeout: 10_000 });
  const start = Date.now();
  while (Date.now() - start < 15_000) {
    await expect(tile.locator(".bw-badge")).toHaveText("LIVE");
    await expect(tile.getByText("Reconnecting…")).toHaveCount(0);
    const before = await player.evaluate((element: HTMLVideoElement) => element.currentTime);
    await page.waitForTimeout(1_000);
    await expect.poll(async () => player.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(before);
  }
});

test("returning from a hidden tab keeps the last frame and shows no reconnect cover", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockBarnWatch(page, {
    camerasBody: [cameraRow(cameraId, "Foaling Stall 1", true)],
    hlsLiveLoop: true,
  });
  await page.goto("/workspace/barn-watch");
  await page.getByRole("button", { name: "1", exact: true }).click();
  const tile = page.locator(".bw-tile").first();
  const player = tile.getByTestId("barn-watch-tile-player");
  await expect(player).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => player.evaluate((element: HTMLVideoElement) => element.currentTime), { timeout: 20_000 }).toBeGreaterThan(0.2);
  await expect(tile.locator(".bw-badge")).toHaveText("LIVE", { timeout: 10_000 });

  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(6_000);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("pageshow"));
  });
  await expect(tile.locator(".bw-overlay")).toHaveCount(0);
  await expect(page.locator(".bw-overlay")).toHaveCount(0);
  await expect(player).toBeVisible();
  await expect.poll(async () => player.evaluate((element: HTMLVideoElement) => element.readyState)).toBeGreaterThanOrEqual(2);
  await expect(tile.locator(".bw-badge")).toHaveText("LIVE", { timeout: 8_000 });
  await page.screenshot({ path: `${ART}/barn-watch-tab-return-390.png` });
});

test("false alarm sheet, snapshot, and past reason work at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockBarnWatch(page, {
    alertControls: true,
    camerasBody: controlCameras(),
    alertEvents: [
      {
        id: restlessId,
        cameraId,
        cameraName: "Stall 1",
        type: "restless",
        severity: "warning",
        createdAt: "2027-01-01T20:05:00.000Z",
        hasSnapshot: true,
        snapshotPath: `/api/barns/${stable}/watch-events/event-1/snapshot.jpg`,
        snapshotUrl: `/api/barns/${stable}/watch-events/event-1/snapshot.jpg`,
      },
      {
        id: downId,
        cameraId: stall2,
        cameraName: "Stall 2",
        type: "down_long",
        severity: "critical",
        createdAt: "2027-01-01T20:06:00.000Z",
        hasSnapshot: true,
        snapshotPath: `/api/barns/${stable}/watch-events/event-1/snapshot.jpg`,
      },
    ],
  });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByRole("button", { name: "2 alarms" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "2 alarms" }).click();
  await expect(page.getByRole("img", { name: /Snapshot for/ }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Enlarge snapshot for Stall 2" })).toBeVisible();
  const criticalActions = page.getByRole("group", { name: "Alert actions for Stall 2" }).getByRole("button");
  await expect(criticalActions.first()).toHaveText("False alarm");
  await page.getByRole("button", { name: "False alarm for Stall 2" }).click();
  await expect(page.getByRole("button", { name: "Horse is standing" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Normal movement for Stall 2" })).toHaveCount(0);
  await page.getByRole("button", { name: "Horse is standing" }).click();
  await expect(page.getByText("Thanks, marked as false alarm")).toBeVisible();
  await expect(page.getByText("quiet for 1 hour")).toHaveCount(0);
  const realButton = page.getByRole("button", { name: "It's real for Stall 1" });
  await realButton.evaluate((node) => node.scrollIntoView({ block: "center", inline: "nearest" }));
  const toast = page.locator(".bw-toast");
  const toastBox = await toast.boundingBox();
  const navBox = await page.getByRole("navigation").boundingBox();
  expect(toastBox && navBox).toBeTruthy();
  expect(toastBox!.y + toastBox!.height).toBeLessThanOrEqual(navBox!.y + 1);
  const toastFill = await toast.evaluate((node) => getComputedStyle(node).backgroundColor);
  expect(toastFill).not.toBe("rgba(0, 0, 0, 0)");
  expect(toastFill).not.toBe("transparent");
  for (const button of await page.locator(".bw-alert-btn").all()) {
    const box = await button.boundingBox();
    if (!box) continue;
    const overlaps = box.x < toastBox!.x + toastBox!.width && box.x + box.width > toastBox!.x && box.y < toastBox!.y + toastBox!.height && box.y + box.height > toastBox!.y;
    expect(overlaps).toBe(false);
  }
  await expect(realButton).toBeVisible();
  const clipped = await realButton.evaluate((node) => {
    const box = node.getBoundingClientRect();
    return box.height < 36 || box.bottom > window.innerHeight || box.top < 0;
  });
  expect(clipped).toBe(false);
  const realBox = await realButton.boundingBox();
  expect(realBox).toBeTruthy();
  expect(realBox!.height).toBeGreaterThan(36);
  expect(realBox!.y + realBox!.height).toBeLessThanOrEqual(toastBox!.y + 1);
  const alarmCard = await page.locator(".bw-alarm").first().boundingBox();
  const pageBox = await page.locator(".bw-page").boundingBox();
  expect(alarmCard && pageBox).toBeTruthy();
  expect(alarmCard!.width).toBeGreaterThan(pageBox!.width - 8);
  await page.screenshot({ path: `${ART}/barn-watch-false-alarm-390.png` });

  const stall2History = page.locator(".bw-tile").filter({ hasText: "Stall 2" }).getByRole("button", { name: "History" });
  await stall2History.scrollIntoViewIfNeeded();
  await stall2History.click();
  await expect(page.getByText("Marked false: horse standing")).toBeVisible();
  await page.screenshot({ path: `${ART}/barn-watch-false-alarm-history-390.png` });
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("switch", { name: "Dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "1 alarm" }).click();
  await page.screenshot({ path: `${ART}/barn-watch-false-alarm-390-dark.png` });
  await noHorizontalOverflow(page);
});

test("barn watch mobile polish keeps controls readable at 390px", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const gate = { hold: null as Promise<void> | null };
  await mockBarnWatch(page, {
    alarm: true,
    alertControls: true,
    hlsGate: gate,
    camerasBody: [cameraRow(cameraId, "Foaling Stall 2", true), cameraRow(stall2, "Stall 2", true)],
  });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
  const thumbs = page.getByRole("button", { name: "Thumbnails" });
  const layoutOne = page.getByRole("button", { name: "1", exact: true });
  const thumbsBox = await thumbs.boundingBox();
  const layoutBox = await layoutOne.boundingBox();
  expect(thumbsBox && layoutBox).toBeTruthy();
  expect(Math.abs(thumbsBox!.y - layoutBox!.y)).toBeLessThan(8);
  await layoutOne.click();
  const tile = page.locator(".bw-tile").first();
  const player = tile.getByTestId("barn-watch-tile-player");
  await expect(player).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => player.evaluate((element: HTMLVideoElement) => element.currentTime), { timeout: 20_000 }).toBeGreaterThan(0.2);

  const clear = page.getByRole("button", { name: "Clear all non-serious alerts", exact: true });
  await expect(clear).toBeVisible();
  await expect(clear).toHaveText("Clear");
  const clearBox = await clear.boundingBox();
  const alarmBox = await page.getByTestId("barn-watch-alarms").boundingBox();
  expect(clearBox && alarmBox).toBeTruthy();
  expect(clearBox!.x + clearBox!.width).toBeLessThanOrEqual(alarmBox!.x + alarmBox!.width + 1);
  const orb = page.locator(".ai-orb.ai-ask");
  await expect(orb).toBeVisible();
  const orbBox = await orb.boundingBox();
  expect(orbBox).toBeTruthy();
  const clearHitsOrb = clearBox!.x < orbBox!.x + orbBox!.width && clearBox!.x + clearBox!.width > orbBox!.x && clearBox!.y < orbBox!.y + orbBox!.height && clearBox!.y + clearBox!.height > orbBox!.y;
  expect(clearHitsOrb).toBe(false);
  const pageBox = await page.locator(".bw-page").boundingBox();
  const tileBoxWide = await tile.boundingBox();
  expect(pageBox && tileBoxWide).toBeTruthy();
  expect(tileBoxWide!.width).toBeGreaterThan(pageBox!.width - 8);
  expect(pageBox!.x).toBeLessThanOrEqual(20);
  expect(390 - (pageBox!.x + pageBox!.width)).toBeLessThanOrEqual(20);

  await expect(page.locator(".bw-tile")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Previous cameras" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "More cameras" })).toHaveCount(0);
  await expect(page.locator(".bw-tile-meta span").filter({ hasText: /^Foaling Stall 2$/ })).toBeVisible();
  await expect(page.locator(".bw-tile-meta span").filter({ hasText: /^Stall 2$/ })).toBeVisible();

  const nameBox = await tile.locator(".bw-tile-meta span").first().boundingBox();
  const badge = tile.locator(".bw-badge");
  const badgeBox = await badge.boundingBox();
  const modeBox = await tile.locator(".bw-mode").boundingBox();
  const tileBox = await tile.boundingBox();
  expect(nameBox && badgeBox && modeBox && tileBox).toBeTruthy();
  expect(nameBox!.y + nameBox!.height).toBeLessThanOrEqual(modeBox!.y + 1);
  expect(badgeBox!.y).toBeGreaterThanOrEqual(modeBox!.y - 1);
  expect(badgeBox!.x + badgeBox!.width).toBeLessThanOrEqual(tileBox!.x + tileBox!.width + 1);
  const badgeCase = await badge.evaluate((node) => getComputedStyle(node).textTransform);
  expect(badgeCase).toBe("none");
  expect(nameBox!.y + nameBox!.height).toBeLessThanOrEqual(badgeBox!.y + 1);
  await expect(tile.locator(".bw-tile-meta span").first()).toHaveText("Foaling Stall 2");

  await expect(tile.locator(".bw-badge")).toHaveText("LIVE", { timeout: 15_000 });
  const advancing = await player.evaluate((element: HTMLVideoElement) => element.currentTime);
  await expect.poll(async () => player.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(advancing);
  await expect(tile.locator(".bw-badge")).toHaveText("LIVE");
  await expect(tile.getByText("Retrying")).toHaveCount(0);
  await page.screenshot({ path: `${ART}/barn-watch-mobile-after-390.png`, fullPage: true });

  let releaseHold!: () => void;
  gate.hold = new Promise<void>((resolve) => {
    releaseHold = resolve;
  });
  await expect(tile.locator(".bw-badge")).toHaveText("LIVE");
  await expect(tile.locator(".bw-status-chip")).toHaveText("Buffering…", { timeout: 10_000 });
  await expect(tile.locator(".bw-overlay")).toHaveCount(0);
  await expect(tile.getByText("Reconnecting…")).toHaveCount(0);
  releaseHold();
  gate.hold = null;
  await expect(tile.locator(".bw-badge")).toHaveText("LIVE", { timeout: 25_000 });

  for (const width of [375, 390, 430] as const) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.getByRole("button", { name: "1 alarm" })).toBeVisible();
    await expect.poll(async () => page.locator(".gx-shell").evaluate((node) => getComputedStyle(node).backgroundColor)).toBe("rgb(238, 242, 249)");
    await page.evaluate(() => window.scrollTo(0, 0));
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `${ART}/barn-watch-mobile-${width}-light.png`, fullPage: true });
    await page.getByRole("switch", { name: "Dark mode" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator(".gx-shell")).toHaveAttribute("data-theme", "dark");
    await expect.poll(async () => page.locator(".gx-shell").evaluate((node) => getComputedStyle(node).backgroundColor)).toBe("rgb(8, 23, 15)");
    await page.evaluate(() => window.scrollTo(0, 0));
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `${ART}/barn-watch-mobile-${width}-dark.png`, fullPage: true });
    await page.getByRole("switch", { name: "Dark mode" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator(".gx-shell")).toHaveAttribute("data-theme", "light");
  }
});

test("stall names, order, and playing overlay stay stable at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const consoleLines: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") consoleLines.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on("pageerror", (error) => consoleLines.push(`pageerror: ${error.message}`));
  page.on("response", (response) => {
    if (response.status() >= 400) consoleLines.push(`http ${response.status()}: ${response.url()}`);
  });
  await mockBarnWatch(page, {
    alertControls: true,
    camerasBody: [
      cameraRow("dddddddd-dddd-4ddd-8ddd-000000000010", "Stall 10", true),
      cameraRow(stall2, "Stall 2", true),
      cameraRow(cameraId, "Foaling Stall 2", true),
      cameraRow("dddddddd-dddd-4ddd-8ddd-000000000001", "Foaling Stall 1", true),
    ],
  });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "4", exact: true })).toHaveAttribute("aria-pressed", "true");
  const names = page.locator(".bw-tile-meta span:first-child");
  await expect(names).toHaveText(["Foaling Stall 1", "Foaling Stall 2", "Stall 2", "Stall 10"]);
  for (const name of await names.all()) {
    await expect(name).toBeVisible();
    const clipped = await name.evaluate((node) => getComputedStyle(node).whiteSpace === "nowrap" || node.scrollWidth > node.clientWidth + 1);
    expect(clipped).toBe(false);
  }
  const player = page.locator(".bw-tile").first().getByTestId("barn-watch-tile-player");
  await expect(player).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => player.evaluate((element: HTMLVideoElement) => !element.paused && element.currentTime > 0.2), { timeout: 20_000 }).toBe(true);
  await expect(page.locator(".bw-tile").first().locator(".bw-overlay, .bw-status-chip")).toHaveCount(0);
  await expect(page.locator(".bw-tile").first().getByText("Reconnecting…")).toHaveCount(0);
  const stall2Tile = page.locator(".bw-tile").filter({ has: page.getByRole("button", { name: "Pause alerts for Stall 2" }) });
  const historyBox = await stall2Tile.getByRole("button", { name: "History" }).boundingBox();
  const pauseRow = await stall2Tile.getByRole("button", { name: "Pause alerts for Stall 2" }).boundingBox();
  const gearBox = await stall2Tile.getByRole("button", { name: "Settings for Stall 2" }).boundingBox();
  expect(historyBox && pauseRow && gearBox).toBeTruthy();
  expect(Math.abs(historyBox!.y - pauseRow!.y)).toBeLessThan(8);
  expect(Math.abs(pauseRow!.y - gearBox!.y)).toBeLessThan(8);
  const historyFits = await stall2Tile.getByRole("button", { name: "History" }).evaluate((node) => node.scrollWidth <= node.clientWidth + 1);
  expect(historyFits).toBe(true);
  const gridBox = await page.getByTestId("barn-watch-grid").boundingBox();
  const pageBox = await page.locator(".bw-page").boundingBox();
  expect(gridBox && pageBox).toBeTruthy();
  expect(gridBox!.width).toBeGreaterThan(pageBox!.width - 8);
  const lastTools = page.locator(".bw-tile").last().getByRole("button", { name: "Pause alerts for Stall 10" });
  await lastTools.evaluate((node) => node.scrollIntoView({ block: "center", inline: "nearest" }));
  const tabbar = page.locator(".gx-tabbar, nav").last();
  const pauseBox = await lastTools.boundingBox();
  const navBox = await page.getByRole("navigation").boundingBox().catch(() => null);
  const viewport = page.viewportSize();
  expect(pauseBox && viewport).toBeTruthy();
  expect(pauseBox!.y + pauseBox!.height).toBeLessThanOrEqual((viewport?.height ?? 0) - 66);
  if (navBox) expect(pauseBox!.y + pauseBox!.height).toBeLessThanOrEqual(navBox.y + 1);
  await page.screenshot({ path: `${ART}/barn-watch-names-order-390.png` });
  await page.reload();
  await expect(page.locator(".bw-tile-meta span:first-child")).toHaveText(["Foaling Stall 1", "Foaling Stall 2", "Stall 2", "Stall 10"]);
  const reactOrStall = consoleLines.filter((line) => /pageerror|bufferStalled|Warning:|Each child|unmount|hook/i.test(line));
  const { writeFileSync } = await import("node:fs");
  writeFileSync(`${ART}/barn-watch-console-after.txt`, consoleLines.length ? consoleLines.join("\n") : "No console warnings, errors, or page errors.\n");
  expect(reactOrStall, reactOrStall.join("\n")).toEqual([]);
  await noHorizontalOverflow(page);
});

test("1-up layout stacks every camera and keeps phone players capped at 390px", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const rows = [
    cameraRow("dddddddd-dddd-4ddd-8ddd-000000000010", "Stall 10", true),
    cameraRow(stall2, "Stall 2", true),
    cameraRow(cameraId, "Foaling Stall 2", true),
    cameraRow("dddddddd-dddd-4ddd-8ddd-000000000001", "Foaling Stall 1", true),
    cameraRow("dddddddd-dddd-4ddd-8ddd-000000000003", "Stall 3", true),
    cameraRow("dddddddd-dddd-4ddd-8ddd-000000000004", "Stall 4", true),
  ].map((row) => ({
    ...row,
    hasSnapshot: true,
    snapshotPath: `/api/barns/${stable}/cameras/${row.id}/snapshot.jpg`,
  }));
  await mockBarnWatch(page, { alertControls: true, camerasBody: rows, foalingIds: [rows[3]!.id] });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "1", exact: true }).click();
  const grid = page.getByTestId("barn-watch-grid");
  await expect(grid).toHaveAttribute("data-layout", "1");
  await expect(page.locator(".bw-tile")).toHaveCount(6);
  await expect(page.locator(".bw-tile-meta span:first-child")).toHaveText([
    "Foaling Stall 1",
    "Foaling Stall 2",
    "Stall 2",
    "Stall 3",
    "Stall 4",
    "Stall 10",
  ]);
  await expect(page.getByRole("button", { name: "Previous cameras" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "More cameras" })).toHaveCount(0);
  await expect(page.locator(".bw-pager")).toHaveCount(0);

  const first = page.locator(".bw-tile").first();
  const media = first.locator(".bw-tile-media");
  const mediaBox = await media.boundingBox();
  const gridBox = await grid.boundingBox();
  expect(mediaBox && gridBox).toBeTruthy();
  expect(Math.abs(mediaBox!.width / mediaBox!.height - 16 / 9)).toBeLessThan(0.08);
  expect(mediaBox!.width).toBeGreaterThan(gridBox!.width - 24);

  await expect.poll(() => page.locator('.bw-tile[data-live="true"]').count()).toBeGreaterThan(0);
  expect(await page.locator('.bw-tile[data-live="true"]').count()).toBeLessThanOrEqual(2);
  await expect(first).toHaveAttribute("data-foaling", "true");
  await expect(first).toHaveAttribute("data-live", "true");
  await expect(first.locator(".bw-badge")).toHaveText("LIVE", { timeout: 20_000 });
  await expect(first.getByRole("button", { name: "History" })).toBeVisible();
  await expect(first.getByRole("button", { name: "Pause alerts for Foaling Stall 1" })).toBeVisible();
  await expect(first.getByRole("button", { name: "Settings for Foaling Stall 1" })).toBeVisible();

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${ART}/barn-watch-stack-390-light-top.png` });

  const last = page.locator(".bw-tile").last();
  await last.scrollIntoViewIfNeeded();
  await expect.poll(() => page.locator('.bw-tile[data-live="true"]').count()).toBeLessThanOrEqual(2);
  await page.waitForTimeout(5_500);
  expect(await page.locator('.bw-tile[data-live="true"]').count()).toBeLessThanOrEqual(2);
  await expect(first).toHaveAttribute("data-live", "false");
  await expect(first.locator("video")).toHaveCount(0);
  await expect(first.locator(".bw-tile-shot")).toBeVisible();
  await expect(first.getByText("Tap to view")).toBeVisible();
  await expect(first.getByText("Reconnecting…")).toHaveCount(0);

  await last.getByRole("button", { name: "Pause alerts for Stall 10" }).scrollIntoViewIfNeeded();
  const pauseBox = await last.getByRole("button", { name: "Pause alerts for Stall 10" }).boundingBox();
  const navBox = await page.getByRole("navigation").boundingBox();
  expect(pauseBox && navBox).toBeTruthy();
  expect(pauseBox!.y + pauseBox!.height).toBeLessThanOrEqual(navBox!.y + 1);
  await expect(last.locator(".bw-badge")).toHaveText("LIVE", { timeout: 20_000 });
  await page.screenshot({ path: `${ART}/barn-watch-stack-390-light-bottom.png` });

  await page.getByRole("switch", { name: "Dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect.poll(async () => page.locator(".gx-shell").evaluate((node) => getComputedStyle(node).backgroundColor)).toBe("rgb(8, 23, 15)");
  await expect(last.locator(".bw-badge")).toHaveText("LIVE", { timeout: 20_000 });
  await page.screenshot({ path: `${ART}/barn-watch-stack-390-dark-bottom.png` });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(first.locator(".bw-badge")).toHaveText("LIVE", { timeout: 20_000 });
  await expect.poll(async () => page.locator(".gx-shell").evaluate((node) => getComputedStyle(node).backgroundColor)).toBe("rgb(8, 23, 15)");
  await page.screenshot({ path: `${ART}/barn-watch-stack-390-dark-top.png` });

  await last.locator(".bw-tile-open").click();
  await expect(page.getByTestId("barn-watch-fullscreen")).toBeVisible();
  await page.getByTestId("barn-watch-fullscreen").getByRole("button", { name: "All cameras" }).click();

  await page.reload();
  await expect(page.getByTestId("barn-watch-grid")).toHaveAttribute("data-layout", "1");
  await expect(page.locator(".bw-tile")).toHaveCount(6);
  await expect(page.getByRole("button", { name: "1", exact: true })).toHaveAttribute("aria-pressed", "true");
  await noHorizontalOverflow(page);
});

test("reconnecting badges stay inside 4-up tiles at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const gate = { hold: new Promise<void>(() => undefined) };
  await mockBarnWatch(page, {
    camerasBody: manyCameras(4).map((camera) => ({ ...camera, status: "live", isTest: false })),
    hlsGate: gate,
  });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "4", exact: true }).click();
  await expect(page.locator(".bw-tile")).toHaveCount(4);
  await expect(page.locator(".bw-tile .bw-badge").first()).toHaveText("Reconnecting…", { timeout: 20_000 });
  for (const tile of await page.locator(".bw-tile").all()) {
    const tileBox = await tile.boundingBox();
    const badgeBox = await tile.locator(".bw-badge").boundingBox();
    expect(tileBox && badgeBox).toBeTruthy();
    expect(badgeBox!.x).toBeGreaterThanOrEqual(tileBox!.x - 1);
    expect(badgeBox!.x + badgeBox!.width).toBeLessThanOrEqual(tileBox!.x + tileBox!.width + 1);
    const clipped = await tile.locator(".bw-badge").evaluate((node) => node.scrollWidth > node.clientWidth + 1);
    expect(clipped).toBe(false);
  }
  await page.screenshot({ path: `${ART}/barn-watch-badges-4up-390.png` });
  await noHorizontalOverflow(page);
});

test("chosen grid layout survives reload and a new tab", async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const rows = manyCameras(6);
  await mockBarnWatch(page, { camerasBody: rows });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("barn-watch-grid")).toHaveAttribute("data-layout", "16");

  await page.getByRole("button", { name: "4", exact: true }).click();
  await expect(page.getByTestId("barn-watch-grid")).toHaveAttribute("data-layout", "4");
  await expect(page.getByRole("button", { name: "4", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate((barnId) => localStorage.getItem(`bw-layout:${barnId}`), stable)).toBe("4");
  await page.reload();
  await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("barn-watch-grid")).toHaveAttribute("data-layout", "4");
  await expect(page.getByRole("button", { name: "4", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "16", exact: true })).toHaveAttribute("aria-pressed", "false");

  const nextTab = await context.newPage();
  await nextTab.setViewportSize({ width: 1440, height: 900 });
  await mockBarnWatch(nextTab, { camerasBody: rows });
  await nextTab.goto("/workspace/barn-watch");
  await expect(nextTab.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
  await expect(nextTab.getByTestId("barn-watch-grid")).toHaveAttribute("data-layout", "4");
  await nextTab.close();

  await page.getByRole("button", { name: "1", exact: true }).click();
  await expect(page.getByTestId("barn-watch-grid")).toHaveAttribute("data-layout", "1");
  await expect(page.locator(".bw-tile")).toHaveCount(6);
  await expect(page.locator(".bw-pager")).toHaveCount(0);
  expect(await page.evaluate((barnId) => localStorage.getItem(`bw-layout:${barnId}`), stable)).toBe("1");
  await page.reload();
  await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("barn-watch-grid")).toHaveAttribute("data-layout", "1");
  await expect(page.getByRole("button", { name: "1", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".bw-tile")).toHaveCount(6);
  await expect(page.locator(".bw-pager")).toHaveCount(0);
  await noHorizontalOverflow(page);
});

for (const width of [390, 1440] as const) {
  test(`alert snapshots show offline, none, and stay backward compatible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockBarnWatch(page, {
      history: true,
      alertEvents: [
        {
          id: "event-available",
          cameraId,
          cameraName: "Foaling stall",
          type: "restless",
          severity: "warning",
          createdAt: "2027-01-01T13:12:00.000Z",
          at: "2027-01-01T13:12:00.000Z",
          timezone: "America/Denver",
          acknowledged: true,
          hasSnapshot: true,
          snapshotStatus: "available",
          snapshotPath: `/api/barns/${stable}/watch-events/event-available/snapshot.jpg`,
          snapshotUrl: `/api/barns/${stable}/watch-events/event-available/snapshot.jpg`,
        },
        {
          id: "event-offline",
          cameraId,
          cameraName: "Foaling stall",
          type: "no_video",
          severity: "critical",
          createdAt: "2027-01-01T13:20:00.000Z",
          at: "2027-01-01T13:20:00.000Z",
          timezone: "America/Denver",
          acknowledged: true,
          hasSnapshot: false,
          snapshotStatus: "offline",
          snapshotPath: null,
          snapshotUrl: null,
        },
        {
          id: "event-none",
          cameraId,
          cameraName: "Foaling stall",
          type: "restless",
          severity: "info",
          createdAt: "2027-01-01T13:30:00.000Z",
          at: "2027-01-01T13:30:00.000Z",
          timezone: "America/Denver",
          acknowledged: true,
          hasSnapshot: false,
          snapshotStatus: "none",
          snapshotPath: null,
          snapshotUrl: null,
        },
        {
          id: "event-legacy",
          cameraId,
          cameraName: "Foaling stall",
          type: "restless",
          severity: "warning",
          createdAt: "2027-01-01T13:40:00.000Z",
          at: "2027-01-01T13:40:00.000Z",
          timezone: "America/Denver",
          acknowledged: true,
          snapshotPath: `/api/barns/${stable}/watch-events/event-legacy/snapshot.jpg`,
        },
      ],
    });
    await page.goto("/workspace/barn-watch");
    await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "History" }).click();
    const history = page.getByTestId("barn-watch-history");
    await expect(history).toBeVisible();
    await expect(history.getByRole("img", { name: /Snapshot for/ }).first()).toBeVisible();
    await expect(history.getByTestId("barn-watch-snapshot-offline")).toHaveText("Camera offline");
    await expect(history.getByTestId("barn-watch-snapshot-none")).toHaveText("No snapshot");
    await page.screenshot({ path: `${ART}/barn-watch-snapshot-states-${width}.png` });
    await history.locator(".bw-alert-card").last().scrollIntoViewIfNeeded();
    await expect(history.getByRole("img", { name: /Snapshot for/ })).toHaveCount(2);
    await expect(history.getByRole("button", { name: "False alarm" }).first()).toBeVisible();
    await noHorizontalOverflow(page);
  });
}

test("alert snapshot thumbnails lazy-load, cache across polls, and stay visible to viewers", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const historyRows = Array.from({ length: 8 }, (_, index) => {
    const id = `event-lazy-${index + 1}`;
    return {
      id,
      cameraId,
      cameraName: "Foaling stall",
      type: "restless",
      severity: "warning",
      createdAt: `2027-01-01T13:${String(10 + index).padStart(2, "0")}:00.000Z`,
      at: `2027-01-01T13:${String(10 + index).padStart(2, "0")}:00.000Z`,
      timezone: "America/Denver",
      acknowledged: true,
      hasSnapshot: true,
      snapshotStatus: "available",
      snapshotPath: `/api/barns/${stable}/watch-events/${id}/snapshot.jpg`,
      snapshotUrl: `/api/barns/${stable}/watch-events/${id}/snapshot.jpg`,
    };
  });
  const mock = await mockBarnWatch(page, { history: true, alertEvents: historyRows });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "History" }).click();
  const history = page.getByTestId("barn-watch-history");
  await expect(history.getByRole("img", { name: /Snapshot for/ }).first()).toBeVisible();
  const firstWave = mock.eventSnapshots.length;
  expect(firstWave).toBeGreaterThan(0);
  expect(firstWave).toBeLessThan(historyRows.length);
  for (const card of await history.locator(".bw-alert-card").all()) {
    await card.scrollIntoViewIfNeeded();
  }
  await expect.poll(() => mock.eventSnapshots.length).toBe(historyRows.length);
  await history.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "History" }).click();
  await expect(page.getByTestId("barn-watch-history").getByRole("img", { name: /Snapshot for/ }).first()).toBeVisible();
  expect(mock.eventSnapshots.length).toBe(historyRows.length);

  await page.getByTestId("barn-watch-history").getByRole("button", { name: "Close", exact: true }).click();
});

test("active alert cards keep one snapshot fetch across the 15s poll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const mock = await mockBarnWatch(page, {
    alarm: true,
    alertEvents: [{
      id: "event-1",
      cameraId,
      cameraName: "Foaling stall",
      type: "foaling",
      severity: "high",
      createdAt: "2027-01-01T08:00:00.000Z",
      at: "2027-01-01T08:00:00.000Z",
      timezone: "America/Denver",
      hasSnapshot: true,
      snapshotStatus: "available",
      snapshotPath: `/api/barns/${stable}/watch-events/event-1/snapshot.jpg`,
      snapshotUrl: `/api/barns/${stable}/watch-events/event-1/snapshot.jpg`,
    }],
  });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByRole("button", { name: "1 alarm" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "1 alarm" }).click();
  await expect(page.getByRole("img", { name: /Snapshot for/ })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.getByRole("button", { name: "I've got it" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Clear all" })).toHaveCount(0);
  expect(mock.eventSnapshots.filter((id) => id === "event-1").length).toBe(1);
  await page.waitForTimeout(16_000);
  expect(mock.eventSnapshots.filter((id) => id === "event-1").length).toBe(1);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.screenshot({ path: `${ART}/barn-watch-alarm-snapshot-390.png` });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("img", { name: /Snapshot for/ }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ART}/barn-watch-alarm-snapshot-1440.png` });
});

test("viewers can open alert snapshots and do not get training controls", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockBarnWatch(page, { history: true, role: "member" });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Settings for Foaling stall" })).toHaveCount(0);
  await page.getByRole("button", { name: "History" }).click();
  const history = page.getByTestId("barn-watch-history");
  await expect(history.getByRole("img", { name: /Snapshot for/ })).toBeVisible();
  await expect(history.getByRole("button", { name: "False alarm" })).toHaveCount(0);
  await expect(history.getByRole("button", { name: "Real", exact: true })).toHaveCount(0);
  await expect(history.getByRole("button", { name: "Missed" })).toHaveCount(0);
  await history.getByRole("button", { name: "Enlarge snapshot for Foaling stall" }).click();
  await expect(page.getByTestId("barn-watch-snapshot-viewer")).toBeVisible();
  await page.screenshot({ path: `${ART}/barn-watch-viewer-snapshot-390.png` });
  await page.getByTestId("barn-watch-snapshot-viewer").getByRole("button", { name: "Close", exact: true }).click();
  await expect(history).toBeVisible();
});

test("optional alert notes stay one tap and show in history at 390px", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const mock = await mockBarnWatch(page, {
    alertControls: true,
    camerasBody: controlCameras(),
    alertEvents: [
      {
        id: restlessId,
        cameraId,
        cameraName: "Stall 1",
        type: "restless",
        severity: "warning",
        createdAt: "2027-01-01T20:05:00.000Z",
      },
      {
        id: downId,
        cameraId: stall2,
        cameraName: "Stall 2",
        type: "up_down",
        severity: "warning",
        createdAt: "2027-01-01T20:06:00.000Z",
      },
    ],
  });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByRole("button", { name: "2 alarms" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "2 alarms" }).click();

  await page.getByRole("button", { name: "False alarm for Stall 1" }).click();
  const sheet = page.getByTestId("barn-watch-false-alarm");
  await expect(sheet.getByLabel("Add a note (optional)")).toBeVisible();
  await expect(sheet.getByText("0/500")).toBeVisible();
  await page.screenshot({ path: `${ART}/barn-watch-note-false-alarm-390.png` });
  await sheet.getByRole("button", { name: "Horse is standing" }).click();
  await expect(page.getByText("Thanks, marked as false alarm · quiet for 1 hour")).toBeVisible();
  expect(mock.actionPosts.at(-1)?.body).toMatchObject({ action: "false_alarm", reason: "horse_standing" });
  expect((mock.actionPosts.at(-1)?.body as { note?: string }).note).toBeUndefined();

  await page.getByRole("button", { name: "It's real for Stall 2" }).click();
  await expect(page.getByRole("button", { name: "Add note" })).toBeVisible();
  await page.screenshot({ path: `${ART}/barn-watch-note-real-390.png` });
  await page.getByRole("button", { name: "Add note" }).click();
  const noteSheet = page.getByTestId("barn-watch-note");
  await noteSheet.getByLabel("Add a note (optional)").fill("   ");
  await expect(noteSheet.getByRole("button", { name: "Send note" })).toBeDisabled();
  await noteSheet.getByLabel("Add a note (optional)").fill("  stood up after the camera ping  ");
  await expect(noteSheet.getByText(`${"  stood up after the camera ping  ".length}/500`)).toBeVisible();
  await noteSheet.getByRole("button", { name: "Send note" }).click();
  await expect(page.getByText("Note saved")).toBeVisible();
  expect(mock.actionPosts.at(-1)?.body).toMatchObject({ action: "real", note: "stood up after the camera ping" });
  await page.screenshot({ path: `${ART}/barn-watch-note-saved-390.png` });

  await page.getByRole("button", { name: "Dismiss" }).click();
  const stall1History = page.locator(".bw-tile").filter({ hasText: "Stall 1" }).getByRole("button", { name: "History" });
  await stall1History.scrollIntoViewIfNeeded();
  await stall1History.click();
  await expect(page.getByText('Marked false: horse standing')).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();

  const stall2History = page.locator(".bw-tile").filter({ hasText: "Stall 2" }).getByRole("button", { name: "History" });
  await stall2History.click();
  await expect(page.getByText('Marked real — "stood up after the camera ping"')).toBeVisible();
  await expect(page.getByTestId("barn-watch-history").getByText("Ada Owner")).toBeVisible();
  await page.screenshot({ path: `${ART}/barn-watch-note-history-390.png` });
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("switch", { name: "Dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.locator(".bw-tile").filter({ hasText: "Stall 2" }).getByRole("button", { name: "History" }).click();
  await page.screenshot({ path: `${ART}/barn-watch-note-history-390-dark.png` });
  await noHorizontalOverflow(page);
});

test("false alarm note, cleaning note, and normal note work at 390px", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const mock = await mockBarnWatch(page, {
    alertControls: true,
    camerasBody: controlCameras(),
    alertEvents: [
      {
        id: restlessId,
        cameraId,
        cameraName: "Stall 1",
        type: "restless",
        severity: "warning",
        createdAt: "2027-01-01T20:05:00.000Z",
      },
      {
        id: downId,
        cameraId: stall2,
        cameraName: "Stall 2",
        type: "restless",
        severity: "warning",
        createdAt: "2027-01-01T20:06:00.000Z",
      },
      {
        id: offlineId,
        cameraId,
        cameraName: "Stall 1",
        type: "up_down",
        severity: "warning",
        createdAt: "2027-01-01T20:07:00.000Z",
      },
    ],
  });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByRole("button", { name: "3 alarms" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "3 alarms" }).click();

  await page.getByRole("button", { name: "False alarm for Stall 1" }).first().click();
  const sheet = page.getByTestId("barn-watch-false-alarm");
  await sheet.getByLabel("Add a note (optional)").fill("  horse is standing in the corner  ");
  await expect(sheet.getByRole("button", { name: "Send" })).toBeDisabled();
  await sheet.getByRole("button", { name: "No horse in view" }).click();
  await expect(sheet.getByRole("button", { name: "Send" })).toBeEnabled();
  await sheet.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Thanks, marked as false alarm · quiet for 1 hour")).toBeVisible();
  expect(mock.actionPosts.at(-1)?.body).toMatchObject({
    action: "false_alarm",
    reason: "no_horse",
    note: "horse is standing in the corner",
  });

  await page.getByRole("button", { name: "Cleaning for Stall 2" }).click();
  await page.getByRole("button", { name: "30 minutes, default" }).click();
  await expect(page.getByRole("button", { name: "Add note" })).toBeVisible();
  await page.getByRole("button", { name: "Add note" }).click();
  await page.getByTestId("barn-watch-note").getByLabel("Add a note (optional)").fill("bedding the stall");
  await page.getByTestId("barn-watch-note").getByRole("button", { name: "Send note" }).click();
  await expect(page.getByText("Note saved")).toBeVisible();
  expect(mock.actionPosts.at(-1)?.body).toMatchObject({ action: "cleaning", note: "bedding the stall" });

  await page.getByRole("button", { name: "False alarm for Stall 1" }).click();
  await page.getByRole("button", { name: "Something else" }).click();
  await page.getByRole("button", { name: "Normal movement for Stall 1" }).click();
  await expect(page.getByRole("button", { name: "Add note" })).toBeVisible();
  await page.getByRole("button", { name: "Add note" }).click();
  await page.getByTestId("barn-watch-note").getByLabel("Add a note (optional)").fill("rolling, not down");
  await page.getByTestId("barn-watch-note").getByRole("button", { name: "Send note" }).click();
  await expect(page.getByText("Note saved")).toBeVisible();
  expect(mock.actionPosts.at(-1)?.body).toMatchObject({ action: "normal", note: "rolling, not down" });
  await page.screenshot({ path: `${ART}/barn-watch-note-actions-390.png` });

  await page.getByRole("button", { name: "Dismiss" }).click();
  await page.locator(".bw-tile").filter({ hasText: "Stall 1" }).getByRole("button", { name: "History" }).click();
  await expect(page.getByText('Marked false: no horse in view — "horse is standing in the corner"')).toBeVisible();
  await expect(page.getByText('Normal movement — "rolling, not down"')).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await page.locator(".bw-tile").filter({ hasText: "Stall 2" }).getByRole("button", { name: "History" }).click();
  await expect(page.getByText('Cleaning — "bedding the stall"')).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await noHorizontalOverflow(page);
});

test("a note over 500 characters shows the backend note error at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockBarnWatch(page, {
    alertControls: true,
    camerasBody: controlCameras(),
    alertEvents: [{
      id: restlessId,
      cameraId,
      cameraName: "Stall 1",
      type: "restless",
      severity: "warning",
      createdAt: "2027-01-01T20:05:00.000Z",
    }],
  });
  await page.route("**/api/barn-watch/**/action", async (route) => {
    const body = route.request().postDataJSON() as { action?: string };
    return route.fulfill({
      status: 400,
      json: {
        error: "Note must be 500 characters or fewer.",
        code: "barn_watch_alert_note_invalid",
        ...(body.action === "false_alarm" ? { alias: "barn_watch_false_alarm_note_invalid" } : {}),
      },
    });
  });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByRole("button", { name: "1 alarm" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "1 alarm" }).click();
  await page.getByRole("button", { name: "It's real for Stall 1" }).click();
  await expect(page.getByText("Keep the note to 500 characters.")).toBeVisible();
  await page.getByRole("button", { name: "False alarm for Stall 1" }).click();
  await page.getByRole("button", { name: "Horse is standing" }).click();
  await expect(page.getByText("Keep the note to 500 characters.")).toBeVisible();
});

test("history still shows a false alarm when note fields are missing at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockBarnWatch(page, {
    alertControls: true,
    omitFeedbackFields: true,
    camerasBody: controlCameras(),
    alertEvents: [
      {
        id: downId,
        cameraId: stall2,
        cameraName: "Stall 2",
        type: "restless",
        severity: "warning",
        createdAt: "2027-01-01T20:06:00.000Z",
        acknowledged: true,
        feedback: "false_alarm",
        feedbackReason: "horse_standing",
        action: "false_alarm",
      },
    ],
  });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
  await page.locator(".bw-tile").filter({ hasText: "Stall 2" }).getByRole("button", { name: "History" }).click();
  await expect(page.getByText("Marked false: horse standing")).toBeVisible();
  await expect(page.getByText("—")).toHaveCount(0);
  await noHorizontalOverflow(page);
});

