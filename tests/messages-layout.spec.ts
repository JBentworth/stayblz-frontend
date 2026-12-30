import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { chat, fakeServer, me, msg } from "./messenger-fixture";

// Messages list layout: the card fills the space above the tab bar, rows keep name / pin / time / unread / menu
// in separate columns, and the filter chips scroll with a fade instead of a hard clip.

const WIDTHS = [390, 768, 1280, 1440] as const;
const ARTIFACTS = "/opt/cursor/artifacts";
const LONG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const CLOCK = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
const CEDAR = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3";
const FEEDBACK = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4";
const PADDOCK = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5";
const TEAM = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";
const STABLE = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

type Box = { top: number; bottom: number; left: number; right: number };

function overlaps(a: Box | null, b: Box | null) {
  if (!a || !b) return false;
  return !(a.right <= b.left + 0.5 || a.left >= b.right - 0.5 || a.bottom <= b.top + 0.5 || a.top >= b.bottom - 0.5);
}

async function seedLongChats(page: Page) {
  const server = await fakeServer(page);
  const longPreview = "Make it so people with horses in their name can find the barn without scrolling";
  Object.assign(server.threads, {
    [FEEDBACK]: chat(FEEDBACK, "Stayblz Product Feedback", [msg("Ann Ames", longPreview, true, 60)], {
      kind: "group",
      pinned: true,
      unread: true,
      lastMessageMine: true,
      lastStatus: "seen",
      direct: null,
    }),
    [CLOCK]: chat(CLOCK, "Daily Report CLOCK IN / CLOCK OUT", [msg("Romuel", "STAYBLZ – Clock-Out / EOD Report for today", false, 7 * 60)], {
      kind: "group",
      pinned: true,
      direct: null,
    }),
    [CEDAR]: chat(CEDAR, "Supreme Q Racing (Cedar Fort)", [msg("", "I'll get Jesus add the invoice", true, 13 * 24 * 60)], {
      kind: "group",
      pinned: true,
      lastMessageMine: true,
      lastStatus: "seen",
      direct: null,
    }),
    [LONG]: chat(LONG, "Supreme Q Racing (Payments)", [msg("", "Invoice SQR-0006 is ready for the barn", true, 20 * 24 * 60)], {
      kind: "group",
      pinned: true,
      lastMessageMine: true,
      lastStatus: "delivered",
      direct: null,
    }),
    [PADDOCK]: chat(PADDOCK, "Paddock recap — Saturday syndicate", [msg("Bo Burke", "Join the Paddock from this chat", false, 3 * 24 * 60)], {
      kind: "group",
      unread: true,
      direct: null,
    }),
  });
  server.folders.push({ id: "f-dev", name: "Development", position: 0 }, { id: "f-sqr", name: "Supreme Q Racing", position: 1 });
  return server;
}

async function mockTeam(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.token", "browser-test-token"));
  const conversation = chat(TEAM, "Daily Report CLOCK IN / CLOCK OUT", [msg("Romuel", "Clock-Out / EOD Report", false, 40)], {
    kind: "group",
    pinned: true,
    direct: null,
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (data: unknown) => route.fulfill({ json: data });
    if (path === "/api/auth/me") return json({ user: me });
    if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/team-messages") {
      const { messages, members, reads, delivered, pinnedMessages, typing, direct, ...preview } = conversation;
      return json({ conversations: [preview] });
    }
    if (path === "/api/team-messages/folders") return json({ folders: [{ id: "f1", name: "Barn", position: 0 }] });
    if (path === "/api/team-messages/unread" || path === "/api/messages/unread") return json({ personal: 0, requests: 0, team: 0 });
    if (path === `/api/team-messages/${TEAM}`) return json({ conversation, before: null, now: new Date().toISOString() });
    if (path.endsWith("/updates")) return json({ conversation: { ...conversation, typing: [], messages: [] }, before: null, now: new Date().toISOString() });
    if (path === "/api/features") return json({});
    return json({});
  });
}

async function rowBoxes(page: Page, title: string) {
  return page.locator(".mx-item-wrap", { hasText: title }).evaluate((wrap) => {
    const box = (el: Element | null) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    };
    return {
      more: box(wrap.querySelector(".mx-item-more")),
      pin: box(wrap.querySelector(".mx-item-top .mx-item-flag")),
      time: box(wrap.querySelector(".mx-item-time")),
      name: box(wrap.querySelector(".mx-item-name")),
      preview: box(wrap.querySelector(".mx-item-preview")),
      unread: box(wrap.querySelector(".mx-item-end")),
      nameOverflow: (() => {
        const el = wrap.querySelector(".mx-item-name") as HTMLElement | null;
        return el ? { scroll: el.scrollWidth, client: el.clientWidth, ellipsis: getComputedStyle(el).textOverflow } : null;
      })(),
      previewOverflow: (() => {
        const el = wrap.querySelector(".mx-item-preview") as HTMLElement | null;
        return el ? { scroll: el.scrollWidth, client: el.clientWidth, ellipsis: getComputedStyle(el).textOverflow, wrap: getComputedStyle(el).whiteSpace } : null;
      })(),
    };
  });
}

