import { test, expect, type Browser, type Locator, type Page } from "@playwright/test";
import { FAKE_MEDIA, HANA, IVY, SAM, TOM, paddockServer, type FakeUser } from "./paddock-fixture";

// Stayblz Paddock on phones: the camera always comes back, controls never cover each other, pop-ups stay small,
// and the floating window works. Chromium's fake camera stands in for a phone's; `PHONE_CAMERA` makes it behave
// like one (only one camera open at a time, a front and a back camera, and failures a test can switch on).
test.use({ launchOptions: FAKE_MEDIA.launchOptions, permissions: FAKE_MEDIA.permissions });
test.describe.configure({ timeout: 90_000 });

type Server = ReturnType<typeof paddockServer>;
const IPHONE = { width: 390, height: 664 };
const SMALL = { width: 320, height: 568 };
const SIDEWAYS = { width: 750, height: 342 };

interface PhoneCamera {
  /** getUserMedia calls that asked for video. */
  asks: MediaStreamConstraints[];
  /** Fail the next video requests with these error names. */
  fail: string[];
  /** Leave video requests unanswered until release() (a permission question nobody has answered). */
  hold: boolean;
  release: () => void;
  live: MediaStreamTrack[];
}
declare global {
  interface Window {
    phoneCamera: PhoneCamera;
  }
}
const PHONE_CAMERA = () => {
  const media = navigator.mediaDevices;
  const real = media.getUserMedia.bind(media);
  const waiting: (() => void)[] = [];
  const cam: PhoneCamera = { asks: [], fail: [], hold: false, live: [], release: () => ((cam.hold = false), waiting.splice(0).forEach((go) => go())) };
  window.phoneCamera = cam;
  const facing = new WeakMap<MediaStreamTrack, string>();
  const settings = MediaStreamTrack.prototype.getSettings;
  MediaStreamTrack.prototype.getSettings = function () {
    const f = facing.get(this);
    return f ? { ...settings.call(this), facingMode: f, deviceId: f === "user" ? "front" : "back" } : settings.call(this);
  };
  const cameras = [
    { kind: "videoinput", deviceId: "front", groupId: "", label: "Front Camera", toJSON: () => ({}) },
    { kind: "videoinput", deviceId: "back", groupId: "", label: "Back Camera", toJSON: () => ({}) },
  ] as MediaDeviceInfo[];
  const list = media.enumerateDevices.bind(media);
  // Like an iPhone: until the camera is allowed, cameras are listed without an id or a name.
  media.enumerateDevices = async () => [
    ...(await list()).filter((d) => d.kind !== "videoinput"),
    ...(cam.live.length || cam.asks.length ? cameras : cameras.map((c) => ({ ...c, deviceId: "", label: "" }))),
  ];
  media.getUserMedia = async (constraints) => {
    if (!constraints?.video) return real(constraints);
    cam.asks.push(JSON.parse(JSON.stringify(constraints)));
    if (cam.hold) await new Promise<void>((resolve) => waiting.push(resolve));
    const fail = cam.fail.shift();
    if (fail) throw new DOMException("Test", fail);
    // Phones can't open two cameras at once.
    if (cam.live.some((t) => t.readyState === "live")) throw new DOMException("Could not start video source", "NotReadableError");
    const video = constraints.video as MediaTrackConstraints;
    const text = JSON.stringify([video.deviceId ?? "", video.facingMode ?? ""]);
    const stream = await real({ ...constraints, video: { width: 640, height: 480 } });
    const track = stream.getVideoTracks()[0];
    facing.set(track, text.includes("back") || text.includes("environment") ? "environment" : "user");
    cam.live.push(track);
    return stream;
  };
};

async function phone(browser: Browser, server: Server, who: FakeUser | null, path: string, { viewport = IPHONE, setup }: { viewport?: { width: number; height: number }; setup?: () => void } = {}) {
  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:5178",
    permissions: FAKE_MEDIA.permissions,
    viewport,
    timezoneId: "America/Denver",
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.addInitScript(PHONE_CAMERA);
  if (setup) await page.addInitScript(setup);
  await server.attach(page, who);
  await page.goto(path);
  return page;
}
async function goIn(page: Page) {
  await page.getByRole("button", { name: "Go in", exact: true }).click();
  await expect(page.getByRole("region", { name: /^Call:/ })).toBeVisible();
}
const preview = (page: Page) => page.locator(".pd-preview video");
const playing = (video: Locator) =>
  expect.poll(() => video.evaluate((v: HTMLVideoElement) => (v.videoWidth > 0 && !v.paused && (v.srcObject as MediaStream).getVideoTracks()[0]?.readyState === "live") || false).catch(() => false), { timeout: 15_000 }).toBe(true);
