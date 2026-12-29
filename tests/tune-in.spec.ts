import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import {
  CHANNEL_ID,
  FOLLOWED,
  RACE_DATE,
  RACE_NUMBER,
  SLUG,
  START_TIME,
  TRACK,
  entriesLink,
  meetings,
  raceCard,
  tuneInLink,
} from "./tune-in-fixture";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  actingRole: null,
  email: "member@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

const SHOTS = "/opt/cursor/artifacts";
const WIDTHS = [390, 768, 1280, 1440] as const;
const THEMES = ["light", "dark"] as const;

const alert = {
  id: "aaaa0000-0000-4000-8000-000000000099",
  kind: "race_tune_in",
  category: "racing",
  chatKind: null,
  chatId: null,
  messageId: null,
  stableId: null,
  actorId: null,
  actorName: "Stayblz",
  group: false,
  title: `${FOLLOWED} runs in 10 minutes`,
  body: `${TRACK} Race ${RACE_NUMBER} · post 9:40\u00a0AM\u00a0MST. Tap for the entries.`,
  emoji: null,
  attachment: null,
  count: 1,
  link: tuneInLink(),
  at: new Date().toISOString(),
  read: false,
};

async function mock(page: Page, opts: { live?: boolean; flag?: boolean; theme?: "light" | "dark" } = {}) {
  await page.addInitScript((theme) => {
    localStorage.setItem("stayblz.theme", theme);
    document.documentElement.dataset.theme = theme;
  }, opts.theme ?? "light");
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const pathName = url.pathname;
    if (pathName === "/api/auth/me" || pathName === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (pathName === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (pathName === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    if (pathName === "/api/features") return route.fulfill({ json: { raceTuneIn: opts.flag !== false } });
    if (pathName === "/api/notifications/settings")
      return route.fulfill({
        json: {
          settings: { enabled: true, chatMessages: true, chatRequests: true, chatMentions: true, chatReactions: true, paddockCalls: true, previews: true, sound: false, promptedAt: "2099-01-01T00:00:00Z", devices: 0 },
          categories: [{ key: "racing", label: "Racing you follow", description: "Entries and tune-in.", level: "all", default: "all", min: "off", ownSwitches: false }],
          push: { available: false, publicKey: null },
        },
      });
    if (pathName === "/api/notifications/alerts") return route.fulfill({ json: { items: [alert], unread: 1 } });
    if (pathName === "/api/messages/unread")
      return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [alert], alertsUnread: 1, now: new Date().toISOString() } });
    if (pathName === "/api/notifications/alerts/read") return route.fulfill({ json: { unread: 0 } });
    if (pathName === "/api/tv/status")
      return route.fulfill({
        json: opts.live
          ? {
              state: "live",
              title: TRACK,
              startsAt: null,
              featured: false,
              live: [{ channelId: CHANNEL_ID, channelName: TRACK, track: TRACK, videoId: "BPlive00001", title: `Race ${RACE_NUMBER}`, startedAt: START_TIME, viewers: 40 }],
            }
          : { state: "off_air", live: [] },
      });
    if (pathName === "/api/tv/playback")
      return route.fulfill({
        json: {
          url: "https://www.youtube-nocookie.com/embed/jNQXAC9IVRw?autoplay=1&mute=1",
          title: `${TRACK} Race ${RACE_NUMBER}`,
          kind: "embed",
          embeddable: true,
        },
      });
    if (pathName === "/api/tv/youtube") return route.fulfill({ json: { channels: [], videos: [] } });
    if (pathName === "/api/my-racing/tune-in")
      return route.fulfill({
        json: {
          enabled: opts.flag !== false,
          items:
            opts.flag === false
              ? []
              : [{ horse: FOLLOWED, date: RACE_DATE, track: TRACK, slug: SLUG, raceNumber: RACE_NUMBER, startUtc: START_TIME, code: "gallops", country: "us", timezone: "America/New_York", watch: !!opts.live }],
        },
      });
    if (pathName === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [], limit: 300 } });
    if (pathName === "/api/my-racing/follows") return route.fulfill({ json: { follows: [] } });
    if (pathName === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (pathName === "/api/stayblz-data/formfav/meetings") return route.fulfill({ json: meetings() });
    if (pathName === "/api/stayblz-data/formfav/race") return route.fulfill({ json: raceCard() });
    return route.fulfill({ json: {} });
  });
}

async function shot(page: Page, name: string, width: number, theme: string) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  await page.screenshot({ path: path.join(SHOTS, `${name}-${width}-${theme}.png`), fullPage: false, animations: "disabled" });
}

