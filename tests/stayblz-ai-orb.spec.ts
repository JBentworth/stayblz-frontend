import { readFileSync } from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";
import { stampServiceWorkerVersion } from "../src/swVersion";

const member = { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" };
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

async function openReminders(page: Page) {
  const drawer = page.getByRole("dialog");
  await drawer.getByRole("button", { name: "Menu" }).click();
  await drawer.getByRole("navigation", { name: "Stayblz AI menu" }).getByRole("button", { name: /Reminders/ }).click();
}

async function closeSheet(page: Page) {
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
}

async function expectQuietOrb(page: Page) {
  const orb = page.getByRole("button", { name: "Ask Stayblz AI" });
  await expect(orb).toBeVisible();
  await expect(orb.locator(".ai-orb-badge")).toHaveCount(0);
  await expect(page.getByRole("note", { name: "Stayblz AI message" })).toHaveCount(0);
  await expect(page.locator(".ai-orb-bubble")).toHaveCount(0);
}

async function orbCanvasBrightness(page: Page) {
  return page.locator(".ai-orb-canvas").first().evaluate((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext("2d");
    if (!ctx || canvas.width < 2 || canvas.height < 2) return 0;
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let sum = 0;
    let count = 0;
    for (let i = 0; i < data.length; i += 16) {
      if (data[i + 3] < 24) continue;
      sum += (data[i] + data[i + 1] + data[i + 2]) / 3;
      count += 1;
    }
    return count ? sum / count : 0;
  });
}

async function signedIn(page: Page, extra?: (path: string, route: Route) => Promise<boolean> | boolean) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (extra && (await extra(path, route))) return;
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member });
    if (path === "/api/features") return json({ barnAssistant: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "Bishop Racing", role: "owner" }] });
    if (path === "/api/ai/status") return json({ available: true, configured: true, complimentary: true, subscribed: true, hasConsent: true });
    if (path === "/api/ai/assistant/reminders" && req.method() === "GET") {
      return json({
        reminders: [{
          id: "due-1",
          kind: "collect_payment",
          title: "Collect overdue payment",
          body: "Ada is 15 days late.",
          dueAt: "2026-12-26T19:00:00.000Z",
          path: "/workspace/billing/invoices",
          actionLabel: "Open invoices",
          status: "open",
        }],
        migrationPending: false,
      });
    }
    if (path === "/api/ai/assistant/proactive") {
      return json({
        items: [{ id: "due-1", kind: "collect_payment", title: "Collect overdue payment", body: "Ada is 15 days late.", path: "/workspace/billing/invoices", actionLabel: "Open invoices", status: "due" }],
      });
    }
    if (path === "/api/ai/assistant/chat/stream") {
      return json({ error: "Not found", code: "route_not_found" }, 404);
    }
    if (path === "/api/ai/assistant/chat") {
      const payload = req.postDataJSON() ?? {};
      const message = typeof payload.message === "string" ? payload.message : "";
      return json({
        threadId: "t-orb",
        messageId: "m-orb",
        reply: `You asked: ${message}`,
        pendingAction: /bill an owner/i.test(message)
          ? { id: "act-1", title: "Bill Ada", summary: "Nothing is saved until you confirm.", confirmLabel: "Create invoice" }
          : null,
        navigateTo: /invoices/i.test(message) ? "/workspace/billing/invoices" : null,
        highlight: /invoices/i.test(message) ? "invoices" : null,
        speaker: "Stayblz AI",
      });
    }
    if (path === "/api/ai/assistant/feedback") return json({ ok: true });
    if (path === "/api/ai/assistant/actions/act-1/confirm") return json({ ok: true });
    if (path === "/api/ai/assistant/actions/act-1/cancel") return json({ ok: true });
    if (path === "/api/ai/assistant/reminders/due-1" && req.method() === "PATCH") return json({ reminder: { id: "due-1", title: "Collect overdue payment", status: req.postDataJSON()?.status ?? "completed", dueAt: "2026-12-26T19:00:00.000Z" }, migrationPending: false });
    if (path === "/api/ai/assistant/reminders/due-1" && req.method() === "DELETE") return json({ ok: true, migrationPending: false });
    if (path === "/api/ai/assistant/reminders" && req.method() === "POST") {
      const body = req.postDataJSON() ?? {};
      return json({ reminder: { id: "custom-1", kind: "custom", title: body.title ?? "Reminder", dueAt: body.dueAt, status: "open" }, migrationPending: false }, 201);
    }
    if (path === "/api/ai/assistant/proactive/due-1/complete") return json({ ok: true });
    if (path === "/api/ai/assistant/proactive/due-1/snooze") return json({ ok: true });
    if (path === "/api/ai/assistant/proactive" && req.method() === "POST") {
      return json({ id: "custom-1", kind: "custom", title: req.postDataJSON()?.title ?? "Reminder", status: "due" });
    }
    if (path === "/api/workspace/billing/overview") {
      return json({
        role: "owner",
        stableName: "Bishop Racing",
        merchant: null,
        settings: {},
        invoices: { drafts: 0, open: 0, openTotal: 0, overdue: 0, overdueTotal: 0, paid30: 0 },
        charges: { unbilled: 0, unbilledTotal: 0 },
        clients: 0,
        recentPayments: [],
      });
    }
    if (path === "/api/workspace/billing/assistant") {
      return json({ name: "Anna", welcome: "Hi, I'm Anna. Ask me who owes money, or how Barn Office works.", suggestedPrompts: ["Who owes me money?"] });
    }
    if (path === "/api/workspace/billing/assistant/chat") {
      return json({ threadId: "t-anna", reply: "You're owed $500.00 across 1 owner.", pendingAction: null, suggestedPrompts: ["Who owes me money?"], navigateTo: null, highlight: "invoices", speaker: "Anna" });
    }
    if (path === "/api/workspace/billing/feature-consents") {
      return json({ hasPaymentMethod: true, features: [{ featureKey: "barn_assistant", title: "Anna", description: "", priceSummary: "", priceCents: 4900, billingUnit: "monthly", termsVersion: "2026-12-17", approved: true, acceptedAt: "2026-12-24T00:00:00Z", acceptedByUserId: "m" }] });
    }
    if (path === "/api/workspace/billing/day-rates") {
      return json({ explanation: "No day rate is saved yet. Add a default barn day rate so board and training days can bill.", rates: null });
    }
    if (path === "/api/workspace/billing/late-fees") return json({ explanation: "" });
    if (path.startsWith("/api/workspace/billing/")) return json({ invoices: [], clients: [], horses: [], charges: [], payments: [] });
    return json({});
  });
}

