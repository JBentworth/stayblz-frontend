/**
 * Phone and tablet pages keep equal side margins. Ask Stayblz AI must not
 * cover footer links. Fixture data only.
 */
import { expect, test, type Page } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

const pick = {
  id: "driven",
  horseName: "Driven for Success",
  sex: "mare",
  age: 6,
  claimingPrice: 5000,
  claimingLabel: "CLAIM FOR $5,000",
  sire: "Cowtown Cat",
  dam: "Kimchi",
  damSire: "Langfuhr",
  track: "Mahoning Valley",
  raceNumber: 5,
  raceDate: "2026-12-20",
  postTimeLocal: "2:07 PM",
  postTimeZone: "track local",
  trainer: "Jeffrey A. Radosevich",
  valueScore: 110,
};

async function install(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/ai/status") {
      return route.fulfill({ json: { available: true, configured: true, complimentary: true, hasConsent: true, subscribed: true } });
    }
    if (path === "/api/features") return route.fulfill({ json: { claimGameTrackTrainers: true } });
    if (path === "/api/claim-game/status") {
      return route.fulfill({
        json: { available: true, hasAccess: true, hasConsent: true, complimentary: true, hasPaymentMethod: true },
      });
    }
    if (path === "/api/claim-game/picks") {
      return route.fulfill({ json: { weekStart: "2026-12-20", weekEnd: "2026-12-26", picks: [pick] } });
    }
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: { items: [] } });
    if (path === "/api/claim-game/profile") return route.fulfill({ json: { profile: {} } });
    if (path === "/api/claim-game/track-trainers") {
      return route.fulfill({
        json: {
          track: "Mahoning Valley",
          website: "https://www.pennentertainment.com/hollywood-mahoning/",
          trainers: [{ name: "Jeffrey A. Radosevich", phone: null, email: null, website: null, contactOnFile: false }],
        },
      });
    }
    if (path === "/api/tv/status") {
      return route.fulfill({
        json: { state: "upcoming", title: "Santa Anita preview", startsAt: "2026-12-26T18:00:00Z", featured: false, live: [] },
      });
    }
    if (path === "/api/tv/youtube") return route.fulfill({ json: { channels: [], videos: [] } });
    if (path === "/api/tv/rows") return route.fulfill({ json: { rows: [] } });
    if (path === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (path === "/api/stayblz-data/formfav/meetings") {
      const url = new URL(route.request().url());
      const from = url.searchParams.get("from") ?? "2026-12-21";
      const race = (date: string, number: number, name: string, hour: string) => ({
        number,
        name,
        distance: "6f",
        raceClass: "MCL",
        abandoned: false,
        startTime: `${date}T${hour}:00:00Z`,
        timezone: "America/New_York",
        runners: 8,
      });
      return route.fulfill({
        json: {
          from,
          to: url.searchParams.get("to") ?? from,
          partial: false,
          meetings: [
            { date: from, raceCode: "gallops", timezone: "America/New_York", track: "Woodbine", slug: "woodbine", country: "ca", abandoned: false, races: [race(from, 1, "Woodbine Maiden", "18")] },
            { date: from, raceCode: "gallops", timezone: "America/New_York", track: "Del Mar", slug: "del-mar", country: "us", abandoned: false, races: [race(from, 1, "Del Mar Allowance", "20"), race(from, 2, "Del Mar Claiming", "21")] },
          ],
        },
      });
    }
    if (path === "/api/community/me") return route.fulfill({ json: { settings: {}, person: null } });
    if (path === "/api/community/feed") return route.fulfill({ json: { posts: [], next: null } });
    if (path === "/api/community/people") return route.fulfill({ json: { people: [], page: 1, hasNext: false } });
    return route.fulfill({ json: {} });
  });
}

async function gaps(page: Page, selector: string) {
  return page.locator(selector).first().evaluate((node) => {
    const box = node.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    return { left: box.left, right: width - box.right, width: box.width };
  });
}

test("Claim Game and TV content keep matching side margins on phones and tablets", async ({ page }) => {
  await install(page);
  for (const width of [390, 430, 440, 768]) {
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 844 });
    await page.goto("/claim-game");
    await expect(page.getByRole("heading", { name: "Top 20 Value Picks of the Week" })).toBeVisible();
    for (const selector of [".cg-included-btn", ".cg-tabs", ".cg-scout", ".cg-pick-list"]) {
      const box = await gaps(page, selector);
      expect(Math.abs(box.left - box.right), `${selector} side margins match at ${width}`).toBeLessThanOrEqual(2);
    }
    await page.goto("/tv");
    await expect(page.locator(".tvg")).toBeVisible();
    for (const selector of [".tvg-screen", ".tvg-hero", ".tvg-tabs-wrap"]) {
      if (!(await page.locator(selector).count())) continue;
      const box = await gaps(page, selector);
      expect(Math.abs(box.left - box.right), `${selector} side margins match at ${width}`).toBeLessThanOrEqual(2);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
});