async function headerClearance(page: Page) {
  return page.evaluate(() => {
    const header = document.querySelector(".gx-header");
    const raw = getComputedStyle(document.documentElement).getPropertyValue("--tv-header-clear").trim();
    const probe = document.createElement("div");
    probe.style.cssText = `position:absolute;visibility:hidden;height:${raw || "0px"}`;
    document.body.appendChild(probe);
    const cover = probe.getBoundingClientRect().height;
    probe.remove();
    const headerBottom = header ? header.getBoundingClientRect().bottom : 0;
    return Math.max(cover, headerBottom + 8);
  });
}

async function clearHeaderOverlap(page: Page, keepFooter = false) {
  for (let pass = 0; pass < 12; pass++) {
    const limit = await headerClearance(page);
    const delta = await page.evaluate(({ limit, keepFooter }) => {
      const nodes = [...document.querySelectorAll<HTMLElement>(".tvg h1, .tvg h2, .tvg h3, .tvg p, .tvg button, .tvg input, .tvg-card, .tvg-tabs, .gx-footer")];
      for (const node of nodes) {
        const box = node.getBoundingClientRect();
        if (box.height < 2 || box.bottom <= 0 || box.top >= window.innerHeight) continue;
        if (box.top < limit + 8 && box.bottom > limit + 1) {
          const up = box.top - limit - 10;
          if (!keepFooter) return up;
          const privacy = [...document.querySelectorAll("a")].find((link) => link.textContent === "Privacy");
          const bar = document.querySelector(".gx-tabbar");
          const floor = bar && getComputedStyle(bar).display !== "none" ? bar.getBoundingClientRect().top - 8 : window.innerHeight - 8;
          const privacyBottom = privacy ? privacy.getBoundingClientRect().bottom : 0;
          if (privacyBottom - up <= floor) return up;
          return box.bottom - limit + 2;
        }
      }
      return 0;
    }, { limit, keepFooter });
    if (!delta) return;
    const before = await page.evaluate(() => window.scrollY);
    await page.evaluate((delta) => window.scrollBy(0, delta), delta);
    const after = await page.evaluate(() => window.scrollY);
    if (after === before) return;
  }
}

async function expectClearOfHeader(page: Page) {
  const limit = await headerClearance(page);
  const nodes = page.locator(".tvg h1, .tvg h2, .tvg h3, .tvg p, .tvg button, .tvg input, .tvg-card, .tvg-tabs, .gx-footer");
  const count = await nodes.count();
  for (let i = 0; i < count; i++) {
    const node = nodes.nth(i);
    if (!(await node.isVisible())) continue;
    const box = await node.boundingBox();
    if (!box) continue;
    if (box.y + box.height <= 0 || box.y >= (page.viewportSize()?.height ?? 900)) continue;
    const sliced = box.y < limit + 6 && box.y + box.height > limit + 1;
    expect(sliced, `${(await node.innerText()).slice(0, 80)} is sliced by the header`).toBeFalsy();
  }
}