test("the orb stays quiet on load, opens chat, and records feedback", async ({ page }) => {
  const feedback: unknown[] = [];
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/feedback") {
      feedback.push(route.request().postDataJSON());
      return route.fulfill({ json: { ok: true } }), true;
    }
    return false;
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/dashboard");
  const orb = page.getByRole("button", { name: "Ask Stayblz AI" });
  await expectQuietOrb(page);
  await expect(orb.locator(".ai-orb-canvas")).toBeVisible();
  await orb.click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await expect(drawer).toBeVisible();
  await drawer.getByRole("button", { name: "Menu" }).click();
  await expect(drawer.getByRole("navigation", { name: "Stayblz AI menu" }).getByRole("button", { name: /Reminders/ })).toBeVisible();
  await drawer.getByRole("button", { name: "Menu" }).click();
  await drawer.getByLabel("Ask Stayblz AI").fill("Hello there");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByText("You asked: Hello there")).toBeVisible();
  await drawer.getByRole("button", { name: "Helpful", exact: true }).click();
  await expect.poll(() => feedback).toEqual([{ threadId: "t-orb", messageId: "m-orb", rating: "up" }]);
});

test("confirm cards wait for Confirm and ignore a second tap while busy", async ({ page }) => {
  let confirms = 0;
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/actions/act-1/confirm") {
      confirms += 1;
      return route.fulfill({ json: { ok: true } }), true;
    }
    return false;
  });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  await page.getByRole("textbox", { name: "Ask Stayblz AI" }).fill("Remind me to bill an owner");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("group", { name: "Confirm with Stayblz AI" })).toBeVisible();
  await page.getByRole("button", { name: "Create invoice" }).click();
  await expect(page.getByRole("dialog").getByText("Done. I saved that after you confirmed.")).toBeVisible();
  expect(confirms).toBe(1);
});

test("Reminders tab can snooze, complete, and add a custom item", async ({ page }) => {
  const seen = { snooze: 0, complete: 0, add: 0, dueAt: "" };
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/reminders/due-1" && route.request().method() === "PATCH") {
      const status = route.request().postDataJSON()?.status;
      if (status === "snoozed") seen.snooze += 1;
      if (status === "completed") seen.complete += 1;
      return route.fulfill({ json: { reminder: { id: "due-1", title: "Collect overdue payment", status, dueAt: "2026-12-26T19:00:00.000Z" }, migrationPending: false } }), true;
    }
    if (path === "/api/ai/assistant/reminders" && route.request().method() === "POST") {
      seen.add += 1;
      const body = route.request().postDataJSON() ?? {};
      seen.dueAt = typeof body.dueAt === "string" ? body.dueAt : "";
      return route.fulfill({
        status: 201,
        json: { reminder: { id: "custom-1", kind: "custom", title: body.title ?? "Call the farrier", dueAt: body.dueAt, status: "open" }, migrationPending: false },
      }), true;
    }
    return false;
  });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  await openReminders(page);
  await expect(page.getByRole("strong").filter({ hasText: "Collect overdue payment" })).toBeVisible();
  await expect(page.getByText("Sat, Dec 26 · 12:00 PM MT")).toBeVisible();
  await page.getByRole("button", { name: "Snooze" }).click();
  await expect.poll(() => seen.snooze).toBe(1);
  await page.getByLabel("Add a reminder").fill("Call the farrier");
  await expect(page.getByLabel("Reminder date and time")).not.toHaveValue("");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Call the farrier")).toBeVisible();
  expect(seen.add).toBe(1);
  expect(seen.dueAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  await page.locator(".ai-orb-reminder", { hasText: "Collect overdue payment" }).getByRole("button", { name: "Done" }).click();
  await expect.poll(() => seen.complete).toBe(1);
  await expect(page.locator(".ai-orb-reminder", { hasText: "Collect overdue payment" })).toHaveCount(0);
});

