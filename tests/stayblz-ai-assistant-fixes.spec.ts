import { expect, test, type Page, type Route } from "@playwright/test";

const member = { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" };
const admin = { id: "admin", username: "admin", displayName: "Barn Owner", role: "admin" };
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function sseBody(events: { event: string; data: unknown }[]) {
  return events.map((row) => `event: ${row.event}\ndata: ${JSON.stringify(row.data)}\n\n`).join("");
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
    if (path === "/api/ai/status") {
      return json({
        available: true,
        configured: true,
        complimentary: true,
        subscribed: true,
        hasConsent: true,
        includedRuns: 100,
        usage: { used: 12, included: 100, remaining: 88, overage: 0 },
      });
    }
    if (path === "/api/ai/usage") return json({ used: 12, included: 100, remaining: 88, overage: 0 });
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") return json({ reminders: [], items: [], migrationPending: false });
    if (path === "/api/ai/assistant/chat/stream") return json({ error: "Not found", code: "route_not_found" }, 404);
    if (path === "/api/ai/assistant/chat") {
      const message = typeof req.postDataJSON()?.message === "string" ? req.postDataJSON().message : "";
      return json({ threadId: "t-orb", messageId: "m-orb", reply: `You asked: ${message}`, speaker: "Stayblz AI" });
    }
    if (path === "/api/ai/assistant/feedback") return json({ ok: true });
    return json({});
  });
}

async function openAssistant(page: Page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  const gotIt = drawer.getByRole("button", { name: "Got it" });
  if (await gotIt.count()) await gotIt.click();
  return drawer;
}

async function mockDeviceVoice(page: Page) {
  await page.addInitScript(() => {
    class FakeUtterance {
      text: string;
      volume = 1;
      rate = 1;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    Object.defineProperty(window, "SpeechSynthesisUtterance", { configurable: true, value: FakeUtterance });
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        speaking: false,
        pending: false,
        cancel() {},
        resume() {},
        getVoices() {
          return [{ lang: "en-US", name: "Samantha", localService: true }];
        },
        speak(utterance: FakeUtterance) {
          queueMicrotask(() => utterance.onend?.());
        },
      },
    });
  });
}

test("every finished assistant reply shows Retry as its own button", async ({ page }) => {
  await signedIn(page);
  const drawer = await openAssistant(page);
  await drawer.getByLabel("Ask Stayblz AI").fill("When is the farrier coming?");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  const reply = drawer.locator(".ai-orb-msg").filter({ hasText: "You asked: When is the farrier coming?" });
  await expect(reply.getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(reply.getByRole("button", { name: "More" })).toBeVisible();
  await reply.getByRole("button", { name: "More" }).click();
  await expect(reply.getByRole("menuitem", { name: "Retry" })).toHaveCount(0);
  const box = await drawer.boundingBox();
  expect(box?.width ?? 0).toBeLessThanOrEqual(460);
});

test("a degraded stakes reply shows the notice above the stored Stayblz card", async ({ page }) => {
  const card = "These stakes are on the Stayblz card for this weekend:\n\n- Oaklawn Handicap at Oaklawn";
  await signedIn(page, (path, route) => {
    if (path !== "/api/ai/assistant/chat/stream") return false;
    return route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      body: sseBody([
        { event: "delta", data: { text: card } },
        {
          event: "done",
          data: {
            threadId: "t-stream",
            messageId: "m-stakes",
            reply: card,
            speaker: "Stayblz AI",
            degraded: true,
            notice: "Live search unavailable — showing Stayblz data",
          },
        },
      ]),
    }), true;
  });
  const drawer = await openAssistant(page);
  await drawer.getByLabel("Ask Stayblz AI").fill("What stakes are this weekend?");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  const notice = drawer.getByRole("status").filter({ hasText: "Live search unavailable — showing Stayblz data" });
  const stored = drawer.getByLabel("Stored stakes");
  await expect(notice).toBeVisible();
  await expect(stored).toContainText("Oaklawn Handicap");
  const noticeBox = await notice.boundingBox();
  const cardBox = await stored.boundingBox();
  expect(noticeBox && cardBox && noticeBox.y < cardBox.y).toBeTruthy();
});