async function settleWatch(page: Page) {
  await expect(page.locator(".gx-header")).toHaveCount(1, { timeout: 15_000 });
  await expect(page.locator(".tvg-screen")).toHaveCount(1);
  await expect(page.locator(".tvg-today")).toHaveCount(1);
  await expect(page.getByText("Your horse")).toBeVisible();
  await expect(page.getByText("Authentic Gal")).toBeVisible();
  await expect(page.locator(".tvg-player iframe")).toHaveAttribute("src", /youtube/);
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function settleEntries(page: Page) {
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Your horse")).toBeVisible();
  await expect(dialog.getByText("Mind Control x Ghosting")).toBeVisible();
  await expect(dialog.getByText("Authentic Gal")).toBeVisible();
  await expect(dialog.getByText("Bourbon Madness")).toBeVisible();
  await expect(page.locator(".sd-modal")).toHaveCount(1);
  await page.waitForTimeout(250);
}

test("tune-in notification, My racing, watch, and entries fallback", async ({ page }) => {
  test.setTimeout(180_000);
  for (const theme of THEMES) {
    await mock(page, { live: false, flag: true, theme });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/my-racing");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(page.getByRole("heading", { name: "Tune in" })).toBeVisible();
    await expect(page.getByText(FOLLOWED)).toBeVisible();
    await page.getByRole("button", { name: /Notifications/ }).click();
    await expect(page.getByRole("dialog", { name: "Notifications" }).getByText(`${FOLLOWED} runs in 10 minutes`)).toBeVisible();
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.evaluate(() => window.scrollTo(0, 0));
      if (!(await page.getByRole("dialog", { name: "Notifications" }).isVisible())) {
        await page.getByRole("button", { name: /Notifications/ }).click();
      }
      const panel = page.getByRole("dialog", { name: "Notifications" });
      await expect(panel.getByText(`${FOLLOWED} runs in 10 minutes`)).toBeVisible();
      await expect(panel.getByText("Tap for the entries.")).toBeVisible();
      if (width === 390 || width === 768) {
        const heading = page.getByRole("heading", { name: "Tune in" });
        const description = page.getByText("Horses you follow that are entered to race.");
        await expect(heading).toBeVisible();
        await expect(description).toBeVisible();
        const panelBox = await panel.boundingBox();
        const headingBox = await heading.boundingBox();
        const descriptionBox = await description.boundingBox();
        expect(panelBox && headingBox && headingBox.y >= panelBox.y + panelBox.height - 1).toBeTruthy();
        expect(panelBox && descriptionBox && descriptionBox.y >= panelBox.y + panelBox.height - 1).toBeTruthy();
      }
      if (width !== 390) await shot(page, "tune-in-notification", width, theme);
      if (width === 390) {
        const card = page.locator(".tune-in-card").filter({ hasText: FOLLOWED });
        const see = card.getByRole("link", { name: "See entries" });
        await see.evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest" }));
        const tuneHeading = page.getByRole("heading", { name: "Tune in" });
        const tuneCopy = page.getByText("Horses you follow that are entered to race.");
        const panelNow = page.getByRole("dialog", { name: "Notifications" });
        const headingNow = await tuneHeading.boundingBox();
        const panelNowBox = await panelNow.boundingBox();
        if (headingNow && panelNowBox && headingNow.y < panelNowBox.y + panelNowBox.height) {
          await page.evaluate((delta) => window.scrollBy(0, -delta), panelNowBox.y + panelNowBox.height - headingNow.y + 8);
        }
        await expect(see).toBeVisible();
        await expect(tuneHeading).toBeVisible();
        await expect(tuneCopy).toBeVisible();
        const headingAfter = await tuneHeading.boundingBox();
        const copyAfter = await tuneCopy.boundingBox();
        const panelAfter = await panelNow.boundingBox();
        expect(headingAfter && panelAfter && headingAfter.y >= panelAfter.y + panelAfter.height - 1).toBeTruthy();
        expect(copyAfter && panelAfter && copyAfter.y >= panelAfter.y + panelAfter.height - 1).toBeTruthy();
        await expect(card.getByText("9:40 AM MST")).toBeVisible();
        const hero = page.getByRole("heading", { name: "My racing." });
        if (await hero.isVisible()) {
          const heroBox = await hero.boundingBox();
          const headerBox = await page.locator(".gx-header").boundingBox();
          expect(heroBox && headerBox && heroBox.y >= headerBox.y + headerBox.height - 1).toBeTruthy();
        } else {
          await expect(hero).toBeHidden();
        }
        const bar = page.locator(".gx-tabbar");
        const ask = page.getByRole("button", { name: "Ask Stayblz AI" });
        const seeBox = await see.boundingBox();
        const cardBox = await card.boundingBox();
        const barBox = await bar.boundingBox();
        const askBox = await ask.boundingBox();
        expect(seeBox && barBox && seeBox.y + seeBox.height <= barBox.y + 1).toBeTruthy();
        expect(cardBox && askBox && (cardBox.x + cardBox.width <= askBox.x + 1 || cardBox.y + cardBox.height <= askBox.y + 1 || askBox.y + askBox.height <= cardBox.y + 1)).toBeTruthy();
        await expect(page.getByRole("dialog", { name: "Notifications" })).toBeVisible();
        await shot(page, "tune-in-notification", width, theme);
      }
    }
    await page.keyboard.press("Escape");
    await expect(page.getByRole("heading", { name: "Tune in" })).toBeVisible();
    await expect(page.getByText("Horses you follow that are entered to race.")).toBeVisible();
    await page.setViewportSize({ width: 768, height: 900 });
    await shot(page, "tune-in-notification-closed", 768, theme);

    await page.getByRole("button", { name: /Notifications/ }).click();
    await page.getByRole("dialog", { name: "Notifications" }).getByRole("button", { name: new RegExp(`${FOLLOWED} runs in 10 minutes`) }).click();
    await expect(page).toHaveURL(/\/stayblz-data/);
    await settleEntries(page);
    for (const width of WIDTHS) {
      await page.goto(entriesLink());
      await settleEntries(page);
      await shot(page, "tune-in-entries", width, theme);
    }

    await mock(page, { live: true, flag: true, theme });
    await page.goto("/my-racing");
    await page.getByRole("button", { name: /Notifications/ }).click();
    await page.getByRole("dialog", { name: "Notifications" }).getByRole("button", { name: new RegExp(`${FOLLOWED} runs in 10 minutes`) }).click();
    await expect(page).toHaveURL(/\/tv\?/);
    await expect(page.getByRole("tab", { name: "Live" })).toHaveAttribute("aria-selected", "true");
    await settleWatch(page);
    for (const width of WIDTHS) {
      await page.goto(`/tv?live=${CHANNEL_ID}&stream=${CHANNEL_ID}&track=${encodeURIComponent(TRACK)}&race=${RACE_NUMBER}&highlight=${encodeURIComponent(FOLLOWED)}`);
      await settleWatch(page);
      await expect(page.locator(".tvg-player iframe")).toBeVisible();
      await expect(page.getByText("Sign in to confirm you’re not a bot")).toHaveCount(0);
      await shot(page, "tune-in-watch", width, theme);
      await expect(page.getByRole("tab", { name: "Live" })).toHaveAttribute("aria-selected", "true");
      await page.evaluate(() => {
        const main = document.querySelector(".gx-main");
        window.scrollTo(0, document.documentElement.scrollHeight);
        if (main) main.scrollTo(0, main.scrollHeight);
      });
      await clearHeaderOverlap(page, true);
      const privacy = page.getByRole("link", { name: "Privacy" });
      await expect(privacy).toBeVisible();
      const bar = page.locator(".gx-tabbar");
      const ask = page.getByRole("button", { name: "Ask Stayblz AI" });
      if (await bar.isVisible()) {
        const privacyBox = await privacy.boundingBox();
        const barBox = await bar.boundingBox();
        const askBox = await ask.boundingBox();
        expect(privacyBox && barBox && privacyBox.y + privacyBox.height <= barBox.y + 1).toBeTruthy();
        if (width === 390) expect(privacyBox && askBox && privacyBox.x + privacyBox.width <= askBox.x + 1).toBeTruthy();
      }
      await expectClearOfHeader(page);
      await shot(page, "tune-in-watch-footer", width, theme);
      const liveNow = page.getByRole("heading", { name: "Live now" });
      await page.locator(".tvg-tabs").evaluate((el) => el.scrollIntoView({ block: "start", inline: "nearest" }));
      await clearHeaderOverlap(page);
      await expect(liveNow).toBeVisible();
      const intro = page.getByText("Pick one to watch it in the screen above.");
      await expect(intro).toBeVisible();
      await expectClearOfHeader(page);
      await expect(page.getByText("Nothing scheduled")).toHaveCount(0);
      await expect(page.locator(".tvg-live-now .tvg-brand-poster b")).toHaveCount(0);
      await expect(page.locator(".tvg-live-now .tvg-card").first()).toBeVisible();
      await expect(page.getByRole("tab", { name: "Live" })).toHaveAttribute("aria-selected", "true");
      await shot(page, "tune-in-watch-bottom", width, theme);
    }
  }
});