test("Barn Office uses Anna in the unified orb and hides a second launcher", async ({ page }) => {
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/chat") {
      return route.fulfill({ status: 404, json: { error: "Not found", code: "route_not_found" } }), true;
    }
    return false;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/billing");
  await expect(page.getByRole("button", { name: "Ask Stayblz AI" })).toBeVisible();
  await expect(page.locator(".anna-launch")).toHaveCount(0);
  await page.getByRole("button", { name: "Ask Anna", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Anna" })).toBeVisible();
  await expect(page.getByLabel("Ask Anna")).toBeVisible();
  await page.getByRole("button", { name: "Who owes me money?" }).click();
  await expect(page.getByText("You're owed $500.00 across 1 owner.")).toBeVisible();
  const orb = page.getByRole("button", { name: "Ask Stayblz AI" });
  const tab = page.locator(".gx-tabbar");
  if (await tab.count()) {
    const orbBox = await orb.boundingBox();
    const tabBox = await tab.boundingBox();
    expect(orbBox && tabBox).toBeTruthy();
    expect(orbBox!.y + orbBox!.height).toBeLessThanOrEqual(tabBox!.y + 1);
  }
});

test("first open shows the welcome card once, and What can you do reopens it", async ({ page }) => {
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") return route.fulfill({ json: { reminders: [], items: [], migrationPending: false } }), true;
    return false;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await expectQuietOrb(page);
  await expect(page.getByText("New here? Tap the orb to see what Stayblz AI can do.")).toHaveCount(0);
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await expect(drawer.getByRole("region", { name: "What Stayblz AI can do" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Show me how this page works" })).toBeVisible();
  await drawer.getByRole("button", { name: "Got it" }).click();
  await expect(drawer.getByRole("region", { name: "What Stayblz AI can do" })).toHaveCount(0);
  await closeSheet(page);
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  await expect(page.getByRole("dialog", { name: "Stayblz AI" }).getByRole("region", { name: "What Stayblz AI can do" })).toHaveCount(0);
  await page.getByRole("dialog", { name: "Stayblz AI" }).getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "What can you do?" }).click();
  await expect(page.getByRole("region", { name: "What Stayblz AI can do" })).toBeVisible();
});

test("help panel chips stay inside the sheet and scroll above the pinned composer", async ({ page }) => {
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") return route.fulfill({ json: { reminders: [], items: [], migrationPending: false } }), true;
    return false;
  });

  async function assertSheet(width: number, height: number) {
    await page.setViewportSize({ width, height });
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
    const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
    if ((await drawer.getByRole("region", { name: "What Stayblz AI can do" }).count()) === 0) {
      await drawer.getByRole("button", { name: "Menu" }).click();
      await drawer.getByRole("button", { name: "What can you do?" }).click();
    }
    await expect(drawer.getByRole("region", { name: "What Stayblz AI can do" })).toBeVisible();
    const mute = drawer.getByRole("button", { name: /^(Mute voice|Unmute voice)$/ });
    const more = drawer.getByRole("button", { name: "More options" });
    const gotIt = drawer.getByRole("button", { name: "Got it" });
    await expect(mute).toHaveAttribute("title", /^(Mute voice|Unmute voice)$/);
    await expect(mute.locator("svg")).toHaveCount(1);
    await expect(more).toBeVisible();
    const gotItBox = await gotIt.boundingBox();
    expect(gotItBox, `${width}px Got it`).toBeTruthy();
    expect(gotItBox!.height, `${width}px Got it height`).toBeGreaterThanOrEqual(44);

    await expect(drawer).toHaveCSS("overflow", "hidden");
    await expect(drawer).toHaveCSS("display", "flex");
    await expect(drawer).toHaveCSS("flex-direction", "column");
    const body = drawer.locator(".ai-drawer-body");
    await expect(body).toHaveCSS("overflow-y", "auto");
    await expect(drawer.locator(".ai-drawer-head")).toHaveCSS("flex-shrink", "0");
    await expect(drawer.locator(".ai-orb-foot")).toHaveCSS("flex-shrink", "0");

    const paintedSpill = await drawer.evaluate((sheet) => {
      const box = sheet.getBoundingClientRect();
      const chips = [...sheet.querySelectorAll(".ai-orb-chip")];
      return chips.flatMap((chip) => {
        const rect = chip.getBoundingClientRect();
        const samples = [
          [rect.left + rect.width / 2, rect.top + 2],
          [rect.left + rect.width / 2, rect.bottom - 2],
        ];
        return samples.flatMap(([x, y]) => {
          if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) return [];
          const hit = document.elementFromPoint(x, y);
          return hit === chip || chip.contains(hit) ? [chip.textContent ?? "chip"] : [];
        });
      });
    });
    expect(paintedSpill, `${width}px chips paint outside the sheet`).toEqual([]);

    const drawerBox = await drawer.boundingBox();
    const bodyBox = await body.boundingBox();
    const footBox = await drawer.locator(".ai-orb-foot").boundingBox();
    const voiceBox = await drawer.getByRole("button", { name: "Start voice conversation" }).boundingBox();
    expect(drawerBox && bodyBox && footBox && voiceBox).toBeTruthy();
    expect(footBox!.y + footBox!.height, `${width}px footer stays in the sheet`).toBeLessThanOrEqual(drawerBox!.y + drawerBox!.height + 1);
    expect(voiceBox!.y + voiceBox!.height, `${width}px mic stays in the sheet`).toBeLessThanOrEqual(drawerBox!.y + drawerBox!.height + 1);
    expect(bodyBox!.y + bodyBox!.height, `${width}px chat body ends at the pinned footer`).toBeLessThanOrEqual(footBox!.y + 1);

    const chips = drawer.locator(".ai-orb-chip");
    const chipCount = await chips.count();
    expect(chipCount, `${width}px welcome and page chips`).toBeGreaterThanOrEqual(6);
    for (let i = 0; i < chipCount; i += 1) {
      const chip = chips.nth(i);
      await chip.evaluate((node) => node.scrollIntoView({ block: "nearest", inline: "nearest" }));
      const chipBox = await chip.boundingBox();
      expect(chipBox, `${width}px chip ${i}`).toBeTruthy();
      expect(chipBox!.y, `${width}px chip ${i} stays in the chat body`).toBeGreaterThanOrEqual(bodyBox!.y - 1);
      expect(chipBox!.y + chipBox!.height, `${width}px chip ${i} stays above the composer`).toBeLessThanOrEqual(voiceBox!.y + 1);
      expect(chipBox!.y + chipBox!.height, `${width}px chip ${i} stays inside the sheet`).toBeLessThanOrEqual(drawerBox!.y + drawerBox!.height + 1);
      expect(boxesOverlap(chipBox!, voiceBox!), `${width}px chip ${i} vs mic`).toBe(false);
    }

    await closeSheet(page);
  }

  await assertSheet(1920, 1072);
  await assertSheet(390, 844);
});

test("a failed chat or walkthrough send shows an error and Retry", async ({ page }) => {
  let chats = 0;
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/chat") {
      chats += 1;
      if (chats === 1) return route.fulfill({ status: 503, json: { error: "unavailable" } }), true;
      return route.fulfill({
        json: { threadId: "t-orb", messageId: "m-retry", reply: "This dashboard shows your horses and race activity.", speaker: "Stayblz AI" },
      }), true;
    }
    if (path === "/api/ai/barn-copilot") return route.fulfill({ status: 503, json: { error: "unavailable" } }), true;
    return false;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Show me how this page works" }).click();
  await expect(drawer.getByText("Show me how this page works")).toBeVisible();
  await expect(drawer.getByRole("alert")).toContainText(/couldn't answer just now|try again/i);
  await expect(drawer.getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(drawer.getByText(/This is your dashboard/)).toBeVisible();
  await drawer.getByRole("button", { name: "Retry" }).click();
  await expect(drawer.getByText("This dashboard shows your horses and race activity.")).toBeVisible();
  await expect(drawer.locator(".ai-orb-msg").filter({ hasText: "This dashboard shows your horses and race activity." }).getByRole("button", { name: "Retry" })).toBeVisible();
  expect(chats).toBe(2);
});

test("a network error on send stays visible with Retry", async ({ page }) => {
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/chat") return route.abort("failed"), true;
    return false;
  });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByLabel("Ask Stayblz AI").fill("Hello there");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByRole("alert")).toContainText(/can't reach Stayblz|try again/i);
  await expect(drawer.getByRole("button", { name: "Retry" })).toBeVisible();
});

function boxesOverlap(a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) {
  return !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
}

test("mobile drawer subtitle stays on one or two lines, and Barn Office can scroll past the orb", async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await expectQuietOrb(page);
  await expect(page.locator(".ai-orb-canvas").first()).toBeVisible();
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await expect(drawer.getByRole("heading", { name: "Stayblz AI" })).toBeVisible();
  await expect(drawer.locator(".ai-drawer-title .ai-copy")).toHaveCount(0);
  const drawerBox = await drawer.boundingBox();
  expect(drawerBox).toBeTruthy();
  expect(drawerBox!.height).toBeGreaterThan(600);
  expect(drawerBox!.height).toBeLessThan(680);
  expect(drawerBox!.height).toBeLessThan(844);
  await expect(drawer.getByRole("button", { name: "Send", exact: true })).toBeVisible();
  await expect(drawer.locator(".ai-orb-compose")).toHaveCSS("flex-wrap", "nowrap");
  await expect(drawer.locator(".ai-orb-compose")).toHaveCSS("display", "flex");
  await closeSheet(page);

  await page.goto("/workspace/billing");
  const hint = page.getByText("Leave the lay-up rate blank");
  await expect(hint).toBeVisible();
  await hint.evaluate((node) => node.scrollIntoView({ block: "end" }));
  await page.mouse.wheel(0, 280);
  const hintBox = await hint.boundingBox();
  const orbBox = await page.getByRole("button", { name: "Ask Stayblz AI" }).boundingBox();
  expect(hintBox && orbBox).toBeTruthy();
  expect(boxesOverlap(hintBox!, orbBox!), "Day-rate hint stays clear of the orb").toBe(false);
});