test("desktop Claim Game and TV widths stay the same", async ({ page }) => {
  await install(page);
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/claim-game");
    await expect(page.locator(".cg-page")).toBeVisible();
    const claim = await page.locator(".cg-page").evaluate((node) => node.getBoundingClientRect().width);
    expect(claim).toBeLessThanOrEqual(1080);
    await page.goto("/tv");
    await expect(page.locator(".tvg")).toBeVisible();
    const tvPad = await page.locator(".tvg").evaluate((node) => getComputedStyle(node).paddingRight);
    expect(tvPad).toBe("0px");
  }
});

test("footer links clear Ask Stayblz AI", async ({ page }) => {
  await install(page);
  for (const width of [390, 768, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/community");
    await expect(page.locator(".gx-footer")).toBeVisible();
    await expect(page.locator(".ai-ask")).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const overlap = await page.evaluate(() => {
      const ask = document.querySelector(".ai-ask")?.getBoundingClientRect();
      if (!ask) return ["missing Ask Stayblz AI"];
      return [...document.querySelectorAll(".gx-footer-links a")]
        .filter((link) => {
          const box = link.getBoundingClientRect();
          return !(box.right < ask.left || box.left > ask.right || box.bottom < ask.top || box.top > ask.bottom);
        })
        .map((link) => link.textContent ?? "");
    });
    expect(overlap, `footer links clear Ask at ${width}`).toEqual([]);
  }
});

async function entriesAskHits(page: Page) {
  return page.evaluate(() => {
    const ask = document.querySelector(".ai-ask")?.getBoundingClientRect();
    if (!ask) return ["missing Ask Stayblz AI"];
    const hits: string[] = [];
    const header = document.querySelector(".gx-header");
    const headerBottom = header?.getBoundingClientRect().bottom ?? 0;
    const tabTop = document.querySelector(".gx-tabbar")?.getBoundingClientRect().top ?? window.innerHeight;
    const overlaps = (box: DOMRect, inHeader = false) => {
      const top = inHeader ? Math.max(box.top, 0) : Math.max(box.top, headerBottom, 0);
      const bottom = inHeader ? Math.min(box.bottom, window.innerHeight) : Math.min(box.bottom, tabTop, window.innerHeight);
      return (
        box.width > 0 &&
        bottom - top > 1 &&
        !(box.right <= ask.left || box.left >= ask.right || bottom <= ask.top || top >= ask.bottom)
      );
    };
    const roots = [document.querySelector(".cm.sd"), document.querySelector(".gx-footer"), document.querySelector(".gx-header")].filter((node): node is Element => !!node);
    for (const root of roots) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const text = node.textContent?.replace(/\s+/g, " ").trim();
        if (!text || node.parentElement?.closest(".ai-ask")) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) {
          if (overlaps(rect, !!node.parentElement?.closest(".gx-header"))) hits.push(text.slice(0, 48));
        }
      }
      for (const control of root.querySelectorAll("button, a, input, select, textarea, .cm-search, .sd-ff-race, .sd-ff-day-head, .sd-ff-day-count")) {
        if (control.closest(".ai-ask")) continue;
        const box = control.getBoundingClientRect();
        if (control.matches(".sd-ff-day-head")) {
          const count = control.querySelector(".sd-ff-day-count")?.getBoundingClientRect();
          const title = control.querySelector("span")?.getBoundingClientRect();
          if (title && overlaps(title)) hits.push((title.textContent || "day title").replace(/\s+/g, " ").trim().slice(0, 48));
          if (count && overlaps(count)) hits.push((count.textContent || "meeting count").replace(/\s+/g, " ").trim().slice(0, 48));
          continue;
        }
        if (overlaps(box, !!control.closest(".gx-header"))) {
          hits.push((control.getAttribute("aria-label") || control.textContent || control.className || control.tagName).replace(/\s+/g, " ").trim().slice(0, 48));
        }
      }
    }
    return [...new Set(hits)];
  });
}