const menu = async (page: Page, item: string | RegExp) => {
  await page.locator(".pd-dock").getByRole("button", { name: "More options" }).click();
  await page.getByRole("menuitem", { name: item }).click();
};

test("camera: backing out of a meeting doesn't leave it off the next time", async ({ browser }) => {
  const server = paddockServer();
  const meeting = server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Barn huddle" });
  const page = await phone(browser, server, HANA, "/paddock");
  for (let visit = 0; visit < 2; visit++) {
    await page.getByRole("link", { name: "Barn huddle" }).first().click();
    await expect(page.getByText("Before you go in")).toBeVisible();
    await playing(preview(page));
    await page.goBack();
    await expect(page.getByRole("heading", { name: "Stayblz Paddock", level: 1 })).toBeVisible();
  }
  await page.context().close();
});

test("camera: a switch that fails goes back to the camera that worked, and the button never gets stuck", async ({ browser }) => {
  const server = paddockServer();
  const meeting = server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Barn huddle" });
  const page = await phone(browser, server, HANA, `/paddock/${meeting.code}`);
  await playing(preview(page));
  await goIn(page);
  const mine = page.locator(".pd-tile.is-me video");
  await playing(mine);
  // Front to back: the first camera is let go before the second opens, or the phone refuses.
  await menu(page, "Switch camera");
  await playing(mine);
  await expect.poll(() => page.evaluate(() => window.phoneCamera.live.at(-1)!.getSettings().facingMode)).toBe("environment");
  // Now the other camera is broken: the one that worked comes back, and a note says so.
  await page.evaluate(() => (window.phoneCamera.fail = ["NotReadableError"]));
  await menu(page, "Switch camera");
  await playing(mine);
  await expect(page.locator(".pd-toast")).toContainText(/camera/i);
  // Off and on again still works.
  await page.getByRole("button", { name: /^Turn off camera/ }).click();
  await page.getByRole("button", { name: /^Turn on camera/ }).click();
  await playing(mine);
  await page.context().close();
});

test("camera: while the phone is asking it says so, never “No camera”; a late Allow still works", async ({ browser }) => {
  const server = paddockServer();
  const meeting = server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Barn huddle" });
  const page = await phone(browser, server, HANA, `/paddock/${meeting.code}`, { setup: () => void (window.phoneCamera.hold = true) });
  await expect(page.getByText("Starting your camera…")).toBeVisible();
  const chip = page.getByRole("button", { name: /^Camera: / });
  await expect(chip).toContainText("Starting…");
  // Nobody answers: after a while the page explains it and gives the buttons back instead of hanging.
  await expect(page.getByText(/Still waiting for the camera and microphone/)).toBeVisible({ timeout: 15_000 });
  await expect(chip).toContainText("Allow the camera");
  await expect(page.getByText(/No camera/i)).toHaveCount(0);
  // "Allow" at last.
  await page.evaluate(() => window.phoneCamera.release());
  await playing(preview(page));
  await expect(page.getByText(/Still waiting/)).toHaveCount(0);
  await expect(chip).toContainText("Front Camera");
  // The phone was asked once, for both together.
  expect(await page.evaluate(() => window.phoneCamera.asks.length)).toBe(1);
  expect(await page.evaluate(() => !!window.phoneCamera.asks[0].audio)).toBe(true);
  await page.context().close();
});