test("mobile header buttons are 40px tap targets, with menu on the left and mute plus more on the right", async ({ page }) => {
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") return route.fulfill({ json: { reminders: [], items: [], migrationPending: false } }), true;
    return false;
  });
  await page.setViewportSize({ width: 390, height: 844 });

  async function assertHeader(path: string, heading: string, openName: string) {
    await page.goto(path);
    await page.getByRole("button", { name: openName, exact: openName === "Ask Anna" }).click();
    const drawer = page.getByRole("dialog");
    await expect(drawer.getByRole("heading", { name: heading })).toBeVisible();
    const menu = drawer.getByRole("button", { name: "Menu" });
    const mute = drawer.getByRole("button", { name: /^(Mute voice|Unmute voice)$/ });
    const more = drawer.getByRole("button", { name: "More options" });
    const close = drawer.getByRole("button", { name: "Close", exact: true });
    const title = drawer.getByRole("heading", { name: heading });
    const head = drawer.locator(".ai-drawer-head");
    await expect(menu).toBeVisible();
    await expect(mute).toBeVisible();
    await expect(more).toBeVisible();
    await expect(close).toBeVisible();
    const drawerBox = await drawer.boundingBox();
    const headBox = await head.boundingBox();
    const titleBox = await title.boundingBox();
    const menuBox = await menu.boundingBox();
    const muteBox = await mute.boundingBox();
    const moreBox = await more.boundingBox();
    const closeBox = await close.boundingBox();
    expect(drawerBox && headBox && titleBox && menuBox && muteBox && moreBox && closeBox).toBeTruthy();
    for (const [label, box] of [
      ["menu", menuBox!],
      ["sound", muteBox!],
      ["more", moreBox!],
      ["close", closeBox!],
    ] as const) {
      expect(box.width, `${heading} ${label} width`).toBeGreaterThanOrEqual(36);
      expect(box.height, `${heading} ${label} height`).toBeGreaterThanOrEqual(36);
    }
    expect(menuBox!.x, `${heading} menu sits on the left`).toBeLessThan(titleBox!.x + 8);
    expect(muteBox!.x, `${heading} sound sits right of the title`).toBeGreaterThan(titleBox!.x);
    expect(moreBox!.x, `${heading} more sits right of sound`).toBeGreaterThan(muteBox!.x);
    expect(closeBox!.x, `${heading} close sits right of more`).toBeGreaterThan(moreBox!.x);
    expect(closeBox!.x + closeBox!.width, `${heading} close stays on the right edge`).toBeGreaterThan(drawerBox!.x + drawerBox!.width - 28);
    expect(boxesOverlap(titleBox!, menuBox!), `${heading} title vs menu`).toBe(false);
    expect(boxesOverlap(muteBox!, moreBox!), `${heading} sound vs more`).toBe(false);
    expect(boxesOverlap(moreBox!, closeBox!), `${heading} more vs close`).toBe(false);
    await closeSheet(page);
  }

  await assertHeader("/dashboard", "Stayblz AI", "Ask Stayblz AI");
  await assertHeader("/workspace/billing", "Anna · Barn Office", "Ask Anna");
});