test("flag off hides the My racing tune-in panel", async ({ page }) => {
  await mock(page, { flag: false });
  await page.goto("/my-racing");
  await expect(page.getByRole("heading", { name: "My racing" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tune in" })).toHaveCount(0);
});

test("a missing tune-in route hides the panel", async ({ page }) => {
  await mock(page, { flag: true });
  await page.route("**/api/my-racing/tune-in", (route) =>
    route.fulfill({ status: 404, json: { error: "Route not found.", code: "route_not_found" } }),
  );
  await page.goto("/my-racing");
  await expect(page.getByRole("heading", { name: "My racing" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tune in" })).toHaveCount(0);
});

test("an unapplied tune-in migration says tune-in isn't ready yet", async ({ page }) => {
  await mock(page, { flag: true });
  await page.route("**/api/my-racing/tune-in", (route) =>
    route.fulfill({ status: 503, json: { error: "Tune-in is not on this database yet.", code: "schema_pending" } }),
  );
  await page.goto("/my-racing");
  await expect(page.getByRole("heading", { name: "Tune in" })).toBeVisible();
  await expect(page.getByText("Tune-in isn't ready yet.")).toBeVisible();
});

test("a broken tune-in link is not a blank page", async ({ page }) => {
  await mock(page);
  await page.goto("/my-racing/tune-in");
  await expect(page.getByRole("heading", { name: "Tune in" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to My racing" })).toBeVisible();
});
