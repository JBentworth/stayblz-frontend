import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "member",
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

const consentText = "I agree Stayblz bills Claim Game at $99/month.";

function status(extra: Record<string, unknown> = {}) {
  return {
    available: true,
    hasAccess: false,
    hasConsent: false,
    hasPaymentMethod: true,
    planName: "Claim Game",
    priceCents: 9900,
    priceFormatted: "$99",
    interval: "month",
    consentVersion: "2026-12-18",
    consentText,
    billingReturnPath: "/billing/methods?returnTo=/claim-game",
    ...extra,
  };
}

const dannyEntry = {
  id: "entry-1",
  horseName: "Sample Claimer",
  sire: "Sample Sire",
  dam: "Sample Dam",
  damSire: "Sample Damsire",
  claimingPrice: 25000,
  isOptionalClaiming: true,
  track: "Sample Park",
  raceNumber: "7",
  raceDate: "2026-12-20",
  postTimeLocal: "2:15 PM",
  postTimeZone: "PT",
  reEntered: true,
  scoutBrief: {
    id: "brief-1",
    scoutAgentName: "Danny",
    summaryNotes: "Black type through the sire. Risk is the optional claim.",
    crossNotes: "Cross checked against the target stallion.",
    reEnteredNote: "In for the second time this meet.",
    publishedAt: "2026-12-18T18:00:00Z",
    equibaseUrl: "https://www.equibase.com/profiles/Results.cfm?type=Horse&refno=1",
  },
};

const board = {
  tiers: [{ label: "$25k–$49k", minPrice: 25000, maxPrice: 49999, entries: [dannyEntry] }],
  totalEntries: 1,
  tracks: ["Sample Park"],
};

const report = {
  id: "report-1",
  label: "Dec 18, 2026",
  date: "2026-12-18",
  publishedAt: "2026-12-18T18:00:00Z",
  racesScanned: 42,
  horsesScanned: 310,
  claimersScouted: 1,
  shortlisted: 0,
  watching: 0,
  coverage: "Sample Park card",
};

async function install(page: Page, mode: "gate" | "pay" | "board" | "empty" | "comp" | "missing" | "pending") {
  const consentPosts: unknown[] = [];
  const patches: { id: string; body: unknown }[] = [];
  const watchlist: Record<string, unknown>[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/ai/status") {
      return route.fulfill({ json: { available: true, configured: true, complimentary: true, hasConsent: true, subscribed: true } });
    }
    if (path === "/api/claim-game/status") {
      if (mode === "missing") return route.fulfill({ json: { ok: true } });
      if (mode === "pending") return route.fulfill({ json: status({ available: false, hasAccess: false }) });
      if (mode === "pay") return route.fulfill({ json: status({ hasPaymentMethod: false }) });
      if (mode === "comp") return route.fulfill({ json: status({ complimentary: true, hasAccess: false, hasConsent: false, hasPaymentMethod: false }) });
      if (mode === "board" || mode === "empty") return route.fulfill({ json: status({ hasAccess: true, hasConsent: true }) });
      return route.fulfill({ json: status() });
    }
    if (path === "/api/claim-game/consent" && method === "POST") {
      consentPosts.push(route.request().postDataJSON());
      if (mode === "pay") return route.fulfill({ status: 402, json: { code: "PAYMENT_METHOD_REQUIRED", returnTo: "/billing/methods?returnTo=/claim-game" } });
      return route.fulfill({ json: status({ hasAccess: true, hasConsent: true }) });
    }
    if (path === "/api/claim-game/reports") {
      return route.fulfill({ json: { reports: mode === "board" || mode === "comp" ? [report] : [] } });
    }
    if (path === "/api/claim-game/picks") {
      return route.fulfill({ status: 404, json: { error: "Not found" } });
    }
    if (path === "/api/claim-game/board") {
      return route.fulfill({ json: mode === "board" || mode === "comp" ? board : { tiers: [], totalEntries: 0, emptyReason: "Danny's first Claimers Report hasn't been published yet." } });
    }
    if (path === "/api/claim-game/profile") return route.fulfill({ json: { profile: {} } });
    if (path === "/api/claim-game/watchlist" && method === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      const item = {
        id: "watch-1",
        horseKey: "sample-claimer|2026-12-20|sample-park",
        horseName: body.horseName,
        raceDate: body.raceDate ?? dannyEntry.raceDate,
        raceNumber: body.raceNumber ?? dannyEntry.raceNumber,
        trackName: body.track ?? dannyEntry.track,
        alertBeforePost: body.postTimeAlert === true || body.alertBeforePost === true,
        notes: "",
      };
      watchlist.splice(0, watchlist.length, item);
      return route.fulfill({ status: 201, json: { item } });
    }
    if (path.startsWith("/api/claim-game/watchlist/") && method === "PATCH") {
      const id = path.split("/").pop() ?? "";
      const body = route.request().postDataJSON() as Record<string, unknown>;
      const current = watchlist.find((row) => row.id === id);
      if (!current) return route.fulfill({ status: 404, json: { code: "watchlist_not_found" } });
      if (body.postTimeAlert !== undefined || body.alertBeforePost !== undefined) {
        current.alertBeforePost = body.postTimeAlert === true || body.alertBeforePost === true;
      }
      if (typeof body.notes === "string") current.notes = body.notes;
      return route.fulfill({ json: { item: current } });
    }
    if (path.startsWith("/api/claim-game/watchlist/") && method === "DELETE") {
      const id = path.split("/").pop() ?? "";
      const index = watchlist.findIndex((row) => row.id === id);
      if (index < 0) return route.fulfill({ status: 404, json: { code: "watchlist_not_found" } });
      watchlist.splice(index, 1);
      await new Promise((resolve) => setTimeout(resolve, 1200));
      return route.fulfill({ status: 204, body: "" });
    }
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: { items: watchlist } });
    if (path.startsWith("/api/claim-game/scout-briefs/") && method === "PATCH") {
      patches.push({ id: path.split("/").pop() ?? "", body: route.request().postDataJSON() });
      return route.fulfill({ json: { brief: { status: (route.request().postDataJSON() as { status?: string }).status } } });
    }
    if (path === "/api/my-racing/virtual" && method === "POST") return route.fulfill({ json: { horse: { id: "virtual-1", name: "Sample Claimer" } } });
    if (path === "/api/my-racing/virtual/virtual-1/alerts") return route.fulfill({ json: { alertsOn: true } });
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [] } });
    return route.fulfill({ json: {} });
  });
  return { consentPosts, patches };
}