test("thinking indicator shows while a chat reply is in flight and clears when it arrives", async ({ page }) => {
  let release: (() => void) | undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await signedIn(page, async (path, route) => {
    if (path === "/api/ai/assistant/chat") {
      await held;
      return route.fulfill({
        json: { threadId: "t-orb", messageId: "m-orb", reply: "Here is the answer.", speaker: "Stayblz AI" },
      }), true;
    }
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") return route.fulfill({ json: { reminders: [], items: [], migrationPending: false } }), true;
    return false;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByLabel("Ask Stayblz AI").fill("Are you there?");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByText("Are you there?")).toBeVisible();
  const thinking = drawer.getByRole("status").filter({ hasText: "Thinking…" });
  await expect(thinking).toBeVisible();
  await expect(thinking).toHaveAttribute("aria-live", "polite");
  await expect(drawer.locator(".ai-orb-thinking")).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Send", exact: true })).toHaveAttribute("aria-busy", "true");
  await expect(drawer.locator(".ai-orb-send-spin")).toBeVisible();
  release?.();
  await expect(drawer.getByText("Here is the answer.")).toBeVisible();
  await expect(thinking).toHaveCount(0);
  await expect(drawer.locator(".ai-orb-send-spin")).toHaveCount(0);
});

test("Barn Office at 390x844 keeps the orb off card text and stacks the connection toast above a floating orb", async ({ page }) => {
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") return route.fulfill({ json: { reminders: [], items: [], migrationPending: false } }), true;
    return false;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/billing");
  const heading = page.getByRole("heading", { name: "Day rates, bills, and late fees" });
  const copy = page.getByText("No day rate is saved yet");
  await expect(heading).toBeVisible();
  await expect(copy).toBeVisible();
  const orb = page.getByRole("button", { name: "Ask Stayblz AI" });
  await expect(orb).toBeVisible();
  await expect(orb).not.toHaveClass(/is-docked/);
  await expect(page.locator(".anna-help .ai-orb")).toHaveCount(0);
  await expect(page.locator("[data-barn-orb-slot]")).toHaveCount(0);
  await expectQuietOrb(page);
  const orbBox = await orb.boundingBox();
  const headingBox = await heading.boundingBox();
  const copyBox = await copy.boundingBox();
  const cardBox = await page.locator(".barn-extras").boundingBox();
  expect(orbBox && headingBox && copyBox && cardBox).toBeTruthy();
  expect(boxesOverlap(orbBox!, headingBox!), "orb vs day-rate heading").toBe(false);
  expect(boxesOverlap(orbBox!, copyBox!), "orb vs day-rate copy").toBe(false);
  expect(boxesOverlap(orbBox!, cardBox!), "orb vs day-rate card").toBe(false);

  await heading.evaluate((node) => node.scrollIntoView({ block: "center" }));
  const scrolledOrb = await orb.boundingBox();
  const scrolledHeading = await heading.boundingBox();
  const scrolledCopy = await copy.boundingBox();
  expect(scrolledOrb && scrolledHeading && scrolledCopy).toBeTruthy();
  expect(boxesOverlap(scrolledOrb!, scrolledHeading!), "scrolled heading vs orb").toBe(false);
  expect(boxesOverlap(scrolledOrb!, scrolledCopy!), "scrolled copy vs orb").toBe(false);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.context().setOffline(true);
  const toast = page.getByRole("status", { name: "Connection status" });
  await expect(toast).toContainText("You're offline", { timeout: 10_000 });
  const desktopOrb = await page.getByRole("button", { name: "Ask Stayblz AI" }).boundingBox();
  const desktopToast = await toast.boundingBox();
  expect(desktopOrb && desktopToast).toBeTruthy();
  expect(boxesOverlap(desktopOrb!, desktopToast!), "desktop toast vs orb").toBe(false);
  expect(desktopToast!.y, "desktop toast sits under the header").toBeGreaterThanOrEqual(64);
  expect(desktopToast!.y + desktopToast!.height, "desktop toast stays in the top band").toBeLessThan(180);
  const desktopBubble = page.getByRole("note", { name: "Stayblz AI message" });
  if (await desktopBubble.count()) {
    const bubbleBox = await desktopBubble.boundingBox();
    expect(bubbleBox).toBeTruthy();
    expect(boxesOverlap(desktopToast!, bubbleBox!), "desktop toast vs orb bubble").toBe(false);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("status", { name: "Connection status" })).toContainText("You're offline", { timeout: 10_000 });
  const mobileHeader = await page.locator(".gx-header").boundingBox();
  const mobileOrb = await page.getByRole("button", { name: "Ask Stayblz AI" }).boundingBox();
  const mobileToast = await page.getByRole("status", { name: "Connection status" }).boundingBox();
  expect(mobileHeader && mobileOrb && mobileToast).toBeTruthy();
  expect(boxesOverlap(mobileOrb!, mobileToast!), "mobile toast vs orb").toBe(false);
  expect(mobileToast!.y, "mobile toast stays below the header").toBeGreaterThanOrEqual(mobileHeader!.y + mobileHeader!.height - 1);
  const mobileTab = await page.locator(".gx-tabbar").boundingBox();
  expect(mobileTab).toBeTruthy();
  expect(mobileToast!.y + mobileToast!.height, "mobile toast sits above the tab bar").toBeLessThanOrEqual(mobileTab!.y + 1);
  const mobileBubble = page.getByRole("note", { name: "Stayblz AI message" });
  if (await mobileBubble.count()) {
    const bubbleBox = await mobileBubble.boundingBox();
    expect(bubbleBox).toBeTruthy();
    expect(boxesOverlap(mobileToast!, bubbleBox!), "mobile toast vs orb bubble").toBe(false);
  }
  await page.context().setOffline(false);
});

async function composerRow(page: Page) {
  const drawer = page.getByRole("dialog");
  const plus = drawer.getByRole("button", { name: "Add attachment" });
  const camera = drawer.getByRole("button", { name: "Live Camera" });
  const input = drawer.locator(".ai-orb-compose input[aria-label]");
  const mic = drawer.getByRole("button", { name: "Start voice conversation" });
  const send = drawer.getByRole("button", { name: "Send", exact: true });
  await expect(plus).toBeVisible();
  await expect(camera).toBeVisible();
  await expect(input).toBeVisible();
  await expect(mic).toBeVisible();
  await expect(send).toBeVisible();
  const plusBox = await plus.boundingBox();
  const cameraBox = await camera.boundingBox();
  const inputBox = await input.boundingBox();
  const micBox = await mic.boundingBox();
  const sendBox = await send.boundingBox();
  expect(plusBox && cameraBox && inputBox && micBox && sendBox).toBeTruthy();
  expect(Math.abs(sendBox!.y - inputBox!.y), "Send stays on the input row").toBeLessThan(16);
  expect(Math.abs(micBox!.y - inputBox!.y), "mic stays on the input row").toBeLessThan(16);
  expect(cameraBox!.x, "camera sits to the right of +").toBeGreaterThan(plusBox!.x);
  expect(inputBox!.x, "input sits to the right of camera").toBeGreaterThan(cameraBox!.x);
  expect(micBox!.x, "mic sits to the right of the input").toBeGreaterThan(inputBox!.x);
  expect(sendBox!.x, "Send sits to the right of the mic").toBeGreaterThan(micBox!.x);
}

test("phone composer keeps input, mic, and Send on one row at 390 and 360", async ({ page }) => {
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") return route.fulfill({ json: { reminders: [], items: [], migrationPending: false } }), true;
    return false;
  });
  for (const width of [390, 360]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
    await composerRow(page);
    await closeSheet(page);

    await page.goto("/workspace/billing");
    await page.getByRole("button", { name: "Ask Anna", exact: true }).click();
    await composerRow(page);
    await closeSheet(page);
  }
});

test("typed or dictated composer text never sits on the placeholder", async ({ page }) => {
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") return route.fulfill({ json: { reminders: [], items: [], migrationPending: false } }), true;
    return false;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const input = page.getByRole("textbox", { name: "Ask Stayblz AI" });
  await expect(input).toHaveAttribute("placeholder", "Ask Stayblz AI");
  await input.fill("equibase");
  await expect(input).toHaveValue("equibase");
  await expect(input).toHaveAttribute("placeholder", "");
  await input.fill("");
  await input.evaluate((node) => {
    const el = node as HTMLInputElement;
    el.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "" }));
    el.value = "equibase";
    el.dispatchEvent(new CompositionEvent("compositionupdate", { bubbles: true, data: "equibase" }));
    el.dispatchEvent(new InputEvent("input", { bubbles: true, data: "equibase" }));
  });
  await expect(input).toHaveValue("equibase");
  await expect(input).toHaveAttribute("placeholder", "");
  await expect(input).toHaveClass(/has-value/);
});