async function assertRowLayout(page: Page, title: string) {
  const wrap = page.locator(".mx-item-wrap", { hasText: title });
  await wrap.hover();
  const boxes = await rowBoxes(page, title);
  expect(boxes.more, `${title} menu`).toBeTruthy();
  expect(overlaps(boxes.more, boxes.pin), `${title} menu overlaps pin`).toBe(false);
  expect(overlaps(boxes.more, boxes.time), `${title} menu overlaps time`).toBe(false);
  expect(overlaps(boxes.more, boxes.name), `${title} menu overlaps name`).toBe(false);
  expect(overlaps(boxes.more, boxes.preview), `${title} menu overlaps preview`).toBe(false);
  expect(overlaps(boxes.more, boxes.unread), `${title} menu overlaps unread`).toBe(false);
  expect(overlaps(boxes.time, boxes.pin), `${title} time overlaps pin`).toBe(false);
  expect(boxes.nameOverflow?.ellipsis).toBe("ellipsis");
  expect(boxes.previewOverflow?.ellipsis).toBe("ellipsis");
  expect(boxes.previewOverflow?.wrap).toBe("nowrap");
}

async function assertListFills(page: Page, width: number) {
  const metrics = await page.evaluate(() => {
    const side = document.querySelector(".mx-side")!.getBoundingClientRect();
    const body = document.querySelector(".mx-side-body") as HTMLElement;
    const tab = document.querySelector(".gx-tabbar");
    const tabVisible = tab && getComputedStyle(tab).display !== "none";
    const tabBox = tabVisible ? tab!.getBoundingClientRect() : null;
    const mx = document.querySelector(".mx")!.getBoundingClientRect();
    return {
      sideBottom: side.bottom,
      sideHeight: side.height,
      mxHeight: mx.height,
      tabTop: tabBox?.top ?? null,
      bodyOverflow: getComputedStyle(body).overflowY,
      bodyClient: body.clientHeight,
      bodyScroll: body.scrollHeight,
    };
  });
  expect(metrics.bodyOverflow).toBe("auto");
  if (width <= 900 && metrics.tabTop != null) {
    expect(metrics.tabTop - metrics.sideBottom).toBeGreaterThanOrEqual(0);
    expect(metrics.tabTop - metrics.sideBottom).toBeLessThanOrEqual(20);
  } else {
    expect(Math.abs(metrics.mxHeight - metrics.sideHeight)).toBeLessThanOrEqual(2);
  }
}

async function assertFilterFade(page: Page) {
  const filters = page.locator(".mx-filters");
  await expect(filters).toBeVisible();
  const info = await filters.evaluate((el) => {
    const style = getComputedStyle(el);
    const wrap = el.parentElement!;
    return {
      overflowX: style.overflowX,
      mask: style.maskImage || style.getPropertyValue("-webkit-mask-image"),
      fade: getComputedStyle(wrap, "::after").backgroundImage,
      scroll: el.scrollWidth,
      client: el.clientWidth,
    };
  });
  expect(info.overflowX).toBe("auto");
  if (info.scroll > info.client + 1) expect(info.mask === "none" ? info.fade : info.mask).not.toBe("none");
  else expect(info.fade).not.toBe("none");
}