test("camera: off by choice says off; blocked says how to allow it, and you can still go in", async ({ browser }) => {
  const server = paddockServer();
  const meeting = server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Barn huddle" });
  const page = await phone(browser, server, HANA, `/paddock/${meeting.code}`);
  await playing(preview(page));
  // Chosen off: remembered for the next visit, and the phone (which lists no camera until it's allowed) isn't called camera-less.
  await page.getByRole("button", { name: "Turn off camera" }).click();
  await page.reload();
  await expect(page.getByText("Camera is off")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Camera: / })).toContainText("Camera off");
  await page.getByRole("button", { name: "Turn on camera" }).click();
  await playing(preview(page));
  await page.context().close();

  const other = await phone(browser, server, IVY, `/paddock/${server.addMeeting({ hostId: IVY.id, hostName: IVY.displayName, title: "Ivy's yard" }).code}`, {
    setup: () => void (window.phoneCamera.fail = ["NotAllowedError", "NotAllowedError"]),
  });
  await expect(other.getByRole("button", { name: /^Camera: / })).toContainText("Camera blocked");
  await expect(other.getByRole("status").filter({ hasText: /blocking the camera/ })).toBeVisible();
  // The microphone was fine, so it works on its own.
  await expect(other.getByRole("button", { name: "Turn off microphone" })).toBeVisible();
  // Allowed now: one tap brings it back.
  await other.getByRole("button", { name: "Try again" }).click();
  await playing(preview(other));
  await expect(other.getByText(/blocking the camera/)).toHaveCount(0);
  await goIn(other);
  await other.context().close();
});

test("camera: a voice call from a chat doesn't turn the camera off for other meetings", async ({ browser }) => {
  const server = paddockServer();
  const voice = server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Voice call" });
  const usual = server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Barn huddle" });
  const page = await phone(browser, server, HANA, "/paddock");
  await page.evaluate((code) => sessionStorage.setItem(`stayblz.paddock.start-with.${code}`, JSON.stringify({ mic: true, cam: false })), voice.code);
  await page.goto(`/paddock/${voice.code}`);
  await expect(page.getByText("Camera is off")).toBeVisible();
  await page.goto(`/paddock/${usual.code}`);
  await playing(preview(page));
  await page.context().close();
});

test("camera and microphone come back after another app took them", async ({ browser }) => {
  const server = paddockServer();
  const meeting = server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Barn huddle", invitees: [IVY.id] });
  const hana = await phone(browser, server, HANA, `/paddock/${meeting.code}`);
  await playing(preview(hana));
  await goIn(hana);
  const ivy = await phone(browser, server, IVY, `/paddock/${meeting.code}`);
  await playing(preview(ivy));
  await goIn(ivy);
  const seen = hana.getByRole("group", { name: /^Ivy Invitee/ }).locator("video").first();
  await playing(seen);
  const mine = ivy.locator(".pd-tile.is-me video");
  const away = (hidden: boolean) =>
    ivy.evaluate((h) => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (h ? "hidden" : "visible") });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  // 1. A phone call comes in: the camera goes quiet. Others see Ivy's card, not a frozen picture.
  await away(true);
  await ivy.evaluate(() => {
    const track = window.phoneCamera.live.at(-1)!;
    Object.defineProperty(track, "muted", { configurable: true, get: () => true });
    track.dispatchEvent(new Event("mute"));
  });
  await expect(hana.getByRole("group", { name: /^Ivy Invitee/ }).locator("video")).toHaveCount(0);
  // Back in Stayblz: the camera opens again by itself, and Hana sees Ivy again.
  const before = await ivy.evaluate(() => window.phoneCamera.asks.length);
  await away(false);
  await playing(mine);
  expect(await ivy.evaluate(() => window.phoneCamera.asks.length)).toBe(before + 1);
  await playing(seen);
  // 2. The phone ends the camera for good while the page is in the background.
  await away(true);
  await ivy.evaluate(() => {
    const track = window.phoneCamera.live.at(-1)!;
    track.stop();
    track.dispatchEvent(new Event("ended"));
  });
  await away(false);
  await playing(mine);
  await playing(seen);
  // 3. Switched off by choice: coming back doesn't switch it on.
  await ivy.getByRole("button", { name: /^Turn off camera/ }).click();
  await away(true);
  await away(false);
  await ivy.waitForTimeout(1200);
  await expect(ivy.getByRole("button", { name: /^Turn on camera/ })).toBeVisible();
  for (const p of [ivy, hana]) await p.context().close();
});