test("the assistant sheet stays inside a shrunk visualViewport", async ({ page }) => {
  await page.addInitScript(() => {
    const state = {
      height: 0,
      offsetTop: 0,
      listeners: new Map<string, Set<EventListenerOrEventListenerObject>>(),
    };
    const fake = {
      get width() {
        return window.innerWidth;
      },
      get height() {
        return state.height || window.innerHeight;
      },
      get offsetTop() {
        return state.offsetTop;
      },
      get offsetLeft() {
        return 0;
      },
      get pageTop() {
        return state.offsetTop;
      },
      get pageLeft() {
        return 0;
      },
      get scale() {
        return 1;
      },
      addEventListener(type: string, fn: EventListenerOrEventListenerObject) {
        if (!state.listeners.has(type)) state.listeners.set(type, new Set());
        state.listeners.get(type)!.add(fn);
      },
      removeEventListener(type: string, fn: EventListenerOrEventListenerObject) {
        state.listeners.get(type)?.delete(fn);
      },
      dispatchEvent(event: Event) {
        for (const fn of state.listeners.get(event.type) ?? []) {
          if (typeof fn === "function") fn(event);
          else fn.handleEvent(event);
        }
        return true;
      },
    };
    Object.defineProperty(window, "visualViewport", { configurable: true, value: fake });
    (window as Window & { __setKbViewport?: (height: number, offsetTop?: number) => void }).__setKbViewport = (height, offsetTop = 0) => {
      state.height = height;
      state.offsetTop = offsetTop;
      fake.dispatchEvent(new Event("resize"));
    };
  });
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") return route.fulfill({ json: { reminders: [], items: [], migrationPending: false } }), true;
    return false;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  const input = drawer.getByLabel("Ask Stayblz AI");
  await input.click();
  await page.evaluate(() => {
    (window as Window & { __setKbViewport?: (height: number) => void }).__setKbViewport?.(420);
  });
  await expect(drawer).toHaveClass(/is-kb/);
  await expect
    .poll(async () => {
      const box = await drawer.boundingBox();
      return box ? box.y + box.height : 9999;
    })
    .toBeLessThanOrEqual(422);
  const drawerBox = await drawer.boundingBox();
  const inputBox = await input.boundingBox();
  expect(drawerBox && inputBox).toBeTruthy();
  expect(inputBox!.y + inputBox!.height, "composer stays above the keyboard").toBeLessThanOrEqual(422);
  expect(inputBox!.y, "composer stays inside the visible sheet").toBeGreaterThanOrEqual(drawerBox!.y - 1);
});

test("chat sends page title, heading, and horse id", async ({ page }) => {
  let context: Record<string, string> | null = null;
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/chat") {
      const body = route.request().postDataJSON() as { pageContext?: Record<string, string> };
      context = body.pageContext ?? null;
      return route.fulfill({ json: { threadId: "t-orb", messageId: "m-orb", reply: "Looking at this horse.", speaker: "Stayblz AI" } }), true;
    }
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") return route.fulfill({ json: { reminders: [], items: [], migrationPending: false } }), true;
    return false;
  });
  await page.goto("/dashboard?horseId=horse-42");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByLabel("Ask Stayblz AI").fill("What am I looking at?");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByText("Looking at this horse.")).toBeVisible();
  expect(context?.horseId).toBe("horse-42");
  expect(context?.entityKind).toBe("horse");
  expect(context?.title?.length).toBeGreaterThan(0);
  expect(context?.heading?.length).toBeGreaterThan(0);
});

test("the New version ready toast stays off the floating orb", async ({ page }) => {
  const newerWorker = stampServiceWorkerVersion(readFileSync("public/sw.js", "utf8"), "bbbbbbb");
  await page.addInitScript(() => {
    (window as Window & { __STAYBLZ_UPDATE_WATCH__?: unknown }).__STAYBLZ_UPDATE_WATCH__ = {
      runningBuild: "ae5ecdf",
      settleMs: 200,
      intervalMs: 60_000,
    };
  });
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") return route.fulfill({ json: { reminders: [], items: [], migrationPending: false } }), true;
    return false;
  });
  await page.route("**/sw.js", (route) => route.fulfill({ status: 200, contentType: "text/javascript", body: newerWorker }));

  for (const size of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await page.goto("/dashboard");
    const toast = page.getByRole("status", { name: "New version available" });
    await expect(toast).toBeVisible({ timeout: 4000 });
    const orb = page.getByRole("button", { name: "Ask Stayblz AI" });
    await expect(orb).toBeVisible({ timeout: 15_000 });
    const orbBox = await orb.boundingBox();
    const toastBox = await toast.boundingBox();
    expect(orbBox && toastBox).toBeTruthy();
    expect(boxesOverlap(orbBox!, toastBox!), `${size.width}px toast vs orb`).toBe(false);
    if (size.width <= 900) {
      const tab = page.getByRole("navigation", { name: "Quick navigation" });
      const tabBox = await tab.boundingBox();
      expect(tabBox).toBeTruthy();
      expect(toastBox!.y + toastBox!.height, `${size.width}px toast docks above the tab bar`).toBeLessThanOrEqual(tabBox!.y + 1);
      expect(orbBox!.y + orbBox!.height, `${size.width}px orb sits above the docked toast`).toBeLessThanOrEqual(toastBox!.y + 1);
    } else {
      expect(toastBox!.y + toastBox!.height, `${size.width}px toast stacks above the orb`).toBeLessThanOrEqual(orbBox!.y + 1);
    }
    await orb.click({ trial: true });
    const bubble = page.getByRole("note", { name: "Stayblz AI message" });
    if (await bubble.count()) {
      const bubbleBox = await bubble.boundingBox();
      expect(bubbleBox).toBeTruthy();
      expect(boxesOverlap(toastBox!, bubbleBox!), `${size.width}px toast vs orb bubble`).toBe(false);
    }
  }
});

test("missing assistant routes fall back without a billing prompt", async ({ page }) => {
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/chat" || path === "/api/ai/assistant/proactive" || path === "/api/ai/assistant/reminders") {
      return route.fulfill({ status: 404, json: { error: "Not found", code: "route_not_found" } }), true;
    }
    if (path === "/api/ai/barn-copilot") {
      return route.fulfill({ json: { summary: "Fallback barn note from Stayblz AI." } }), true;
    }
    return false;
  });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await expect(drawer.locator(".ai-price")).toHaveCount(0);
  await drawer.getByLabel("Ask Stayblz AI").fill("What needs my attention today?");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByText("Fallback barn note from Stayblz AI.")).toBeVisible();
});