async function themesAndWidths(page: Page) {
  for (const theme of ["light", "dark"] as const) {
    if (theme === "dark") await page.getByRole("switch", { name: "Dark mode" }).click();
    for (const width of [390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 900 });
      await tapsAndOverflow(page);
    }
  }
}

async function tapsAndOverflow(page: Page) {
  const box = await page.evaluate(() => {
    const doc = document.documentElement;
    const small: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(".cg-page button, .cg-page a")) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      if (rect.width < 44 || rect.height < 44) small.push(`${el.innerText.replace(/\s+/g, " ").trim().slice(0, 40)} ${Math.round(rect.width)}x${Math.round(rect.height)}`);
    }
    return { overflow: doc.scrollWidth - doc.clientWidth, small };
  });
  expect(box.overflow, box.small.join("\n")).toBeLessThanOrEqual(1);
  expect(box.small, box.small.join("\n")).toEqual([]);
}

test("the gate shows $99/month and records consent", async ({ page }) => {
  const api = await install(page, "gate");
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Claim Game", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What's Included in Claim Game", level: 2 })).toBeVisible();
  await expect(page.locator(".cg-price")).toHaveText("$99/month");
  await expect(page.getByText("Stayblz subscription", { exact: true })).toBeVisible();
  await expect(page.getByText("Cancel anytime.")).toBeVisible();
  for (const title of [
    "Daily US & Canada Entries & Results Scan",
    "Deep Pedigree & Broodmare Scouting",
    "Honest Verification Flags",
    "Barn Shortlist & Management Dashboard",
    "One-Tap Virtual Stayblz Tracking",
  ]) {
    await expect(page.getByRole("heading", { name: title, level: 3 })).toBeVisible();
  }
  await expect(page.getByText("$50k+", { exact: true })).toBeVisible();
  await expect(page.getByText("Not checked", { exact: true })).toBeVisible();
  await expect(page.getByText("Dismissed", { exact: true })).toBeVisible();
  const unlock = page.getByRole("button", { name: "Unlock Claim Game" });
  await expect(unlock).toBeDisabled();
  await expect(page.locator(".cg-go")).toHaveCount(1);
  await themesAndWidths(page);
  await page.getByRole("checkbox", { name: /I agree/ }).click();
  await unlock.click();
  await expect.poll(() => api.consentPosts).toEqual([{ accepted: true, consentVersion: "2026-12-18" }]);
  await expect(page.getByRole("tab", { name: "Top 20 Picks" })).toBeVisible();
  await expect(page.locator(".cg-price")).toHaveCount(0);
});

test("a missing card goes to billing and comes back to Claim Game", async ({ page }) => {
  await install(page, "pay");
  await page.goto("/claim-game");
  await expect(page.locator(".cg-price")).toHaveText("$99/month");
  const add = page.getByRole("link", { name: "Add a card or bank account" });
  await expect(add).toHaveAttribute("href", "/billing/methods?returnTo=/claim-game");
  await expect(page.locator(".cg-go")).toHaveCount(1);
  await themesAndWidths(page);
});