test("chat rows keep pin, time, unread and the menu in separate columns", async ({ page }) => {
  await seedLongChats(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/messages");
  await expect(page.getByRole("link", { name: /Daily Report CLOCK IN/ })).toBeVisible({ timeout: 20_000 });
  for (const title of ["Stayblz Product Feedback", "Daily Report CLOCK IN / CLOCK OUT", "Supreme Q Racing (Cedar Fort)", "Paddock recap"]) {
    await assertRowLayout(page, title);
  }
  const clock = await rowBoxes(page, "Daily Report CLOCK IN / CLOCK OUT");
  expect(clock.nameOverflow!.scroll).toBeGreaterThan(clock.nameOverflow!.client);
  expect(clock.previewOverflow!.scroll).toBeGreaterThan(clock.previewOverflow!.client);
});

test("the chat list card fills the height above the tab bar and scrolls inside", async ({ page }) => {
  await seedLongChats(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/messages");
  await expect(page.locator(".mx-item-name").first()).toBeVisible({ timeout: 20_000 });
  await assertListFills(page, 390);
  await assertFilterFade(page);
  const scrolled = await page.locator(".mx-side-body").evaluate((el) => {
    el.scrollTop = 80;
    return el.scrollTop;
  });
  expect(scrolled).toBeGreaterThan(0);
});

for (const width of WIDTHS) {
  test(`messages layout holds at ${width}px in light and dark`, async ({ page }) => {
    await seedLongChats(page);
    await page.setViewportSize({ width, height: width <= 768 ? 844 : 900 });
    for (const theme of ["light", "dark"] as const) {
      await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
      await page.goto("/messages");
      await expect(page.locator(".mx-item-name").first()).toBeVisible({ timeout: 20_000 });
      await expect(page.locator(".gx-shell")).toHaveAttribute("data-theme", theme);
      await assertListFills(page, width);
      await assertRowLayout(page, "Daily Report CLOCK IN / CLOCK OUT");
      await assertFilterFade(page);
    }
  });
}

test("People, a chat thread, and team messages keep the same list layout", async ({ page }) => {
  await seedLongChats(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/messages");
  await expect(page.locator(".mx-item-name").first()).toBeVisible({ timeout: 20_000 });
  await page.getByRole("tab", { name: /People/ }).click();
  await expect(page.getByRole("tab", { name: /People/ })).toHaveAttribute("aria-selected", "true");
  await assertListFills(page, 390);
  const person = page.locator(".mx-person").first();
  if (await person.count()) {
    await expect(person.locator(".mx-person-name")).toHaveCSS("text-overflow", "ellipsis");
    const overlap = await person.evaluate((el) => {
      const name = el.querySelector(".mx-person-name")!.getBoundingClientRect();
      const actions = el.querySelector(".mx-person-actions")!.getBoundingClientRect();
      return name.right > actions.left + 0.5;
    });
    expect(overlap).toBe(false);
  }

  await page.getByRole("tab", { name: /Chats/ }).click();
  await page.getByRole("link", { name: /Daily Report CLOCK IN/ }).click();
  await expect(page.locator(".mx-thread-name-text")).toHaveText("Daily Report CLOCK IN / CLOCK OUT");
  await expect(page.locator(".mx-composer")).toBeVisible();
  const thread = await page.evaluate(() => {
    const name = document.querySelector(".mx-thread-name-text") as HTMLElement;
    const pane = document.querySelector(".mx-thread-pane")!.getBoundingClientRect();
    const composer = document.querySelector(".mx-composer")!.getBoundingClientRect();
    return {
      ellipsis: getComputedStyle(name).textOverflow,
      nowrap: getComputedStyle(name).whiteSpace,
      composerBottom: composer.bottom,
      paneBottom: pane.bottom,
    };
  });
  expect(thread.ellipsis).toBe("ellipsis");
  expect(thread.nowrap).toBe("nowrap");
  expect(thread.paneBottom - thread.composerBottom).toBeGreaterThanOrEqual(0);
  expect(thread.paneBottom - thread.composerBottom).toBeLessThanOrEqual(24);

  await mockTeam(page);
  await page.goto("/team-messages");
  await expect(page.getByRole("link", { name: /Daily Report CLOCK IN/ })).toBeVisible({ timeout: 20_000 });
  await assertListFills(page, 390);
  await assertRowLayout(page, "Daily Report CLOCK IN / CLOCK OUT");
});

test("iOS safe-area insets keep the list above the tab bar", async ({ page }) => {
  await seedLongChats(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("Emulation.setSafeAreaInsetsOverride" as never, {
      insets: { top: 47, left: 0, bottom: 34, right: 0 },
    } as never);
  } catch {
    test.info().annotations.push({ type: "note", description: "Safe-area override is not available in this Chromium." });
  }
  await page.goto("/messages");
  await expect(page.locator(".mx-item-name").first()).toBeVisible({ timeout: 20_000 });
  await assertListFills(page, 390);
  await assertRowLayout(page, "Supreme Q Racing (Cedar Fort)");
});

test("layout screenshots at phone, tablet and desktop widths", async ({ page }) => {
  test.setTimeout(90_000);
  mkdirSync(ARTIFACTS, { recursive: true });
  await seedLongChats(page);
  for (const width of WIDTHS) {
    for (const theme of ["light", "dark"] as const) {
      await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
      await page.setViewportSize({ width, height: width <= 768 ? 844 : 900 });
      await page.goto("/messages");
      await expect(page.locator(".mx-item-name").first()).toBeVisible({ timeout: 20_000 });
      await page.screenshot({ path: `${ARTIFACTS}/messages-${width}-${theme}.png` });
    }
  }
});