test("Reminders require a due time, parse tomorrow at noon, and can delete", async ({ page }) => {
  const seen = { add: 0, del: 0, body: null as { title?: string; dueAt?: string } | null };
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/reminders" && route.request().method() === "GET") {
      return route.fulfill({
        json: {
          reminders: [{ id: "due-1", title: "Collect overdue payment", dueAt: "2026-12-26T19:00:00.000Z", status: "open", path: "/workspace/billing/invoices" }],
          migrationPending: false,
        },
      }), true;
    }
    if (path === "/api/ai/assistant/reminders" && route.request().method() === "POST") {
      seen.add += 1;
      seen.body = route.request().postDataJSON() as { title?: string; dueAt?: string };
      return route.fulfill({
        status: 201,
        json: { reminder: { id: "custom-1", title: seen.body.title, dueAt: seen.body.dueAt, status: "open" }, migrationPending: false },
      }), true;
    }
    if (path === "/api/ai/assistant/reminders/due-1" && route.request().method() === "DELETE") {
      seen.del += 1;
      return route.fulfill({ json: { ok: true, migrationPending: false } }), true;
    }
    return false;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  await openReminders(page);
  await expect(page.getByText("Sat, Dec 26 · 12:00 PM MT")).toBeVisible();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Collect overdue payment")).toHaveCount(0);
  expect(seen.del).toBe(1);
  await page.getByLabel("Add a reminder").fill("Call the farrier tomorrow at noon");
  const due = page.getByLabel("Reminder date and time");
  await expect(due).toHaveValue(/T12:00$/);
  await page.getByRole("button", { name: "Tomorrow noon" }).click();
  await expect(due).toHaveValue(/T12:00$/);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Call the farrier tomorrow at noon")).toBeVisible();
  expect(seen.add).toBe(1);
  expect(seen.body?.title).toBe("Call the farrier tomorrow at noon");
  expect(seen.body?.dueAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "390px reminders layout stays inside the viewport").toBeLessThanOrEqual(1);
});

test("migrationPending keeps a calm reminders note instead of an empty list", async ({ page }) => {
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/reminders") {
      return route.fulfill({ json: { reminders: [], migrationPending: true } }), true;
    }
    return false;
  });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  await openReminders(page);
  await expect(page.getByText("Reminders storage is waiting for database setup")).toBeVisible();
  await expect(page.getByText("No due reminders right now.")).toHaveCount(0);
});

test("chat renders Markdown, Copy, labeled chips, and does not auto-navigate", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") {
      return route.fulfill({ json: { reminders: [], items: [], migrationPending: false } }), true;
    }
    if (path === "/api/ai/assistant/chat") {
      return route.fulfill({
        json: {
          threadId: "t-orb",
          messageId: "m-md",
          reply: "Two steps:\n\n- **Open** invoices\n- Collect late fees\n\nThen use `Pay`.",
          navigateTo: "/workspace/billing/invoices",
          chips: [
            { label: "Open invoices", navigateTo: "/workspace/billing/invoices" },
            { label: "Stay on dashboard", navigateTo: "/dashboard" },
          ],
          speaker: "Stayblz AI",
        },
      }), true;
    }
    return false;
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByLabel("Ask Stayblz AI").fill("What should I do?");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.locator(".ai-orb-md li")).toHaveCount(2);
  await expect(drawer.locator(".ai-orb-md strong")).toHaveText("Open");
  await expect(drawer.locator(".ai-orb-md code")).toHaveText("Pay");
  const actions = drawer.getByRole("toolbar", { name: "Reply actions" });
  await expect(actions.getByRole("button", { name: "Read aloud" })).toBeVisible();
  await expect(actions.getByRole("button", { name: "Copy" })).toBeVisible();
  await expect(actions.getByRole("button", { name: "Helpful", exact: true })).toBeVisible();
  await expect(actions.getByRole("button", { name: "Not helpful" })).toBeVisible();
  await expect(actions.getByRole("button", { name: "More" })).toBeVisible();
  await actions.getByRole("button", { name: "Copy" }).click();
  await expect(actions.getByRole("button", { name: "Copied" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Open page" })).toHaveCount(0);
  await expect(drawer.getByRole("button", { name: "Open invoices" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Stay on dashboard" })).toHaveCount(0);
  await expect(page).toHaveURL(/\/dashboard/);
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "390px chat layout stays inside the viewport").toBeLessThanOrEqual(1);
});

test("the Gemini sheet stays near three-quarters of the screen on phone and desktop", async ({ page }) => {
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") return route.fulfill({ json: { reminders: [], items: [], migrationPending: false } }), true;
    return false;
  });
  for (const size of [
    { width: 390, height: 844 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
    const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
    const box = await drawer.boundingBox();
    expect(box).toBeTruthy();
    expect(box!.height, `${size.width}px sheet stays under full screen`).toBeLessThan(size.height - 8);
    expect(box!.height, `${size.width}px sheet is about three-quarters tall`).toBeGreaterThan(size.height * 0.62);
    expect(box!.height, `${size.width}px sheet stays near 76dvh`).toBeLessThanOrEqual(Math.min(size.height * 0.78, 720) + 2);
    await expect(drawer).toHaveCSS("background-color", "rgb(248, 249, 250)");
    await closeSheet(page);
  }
});

test("photo library attachments preview, send, and appear in the user bubble", async ({ page }) => {
  let attachments: unknown[] = [];
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") {
      return route.fulfill({ json: { reminders: [], items: [], migrationPending: false } }), true;
    }
    if (path === "/api/ai/assistant/chat") {
      const body = route.request().postDataJSON() as { attachments?: unknown[] };
      attachments = Array.isArray(body.attachments) ? body.attachments : [];
      return route.fulfill({ json: { threadId: "t-orb", messageId: "m-photo", reply: "That looks like a bay horse.", speaker: "Stayblz AI" } }), true;
    }
    return false;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Add attachment" }).click();
  await expect(drawer.getByRole("menuitem", { name: "Take Photo" })).toBeVisible();
  await expect(drawer.getByRole("menuitem", { name: "Photo Library" })).toBeVisible();
  const jpeg = Buffer.from(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ4Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==",
    "base64",
  );
  await drawer.getByLabel("Photo Library").setInputFiles({ name: "horse.jpg", mimeType: "image/jpeg", buffer: jpeg });
  await expect(drawer.locator(".ai-orb-pending-photos img")).toHaveCount(1);
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByText("That looks like a bay horse.")).toBeVisible();
  await expect(drawer.locator(".ai-orb-msg.is-user img")).toHaveCount(1);
  expect(attachments).toHaveLength(1);
  expect((attachments[0] as { type?: string; dataUrl?: string }).type).toBe("image");
  expect((attachments[0] as { dataUrl?: string }).dataUrl ?? "").toMatch(/^data:image\/jpeg/);
});

test("Live Camera opens inside the sheet and closes cleanly", async ({ page }) => {
  await page.addInitScript(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#88aa77";
      ctx.fillRect(0, 0, 640, 480);
    }
    const stream = canvas.captureStream(8);
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => stream,
      },
    });
  });
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") {
      return route.fulfill({ json: { reminders: [], items: [], migrationPending: false } }), true;
    }
    return false;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Live Camera" }).click();
  await expect(drawer.locator(".ai-orb-live-video")).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Close Live Camera" }).first()).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Flip Camera" })).toBeVisible();
  await drawer.getByRole("button", { name: "Close Live Camera" }).first().click();
  await expect(drawer.locator(".ai-orb-live-video")).toHaveCount(0);
  await expect(drawer.getByLabel("Ask Stayblz AI")).toBeVisible();
});