test("a stakes reply without a degraded field stays unchanged", async ({ page }) => {
  const card = "These stakes are on the Stayblz card for this weekend:\n\n- Oaklawn Handicap at Oaklawn";
  await signedIn(page, (path, route) => {
    if (path !== "/api/ai/assistant/chat") return false;
    return route.fulfill({ json: { threadId: "t-orb", messageId: "m-plain", reply: card, speaker: "Stayblz AI" } }), true;
  });
  const drawer = await openAssistant(page);
  await drawer.getByLabel("Ask Stayblz AI").fill("What stakes are this weekend?");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByText("Oaklawn Handicap at Oaklawn")).toBeVisible();
  await expect(drawer.getByText("Live search unavailable — showing Stayblz data")).toHaveCount(0);
  await expect(drawer.getByLabel("Stored stakes")).toHaveCount(0);
});

test("note draft 503 shows a clear unavailable message and a manual invoice action", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: admin } });
    if (path === "/api/ai/status") {
      return route.fulfill({ json: { available: true, configured: true, complimentary: true, subscribed: true, hasConsent: true } });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: "stable-1", name: "Sample Barn", role: "owner" }] } });
    if (path === "/api/workspace/billing/clients") return route.fulfill({ json: { clients: [] } });
    if (path === "/api/workspace/billing/overview") return route.fulfill({ json: { bills: [], merchant: null } });
    if (path === "/api/workspace/billing/horses") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/ai/note-to-invoice") {
      return route.fulfill({ status: 503, json: { code: "ai_unavailable", error: "Stayblz AI couldn't finish that. Try again." } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto("/workspace/billing/invoices/new?from=note");
  await page.getByRole("textbox", { name: "Working note" }).fill("Board for two days");
  await page.getByRole("button", { name: "Add lines" }).click();
  await expect(page.locator(".ai-draft-go").getByRole("alert")).toHaveText("Stayblz AI is temporarily unavailable. You can create the invoice manually.");
  await expect(page.getByText("couldn't finish that")).toHaveCount(0);
  await page.getByRole("button", { name: "Create the invoice manually" }).click();
  await expect(page.locator("#invoice-lines .bl-line-desc-field input").first()).toBeFocused();
});

test("speech 503 shows the device-voice notice once per session", async ({ page }) => {
  await mockDeviceVoice(page);
  let speechCalls = 0;
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/speech") {
      speechCalls += 1;
      return route.fulfill({ status: 503, json: { code: "speech_unavailable", error: "Natural speech isn't ready yet." } }), true;
    }
    return false;
  });
  const drawer = await openAssistant(page);
  await drawer.getByLabel("Ask Stayblz AI").fill("When is the farrier coming?");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByText("You asked: When is the farrier coming?")).toBeVisible();
  await drawer.getByRole("button", { name: "Read aloud" }).click();
  await expect(drawer.getByRole("status").filter({ hasText: "Natural voice unavailable — using device voice" })).toBeVisible();
  await drawer.getByRole("button", { name: "Read aloud" }).click();
  await expect(drawer.getByRole("status").filter({ hasText: "Natural voice unavailable — using device voice" })).toHaveCount(1);
  expect(speechCalls).toBeGreaterThan(0);
});

test("the remaining quota display follows the latest reply", async ({ page }) => {
  await signedIn(page, (path, route) => {
    if (path !== "/api/ai/assistant/chat") return false;
    return route.fulfill({
      json: {
        threadId: "t-orb",
        messageId: "m-quota",
        reply: "The farrier comes Friday.",
        speaker: "Stayblz AI",
        usage: { used: 13, included: 100, remaining: 87, creditsUsed: 13, creditsRemaining: 87 },
      },
    }), true;
  });
  const drawer = await openAssistant(page);
  await expect(drawer.getByText("88 included runs left")).toBeVisible();
  await drawer.getByLabel("Ask Stayblz AI").fill("When is the farrier coming?");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByText("The farrier comes Friday.")).toBeVisible();
  await expect(drawer.getByText("87 included runs left")).toBeVisible();
  await expect(drawer.getByText("88 included runs left")).toHaveCount(0);
});