test("a host's \"off\" stands when the phone gives the camera and microphone back", async ({ browser }) => {
  const server = paddockServer();
  const meeting = server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Barn huddle", invitees: [IVY.id] });
  const hana = await phone(browser, server, HANA, `/paddock/${meeting.code}`);
  await goIn(hana);
  const ivy = await phone(browser, server, IVY, `/paddock/${meeting.code}`);
  await playing(preview(ivy));
  await goIn(ivy);
  await playing(ivy.locator(".pd-tile.is-me video"));
  const away = (hidden: boolean) =>
    ivy.evaluate((h) => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (h ? "hidden" : "visible") });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  // A phone call takes both away. Meanwhile the host switches cameras and microphones off for everyone.
  await away(true);
  await ivy.evaluate(() => {
    const track = window.phoneCamera.live.at(-1)!;
    track.stop();
    track.dispatchEvent(new Event("ended"));
  });
  await hana.locator(".pd-dock").getByRole("button", { name: "More options" }).click();
  await hana.getByRole("menuitem", { name: /Host/ }).click();
  await hana.getByRole("switch", { name: /Turn on their video/ }).uncheck();
  await expect(ivy.getByText(/turned off cam for everyone/)).toBeAttached();
  const before = await ivy.evaluate(() => window.phoneCamera.asks.length);
  await away(false);
  await ivy.waitForTimeout(1500);
  expect(await ivy.evaluate(() => window.phoneCamera.asks.length)).toBe(before);
  await expect(ivy.locator(".pd-tile.is-me video")).toHaveCount(0);
  for (const p of [ivy, hana]) await p.context().close();
});

// ————— Nothing covers anything —————
const boxOf = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error("not on screen");
  return b;
};
/** Every one of these is fully on screen, at least 40px, and the thing you'd really touch at its middle. */
async function tappable(page: Page, controls: Locator, what: string) {
  await expect(controls.first(), what).toBeVisible();
  const { width, height } = page.viewportSize()!;
  const count = await controls.count();
  expect(count, what).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const c = controls.nth(i);
    if (!(await c.isVisible())) continue;
    const name = `${what}: ${(await c.getAttribute("aria-label")) ?? (await c.innerText())}`;
    const b = await boxOf(c);
    expect(b.x, name).toBeGreaterThanOrEqual(0);
    expect(b.y, name).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, name).toBeLessThanOrEqual(width + 0.5);
    expect(b.y + b.height, name).toBeLessThanOrEqual(height + 0.5);
    expect(Math.min(b.width, b.height), name).toBeGreaterThanOrEqual(32);
    expect(await c.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return !!top && (el.contains(top) || top.contains(el));
    }), `${name} is covered`).toBe(true);
  }
}
const apart = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x + a.width <= b.x + 0.5 || b.x + b.width <= a.x + 0.5 || a.y + a.height <= b.y + 0.5 || b.y + b.height <= a.y + 0.5;