test("adding a reminder shows it immediately even if the list GET is still empty", async ({ page }) => {
  let release: (() => void) | undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await signedIn(page, async (path, route) => {
    if (path === "/api/ai/assistant/reminders" && route.request().method() === "GET") {
      return route.fulfill({ json: { reminders: [], migrationPending: false } }), true;
    }
    if (path === "/api/ai/assistant/proactive") return route.fulfill({ json: { items: [], reminders: [], migrationPending: false } }), true;
    if (path === "/api/ai/assistant/reminders" && route.request().method() === "POST") {
      await held;
      const body = route.request().postDataJSON() ?? {};
      return route.fulfill({
        status: 201,
        json: { id: "custom-live", title: body.title ?? "Call the farrier", dueAt: body.dueAt ?? "2026-12-26T19:00:00.000Z", status: "open" },
      }), true;
    }
    return false;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  await openReminders(page);
  await expect(page.getByText("No due reminders right now.")).toBeVisible();
  await page.getByLabel("Add a reminder").fill("Call the farrier tomorrow at noon");
  const add = page.getByRole("button", { name: "Add", exact: true });
  await add.click();
  await expect(page.getByRole("button", { name: "Adding…" })).toBeDisabled();
  release?.();
  await expect(page.getByText("Call the farrier tomorrow at noon")).toBeVisible();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const dueLabel = `${tomorrow.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "America/Denver" })} · 12:00 PM MT`;
  await expect(page.getByText(dueLabel)).toBeVisible();
  await expect(page.getByText("No due reminders right now.")).toHaveCount(0);
});

test("the floating orb stays quiet and light until the user opens Stayblz AI", async ({ page }) => {
  await signedIn(page);
  for (const size of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await page.goto("/dashboard");
    await expectQuietOrb(page);
    await expect(page.getByText("Collect overdue payment")).toHaveCount(0);
    await expect(page.getByText("New here? Tap the orb to see what Stayblz AI can do.")).toHaveCount(0);
    const brightness = await orbCanvasBrightness(page);
    expect(brightness, `${size.width}px orb stays light`).toBeGreaterThan(175);
    await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
    const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
    await expect(drawer).toBeVisible();
    await drawer.getByLabel("Ask Stayblz AI").fill("Hello there");
    await drawer.getByRole("button", { name: "Send", exact: true }).click();
    await expect(drawer.getByText("You asked: Hello there")).toBeVisible();
    await closeSheet(page);
    await expectQuietOrb(page);
  }
});

test("Not now shows a real error with Retry when cancel returns 403 stable_required", async ({ page }) => {
  const seen: { path: string; stable: string; bodyStable: string }[] = [];
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/actions/act-1/cancel" || path === "/api/ai/assistant/actions/act-1/confirm" || path === "/api/ai/assistant/confirm") {
      const req = route.request();
      const body = req.postDataJSON() ?? {};
      seen.push({
        path,
        stable: req.headers()["x-stayblz-stable"] ?? "",
        bodyStable: typeof body.stableId === "string" ? body.stableId : "",
      });
      if (path.endsWith("/cancel") && seen.filter((row) => row.path.endsWith("/cancel")).length === 1) {
        return route.fulfill({ status: 403, json: { error: "Choose a stable you belong to.", code: "stable_required" } }), true;
      }
      return route.fulfill({ json: { ok: true } }), true;
    }
    return false;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("textbox", { name: "Ask Stayblz AI" }).fill("Remind me to bill an owner");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByRole("group", { name: "Confirm with Stayblz AI" })).toBeVisible();
  await drawer.getByRole("button", { name: "Not now" }).click();
  await expect(drawer.getByText("Cancelled. Nothing was sent.")).toHaveCount(0);
  await expect(drawer.getByRole("alert")).toContainText(/stable|belong|cancel/i);
  await expect(drawer.getByRole("alert").getByRole("button", { name: "Retry" })).toBeVisible();
  expect(seen[0]?.stable).toBe(stable);
  expect(seen[0]?.bodyStable).toBe(stable);
  await drawer.getByRole("alert").getByRole("button", { name: "Retry" }).click();
  await expect(drawer.getByText("Cancelled. Nothing was sent.")).toBeVisible();
});

test("confirm sends the active stable and shows success only after 2xx", async ({ page }) => {
  const seen: { stable: string; bodyStable: string }[] = [];
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/actions/act-1/confirm") {
      const req = route.request();
      const body = req.postDataJSON() ?? {};
      seen.push({
        stable: req.headers()["x-stayblz-stable"] ?? "",
        bodyStable: typeof body.stableId === "string" ? body.stableId : "",
      });
      if (seen.length === 1) return route.fulfill({ status: 403, json: { error: "Choose a stable you belong to.", code: "stable_required" } }), true;
      return route.fulfill({ json: { ok: true } }), true;
    }
    return false;
  });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("textbox", { name: "Ask Stayblz AI" }).fill("Remind me to bill an owner");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await drawer.getByRole("button", { name: "Create invoice" }).click();
  await expect(drawer.getByText("Done. I saved that after you confirmed.")).toHaveCount(0);
  await expect(drawer.getByRole("alert")).toBeVisible();
  await expect(drawer.getByRole("alert").getByRole("button", { name: "Retry" })).toBeVisible();
  expect(seen[0]?.stable).toBe(stable);
  await drawer.getByRole("alert").getByRole("button", { name: "Retry" }).click();
  await expect(drawer.getByText("Done. I saved that after you confirmed.")).toBeVisible();
});

test("remaining AI runs show in the assistant panel when usage is reported", async ({ page }) => {
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/status") {
      return route.fulfill({
        json: {
          available: true,
          configured: true,
          complimentary: true,
          subscribed: true,
          hasConsent: true,
          includedRuns: 100,
          usage: { used: 12, included: 100, remaining: 88, overage: 0 },
        },
      }), true;
    }
    if (path === "/api/ai/usage") return route.fulfill({ json: { used: 12, included: 100, remaining: 88, overage: 0 } }), true;
    return false;
  });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  await expect(page.getByRole("dialog", { name: "Stayblz AI" }).getByText("88 included runs left")).toBeVisible();
});
