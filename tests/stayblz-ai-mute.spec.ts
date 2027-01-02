import { expect, test, type Page, type Route } from "@playwright/test";

const member = { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" };
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const VOICE_ERROR = "Voice playback didn't start. Tap the speaker icon to try again.";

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
    if (path === "/api/ai/status") return json({ available: true, configured: true, complimentary: true, subscribed: true, hasConsent: true });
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

async function mockFailingSpeech(page: Page) {
  await page.addInitScript(() => {
    const spoken: string[] = [];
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
          spoken.push(utterance.text);
          (window as Window & { __spoken?: string[] }).__spoken = spoken;
          queueMicrotask(() => utterance.onerror?.());
        },
      },
    });
    (window as Window & { __spoken?: string[] }).__spoken = spoken;
  });
}

async function openAssistant(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  const gotIt = drawer.getByRole("button", { name: "Got it" });
  if (await gotIt.count()) await gotIt.click();
  return drawer;
}

test("Mute voice is pressed only while muted, and typed replies never play or show the voice error", async ({ page }) => {
  const replies = [
    "The farrier comes Friday.",
    "The mare is due in April.",
    "Claiming keeps the horse racing now.",
    "A 2YO needs more time and training.",
  ];
  let turn = 0;
  await mockFailingSpeech(page);
  await signedIn(page, (path, route) => {
    if (path !== "/api/ai/assistant/chat/stream") return false;
    const reply = replies[Math.min(turn, replies.length - 1)] ?? replies[0];
    turn += 1;
    return route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      body: sseBody([
        { event: "delta", data: { text: reply } },
        { event: "done", data: { threadId: "t-stream", messageId: `m-mute-${turn}`, reply, speaker: "Stayblz AI" } },
      ]),
    }), true;
  });

  const drawer = await openAssistant(page);
  const mute = drawer.getByRole("button", { name: "Mute voice" });
  await expect(mute).toHaveAttribute("aria-pressed", "false");
  await mute.click();
  const muted = drawer.getByRole("button", { name: "Unmute voice" });
  await expect(muted).toBeVisible();
  await expect(muted).toHaveAttribute("aria-pressed", "true");

  for (const [index, reply] of replies.entries()) {
    await expect(muted).toHaveAttribute("aria-pressed", "true");
    await drawer.getByLabel("Ask Stayblz AI").fill(`Prompt ${index + 1}`);
    await drawer.getByRole("button", { name: "Send", exact: true }).click();
    await expect(drawer.getByText(reply, { exact: true })).toBeVisible();
    await page.waitForTimeout(1800);
    await expect(drawer.getByText(VOICE_ERROR)).toHaveCount(0);
    await expect(drawer.getByRole("alert").filter({ hasText: VOICE_ERROR })).toHaveCount(0);
  }

  const spoken = await page.evaluate(() => (window as Window & { __spoken?: string[] }).__spoken ?? []);
  expect(spoken).toEqual([]);
});

test("prompt chips stay silent and error-free while Mute voice is on", async ({ page }) => {
  await mockFailingSpeech(page);
  await signedIn(page, (path, route) => {
    if (path !== "/api/ai/assistant/chat/stream") return false;
    return route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      body: sseBody([
        { event: "delta", data: { text: "Watch the mare overnight." } },
        { event: "done", data: { threadId: "t-stream", messageId: "m-chip", reply: "Watch the mare overnight.", speaker: "Stayblz AI" } },
      ]),
    }), true;
  });

  const drawer = await openAssistant(page);
  await drawer.getByRole("button", { name: "Mute voice" }).click();
  await expect(drawer.getByRole("button", { name: "Unmute voice" })).toHaveAttribute("aria-pressed", "true");
  const chip = drawer.locator(".ai-orb-chip").first();
  await expect(chip).toBeVisible();
  await chip.click();
  await expect(drawer.getByText("Watch the mare overnight.")).toBeVisible();
  await page.waitForTimeout(1800);
  await expect(drawer.getByText(VOICE_ERROR)).toHaveCount(0);
  const spoken = await page.evaluate(() => (window as Window & { __spoken?: string[] }).__spoken ?? []);
  expect(spoken).toEqual([]);
});

test("turning Mute voice on clears a visible playback error and keeps later typed replies silent", async ({ page }) => {
  await mockFailingSpeech(page);
  await signedIn(page, (path, route) => {
    if (path !== "/api/ai/assistant/chat/stream") return false;
    return route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      body: sseBody([
        { event: "delta", data: { text: "The farrier comes Friday." } },
        { event: "done", data: { threadId: "t-stream", messageId: "m-clear", reply: "The farrier comes Friday.", speaker: "Stayblz AI" } },
      ]),
    }), true;
  });

  const drawer = await openAssistant(page);
  await drawer.getByLabel("Ask Stayblz AI").fill("When is the farrier coming?");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByText("The farrier comes Friday.")).toBeVisible();
  await expect(drawer.getByText(VOICE_ERROR)).toHaveCount(0);
  await drawer.getByRole("button", { name: "Read aloud" }).click();
  await expect(drawer.getByText(VOICE_ERROR)).toBeVisible();
  await drawer.getByRole("button", { name: "Mute voice" }).click();
  await expect(drawer.getByRole("button", { name: "Unmute voice" })).toHaveAttribute("aria-pressed", "true");
  await expect(drawer.getByText(VOICE_ERROR)).toHaveCount(0);

  await page.evaluate(() => {
    (window as Window & { __spoken?: string[] }).__spoken = [];
  });
  await drawer.getByLabel("Ask Stayblz AI").fill("Prompt 2");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByText("The farrier comes Friday.")).toHaveCount(2);
  await page.waitForTimeout(1800);
  await expect(drawer.getByText(VOICE_ERROR)).toHaveCount(0);
  const spoken = await page.evaluate(() => (window as Window & { __spoken?: string[] }).__spoken ?? []);
  expect(spoken).toEqual([]);
});

test("Mute voice survives a reload and a second tab", async ({ page, context }) => {
  await mockFailingSpeech(page);
  await signedIn(page);
  const drawer = await openAssistant(page);
  await drawer.getByRole("button", { name: "Mute voice" }).click();
  await expect(drawer.getByRole("button", { name: "Unmute voice" })).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => localStorage.getItem("stayblz.ai.orb-mute"))).toBe("1");

  await page.reload();
  const again = await openAssistant(page);
  await expect(again.getByRole("button", { name: "Unmute voice" })).toHaveAttribute("aria-pressed", "true");

  const other = await context.newPage();
  await mockFailingSpeech(other);
  await signedIn(other);
  const otherDrawer = await openAssistant(other);
  await expect(otherDrawer.getByRole("button", { name: "Unmute voice" })).toHaveAttribute("aria-pressed", "true");
  await other.close();
});