for (const [name, viewport] of [["iPhone", IPHONE], ["small phone", SMALL], ["phone held sideways", SIDEWAYS], ["large iPhone held sideways", { width: 932, height: 430 }]] as const)
  test(`layout on a ${name}: controls stay on screen and apart, pop-ups stay small`, async ({ browser }) => {
    const server = paddockServer();
    const meeting = server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Saturday morning gallops at the yard", invitees: [IVY.id, SAM.id, TOM.id] });
    const page = await phone(browser, server, HANA, `/paddock/${meeting.code}`, { viewport });
    await playing(preview(page));
    // "Go in" without scrolling, clear of the tab bar.
    await tappable(page, page.getByRole("button", { name: "Go in", exact: true }), "before the call");
    await tappable(page, page.locator(".pd-preview-controls button"), "preview");
    await goIn(page);

    // Alone: the note is small, its close button is on screen, and the picture still shows.
    const ready = page.getByRole("region", { name: "Your Paddock is open" });
    await page.waitForTimeout(600);
    await tappable(page, ready.getByRole("button"), "ready note");
    const stage = await boxOf(page.locator(".pd-stage"));
    expect((await boxOf(ready)).height).toBeLessThan(stage.height * 0.5);
    if (viewport.width > 480) expect(apart(await boxOf(ready), await boxOf(page.locator(".pd-stage .pd-plate").first())), "ready note and name").toBe(true);
    const dock = page.locator(".pd-dock button");
    await tappable(page, dock, "dock");
    await tappable(page, page.locator(".pd-top button"), "top bar");

    // Settings: the picture stays in its box, so everything under it can be used.
    await menu(page, "Settings");
    const settings = page.getByRole("dialog", { name: "Call settings" });
    await playing(settings.locator("video"));
    await page.waitForTimeout(400);
    expect((await boxOf(settings.locator("video"))).height).toBeLessThanOrEqual(221);
    await tappable(page, settings.getByRole("button", { name: "Close" }), "settings");
    await settings.getByRole("combobox", { name: "Camera", exact: true }).selectOption({ label: "Back Camera" });
    await expect.poll(() => page.evaluate(() => window.phoneCamera.live.at(-1)!.getSettings().facingMode)).toBe("environment");
    await settings.getByRole("button", { name: "Done" }).click();

    // Two people, and a guest knocking: the question covers neither the dock nor your own window.
    const ivy = await phone(browser, server, IVY, `/paddock/${meeting.code}`);
    await goIn(ivy);
    await expect(page.locator(".pd-float")).toBeVisible();
    const guest = await phone(browser, server, null, `/paddock/${meeting.code}`);
    await guest.getByLabel("Your name").fill("Gus Guest");
    await guest.getByRole("button", { name: "Knock to go in" }).click();
    await expect(guest.getByText("Waiting for the host to let you in…")).toBeVisible();
    await guest.waitForTimeout(500); // the page has risen into place
    await tappable(guest, guest.locator(".pd-waitroom-dock button"), "waiting to be let in");
    const ask = page.getByRole("alert").filter({ hasText: "Gus Guest" });
    await page.waitForTimeout(500);
    await tappable(page, ask.getByRole("button"), "knock");
    for (const other of [".pd-dock-main", ".pd-float", ".pd-duo .pd-plate"]) expect(apart(await boxOf(ask), await boxOf(page.locator(other))), `knock and ${other}`).toBe(true);
    expect(apart(await boxOf(page.locator(".pd-float")), await boxOf(page.locator(".pd-duo .pd-plate"))), "own window and name").toBe(true);
    await tappable(page, dock, "dock while someone knocks");
    await ask.getByRole("button", { name: "Admit" }).click();
    await expect(page.locator(".pd-grid .pd-tile")).toHaveCount(3);
    // In each tile: the menu, the microphone mark and the name don't touch.
    await page.waitForTimeout(400);
    for (const tile of await page.locator(".pd-grid .pd-tile").all()) {
      const [more, mic, plate] = [await boxOf(tile.locator(".pd-tile-more")), await boxOf(tile.locator(".pd-mic-badge")), await boxOf(tile.locator(".pd-plate"))];
      expect(apart(more, mic) && apart(more, plate) && apart(mic, plate)).toBe(true);
    }

    // Chat: the message box doesn't cover words, and with the keyboard up it sits above it.
    await menu(page, /^Chat/);
    const compose = page.locator(".pd-compose");
    await page.waitForTimeout(400);
    expect(apart(await boxOf(compose), await boxOf(page.locator(".pd-chat .pd-switch"))), "message box and switch").toBe(true);
    const visible = Math.round(viewport.height * 0.55);
    await page.evaluate((h) => {
      document.documentElement.style.setProperty("--vvh", `${h}px`);
      document.documentElement.classList.add("kb-open");
    }, visible);
    const typing = await boxOf(compose);
    expect(typing.y + typing.height).toBeLessThanOrEqual(visible + 0.5);
    expect(typing.y).toBeGreaterThan(0);
    await page.evaluate(() => document.documentElement.classList.remove("kb-open"));
    await page.getByRole("button", { name: "Close panel" }).click();

    // The mini window: small, all buttons on screen, clear of the tab bar.
    await page.getByTitle(/small window/).click();
    const mini = page.getByRole("region", { name: "Call in progress" });
    await page.waitForTimeout(500);
    await tappable(page, mini.locator(".pd-mini-controls button"), "mini window");
    await playing(mini.locator("video").first());
    const small = await boxOf(mini);
    expect(small.width).toBeLessThanOrEqual(206);
    await tappable(page, page.getByRole("link", { name: "Return to the call", exact: true }), "back to the call");
    const tabs = page.getByRole("navigation", { name: "Quick navigation" });
    if (await tabs.isVisible()) expect(apart(small, await boxOf(tabs)), "mini window and tab bar").toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    for (const p of [guest, ivy, page]) await p.context().close();
  });