test("Canada stays clear of Ask Stayblz AI on Entries at 390", async ({ page }) => {
  await install(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/stayblz-data");
  const canada = page.getByRole("button", { name: "Canada", exact: true });
  await expect(canada).toBeVisible();
  await expect(page.locator(".ai-ask")).toBeVisible();
  const overlap = await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find((node) => node.textContent?.trim() === "Canada")?.getBoundingClientRect();
    const ask = document.querySelector(".ai-ask")?.getBoundingClientRect();
    if (!button || !ask) return true;
    return !(button.right < ask.left || button.left > ask.right || button.bottom < ask.top || button.top > ask.bottom);
  });
  expect(overlap, "Canada does not overlap Ask Stayblz AI at 390").toBeFalsy();
  await canada.click();
  await expect(canada).toHaveAttribute("aria-pressed", "false");
});

test("Entries text and controls stay clear of Ask Stayblz AI", async ({ page }) => {
  await install(page);
  for (const width of [390, 430, 768]) {
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 844 });
    await page.goto("/stayblz-data");
    await expect(page.locator(".sd-ff-day-head")).toContainText("2 meetings");
    await expect(page.locator(".ai-ask")).toBeVisible();
    const heroSize = await page.locator(".cm.sd .cm-hero h1").evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
    expect(heroSize, `Entries hero keeps its size at ${width}`).toBeGreaterThan(30);
    const ask = await page.locator(".ai-ask").evaluate((node) => {
      const box = node.getBoundingClientRect();
      const icon = node.querySelector("canvas, svg")?.getBoundingClientRect();
      return {
        width: box.width,
        height: box.height,
        iconDx: icon ? Math.abs(icon.left + icon.width / 2 - (box.left + box.width / 2)) : 99,
        iconDy: icon ? Math.abs(icon.top + icon.height / 2 - (box.top + box.height / 2)) : 99,
      };
    });
    expect(ask.width, `Ask target width at ${width}`).toBeGreaterThanOrEqual(48);
    expect(ask.height, `Ask target height at ${width}`).toBeGreaterThanOrEqual(48);
    expect(ask.iconDx, `Ask icon centered horizontally at ${width}`).toBeLessThanOrEqual(1.5);
    expect(ask.iconDy, `Ask icon centered vertically at ${width}`).toBeLessThanOrEqual(1.5);

    const edges = await page.evaluate(() => {
      const cards = [...document.querySelectorAll(".sd-ff-meeting")].map((node) => node.getBoundingClientRect().right);
      const toolbar = document.querySelector(".sd-ff-toolbar")?.getBoundingClientRect();
      const country = document.querySelector('.sd-ff-filter[aria-label="Country"]')?.getBoundingClientRect();
      const search = document.querySelector(".sd-ff-toolbar .cm-search")?.getBoundingClientRect();
      return {
        card: Math.round(Math.max(...cards)),
        toolbar: Math.round(toolbar?.right ?? 0),
        country: Math.round(country?.right ?? 0),
        search: Math.round(search?.right ?? 0),
        toolbarInner: Math.round((toolbar?.right ?? 0) - parseFloat(getComputedStyle(document.querySelector(".sd-ff-toolbar")!).paddingRight)),
      };
    });
    expect(edges.card, `meeting card right edge matches the toolbar at ${width}`).toBe(edges.toolbar);
    expect(edges.toolbar - edges.search, `Filter tracks stays full width at ${width}`).toBeLessThanOrEqual(12);
    if (width <= 430) expect(edges.toolbar - edges.country, `country buttons stay full width at ${width}`).toBeLessThanOrEqual(12);

    await page.evaluate(() => window.scrollTo(0, 0));
    expect(await entriesAskHits(page), `Entries clear of Ask at the top, ${width}`).toEqual([]);

    await page.locator(".sd-ff-day-head").scrollIntoViewIfNeeded();
    expect(await entriesAskHits(page), `Entries clear of Ask on the day heading, ${width}`).toEqual([]);

    await page.getByRole("button", { name: "Show Del Mar races" }).click();
    await expect(page.getByRole("button", { name: /Del Mar Claiming/ })).toBeVisible();

    const maxScroll = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    for (let y = 0; y <= maxScroll; y += 80) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      expect(await entriesAskHits(page), `Entries clear of Ask at scroll ${y}, ${width}`).toEqual([]);
    }

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(page.locator(".gx-footer")).toBeVisible();
    expect(await entriesAskHits(page), `Entries clear of Ask when scrolled down, ${width}`).toEqual([]);
  }
});