test("Danny's report is manageable and stays inside the viewport", async ({ page }) => {
  const api = await install(page, "board");
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Top 20 Value Picks of the Week" })).toBeVisible();
  await expect(page.getByText("Sample Claimer")).toBeVisible();
  await expect(page.getByText("Black type through the sire. Risk is the optional claim.")).toBeVisible();
  await expect(page.getByText("Sample Sire × Sample Dam, by Sample Damsire")).toBeVisible();
  await expect(page.getByText("Not checked: sales, vet")).toBeVisible();
  await expect(page.getByText("Panther Island")).toHaveCount(0);
  await expect(page.getByText("Stayblz Pro")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Filters" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Load more" })).toHaveCount(0);
  await page.getByRole("button", { name: "Watch & Alert" }).click();
  await expect(page.getByRole("button", { name: "Watching" })).toBeVisible();
  await page.getByRole("tab", { name: /My Targets/ }).click();
  await expect(page.getByText("Sample Claimer")).toBeVisible();
  await expect(page.getByRole("button", { name: /Alert on/ })).toBeVisible();
  await page.getByRole("button", { name: /Alert on/ }).click();
  await expect(page.getByRole("button", { name: /Alert off/ })).toBeVisible();
  await page.getByRole("button", { name: "Targeting" }).click();
  await expect.poll(() => api.patches).toEqual([{ id: "brief-1", body: { status: "shortlisted" } }]);
  await expect(page.getByRole("button", { name: "Targeting" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("No targets yet.")).toBeVisible({ timeout: 500 });
  await page.getByRole("tab", { name: "Top 20 Picks" }).click();
  await page.getByRole("button", { name: "Watch & Alert" }).click();
  await expect(page.getByRole("button", { name: "Watching" })).toBeVisible();
  await page.getByRole("button", { name: "Watching" }).click();
  await expect(page.getByRole("button", { name: "Watch & Alert" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What's Included in Claim Game" })).toHaveCount(0);
  await page.getByRole("button", { name: "What's included" }).click();
  await expect(page.getByRole("heading", { name: "What's Included in Claim Game", level: 2 })).toBeVisible();
  await expect(page.locator(".cg-price")).toHaveCount(0);
  await expect(page.locator(".cg-go")).toHaveCount(0);
  await themesAndWidths(page);
});

test("the first Danny report is not invented", async ({ page }) => {
  await install(page, "empty");
  await page.goto("/claim-game");
  await expect(page.getByText("Danny's first Claimers Report hasn't been published yet.")).toBeVisible();
  await expect(page.getByText("Not published")).toHaveCount(0);
  await expect(page.getByText("No results")).toHaveCount(0);
  await expect(page.getByText("Sample Claimer")).toHaveCount(0);
  await expect(page.getByText("Scouted by Danny")).toHaveCount(0);
});

test("complimentary access skips the paywall", async ({ page }) => {
  await install(page, "comp");
  await page.goto("/claim-game");
  await expect(page.getByText("Complimentary access")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Top 20 Picks" })).toBeVisible();
  await expect(page.getByText("Sample Claimer")).toBeVisible();
  await expect(page.locator(".cg-price")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Unlock Claim Game" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Add a card or bank account" })).toHaveCount(0);
  await page.getByRole("button", { name: "What's included" }).click();
  await expect(page.getByRole("heading", { name: "Daily US & Canada Entries & Results Scan", level: 3 })).toBeVisible();
  await expect(page.getByText("No subscription charge on this account.")).toBeVisible();
  await expect(page.locator(".cg-price")).toHaveCount(0);
  await themesAndWidths(page);
});

test("the value explainer stays on the fallback", async ({ page }) => {
  await install(page, "missing");
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Claim Game is on the way" })).toBeVisible();
  await expect(page.getByText("Nothing is listed until that board is on.")).toBeVisible();
  await expect(page.locator(".cg-price")).toHaveCount(0);
  await expect(page.getByText("Sample Claimer")).toHaveCount(0);
  await expect(page.locator(".cg-go")).toHaveCount(0);
  await themesAndWidths(page);
});

test("a closed account still shows what Claim Game includes", async ({ page }) => {
  await install(page, "pending");
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Claim Game is on the way" })).toBeVisible();
  await expect(page.locator(".cg-price")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Unlock Claim Game" })).toHaveCount(0);
  await expect(page.getByText("Sample Claimer")).toHaveCount(0);
});

test("Ask Stayblz AI stays clear of Claim Game cards on a phone", async ({ page }) => {
  await install(page, "board");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Top 20 Value Picks of the Week" })).toBeVisible();
  const ask = page.getByRole("button", { name: "Ask Stayblz AI" });
  await expect(ask).toBeVisible();
  await expect(ask).toHaveClass(/is-compact/);
  await page.locator(".cg-pick").last().scrollIntoViewIfNeeded();
  const overlap = await page.evaluate(() => {
    const pill = document.querySelector(".ai-ask")?.getBoundingClientRect();
    if (!pill) return ["missing Ask Stayblz AI"];
    const hits: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(".cg-pick-name, .cg-why-copy, .cg-pick-actions, .cg-watch, .cg-quiet-link, .cg-status-btn")) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      const covered = !(rect.right < pill.left || rect.left > pill.right || rect.bottom < pill.top || rect.top > pill.bottom);
      if (covered) hits.push((el.innerText || el.className).replace(/\s+/g, " ").trim().slice(0, 48));
    }
    return hits;
  });
  expect(overlap).toEqual([]);
});

test("Claim Game is in the menu on a phone", async ({ page }) => {
  await install(page, "gate");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("link", { name: "Claim Game", exact: true })).toBeVisible();
  await expect(page.locator(".cg-nav-pro").first()).toHaveText("PRO");
});