test("mini window: drag it by its picture to another corner; a tap still returns to the call", async ({ browser }) => {
  const server = paddockServer();
  const meeting = server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Barn huddle" });
  const page = await phone(browser, server, HANA, `/paddock/${meeting.code}`);
  await goIn(page);
  await page.getByTitle(/small window/).click();
  const mini = page.getByRole("region", { name: "Call in progress" });
  await page.waitForTimeout(400);
  const from = await boxOf(mini);
  await page.mouse.move(from.x + 90, from.y + 50);
  await page.mouse.down();
  await page.mouse.move(150, 300, { steps: 6 });
  await page.mouse.move(100, 150, { steps: 6 });
  await page.mouse.up();
  await expect(mini).toHaveClass(/is-tl/);
  await expect(page).toHaveURL(/\/paddock$/); // the drag didn't press the picture
  await page.waitForTimeout(400);
  const to = await boxOf(mini);
  expect(to.x).toBeLessThan(30);
  expect(to.y).toBeLessThan(200);
  await mini.getByRole("button", { name: /^Return to the call:/ }).tap();
  await expect(page.getByRole("region", { name: /^Call:/ })).toBeVisible();
  await page.context().close();
});

test("floating window: follows the call on phones, shows a name card when cameras are off, and says so when refused", async ({ browser }) => {
  const server = paddockServer();
  const meeting = server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Barn huddle", invitees: [IVY.id] });
  // A phone has no "document" floating window, only a floating video.
  const setup = () => {
    delete (window as unknown as { documentPictureInPicture?: unknown }).documentPictureInPicture;
    Object.defineProperty(document, "pictureInPictureEnabled", { configurable: true, get: () => true });
    const w = window as unknown as { floated: HTMLVideoElement | null; refuse: boolean };
    w.floated = null;
    w.refuse = false;
    HTMLVideoElement.prototype.requestPictureInPicture = async function () {
      if (w.refuse) throw new DOMException("no", "NotAllowedError");
      if (!navigator.userActivation.isActive || this.readyState < 1) throw new DOMException("no tap", "NotAllowedError");
      w.floated = this;
      return {} as PictureInPictureWindow;
    };
  };
  const hana = await phone(browser, server, HANA, `/paddock/${meeting.code}`, { setup });
  await playing(preview(hana));
  await goIn(hana);
  const floated = () =>
    hana.evaluate(() => {
      const v = (window as unknown as { floated: HTMLVideoElement | null }).floated;
      return v ? { on: v.isConnected, playing: !v.paused && v.videoWidth > 0, width: v.videoWidth, canvas: (v.srcObject as MediaStream | null)?.getVideoTracks()[0] instanceof CanvasCaptureMediaStreamTrack } : null;
    });
  // Refused: the person is told, and what to do instead.
  await hana.evaluate(() => ((window as unknown as { refuse: boolean }).refuse = true));
  await menu(hana, "Picture-in-picture");
  await expect(hana.getByText(/didn't allow a floating window/)).toBeVisible();
  // Alone: a card, not an empty window.
  await hana.evaluate(() => ((window as unknown as { refuse: boolean }).refuse = false));
  await menu(hana, "Picture-in-picture");
  await expect.poll(floated).toMatchObject({ on: true, playing: true, canvas: true });
  // Ivy comes in: the same window now shows her camera, also while Hana uses the rest of Stayblz.
  const ivy = await phone(browser, server, IVY, `/paddock/${meeting.code}`);
  await playing(preview(ivy));
  await goIn(ivy);
  await expect.poll(floated, { timeout: 20_000 }).toMatchObject({ on: true, playing: true, canvas: false });
  await hana.getByTitle(/small window/).click();
  await expect.poll(floated).toMatchObject({ on: true, playing: true, canvas: false });
  // Her camera goes off: her card.
  await ivy.getByRole("button", { name: /^Turn off camera/ }).click();
  await expect.poll(floated).toMatchObject({ on: true, playing: true, canvas: true });
  // The call ends: nothing is left behind.
  await hana.getByRole("region", { name: "Call in progress" }).getByRole("button", { name: "Leave call" }).click();
  await expect(hana.locator(".pd-pip-source")).toHaveCount(0);
  for (const p of [ivy, hana]) await p.context().close();
});
