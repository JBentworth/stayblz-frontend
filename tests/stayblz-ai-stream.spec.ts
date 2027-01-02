import { expect, test, type Page, type Route } from "@playwright/test";

const member = { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" };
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

async function mockVoice(page: Page) {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    const state = { cancelled: 0, rec: null as FakeRec | null };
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
    class FakeRec {
      continuous = false;
      interimResults = true;
      lang = "en-US";
      onresult: ((event: { resultIndex: number; results: { length: number; 0: { isFinal: boolean; 0: { transcript: string } } } }) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((event?: { error?: string }) => void) | null = null;
      start() {
        state.rec = this;
      }
      stop() {
        this.onend?.();
      }
      abort() {
        this.onend?.();
      }
    }
    Object.defineProperty(window, "SpeechSynthesisUtterance", { configurable: true, value: FakeUtterance });
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        speaking: false,
        cancel() {
          state.cancelled += 1;
        },
        pending: false,
        resume() {},
        getVoices() {
          return [{ lang: "en-US", name: "Samantha", localService: true }];
        },
        speak(utterance: FakeUtterance) {
          if (utterance.text.trim()) spoken.push(utterance.text);
          queueMicrotask(() => utterance.onend?.());
        },
      },
    });
    Object.defineProperty(window, "SpeechRecognition", { configurable: true, value: FakeRec });
    Object.defineProperty(window, "webkitSpeechRecognition", { configurable: true, value: FakeRec });
    (window as Window & { __spoken?: string[]; __voice?: typeof state; __say?: (text: string) => void; __cancelled?: () => number }).__spoken = spoken;
    (window as Window & { __voice?: typeof state }).__voice = state;
    (window as Window & { __cancelled?: () => number }).__cancelled = () => state.cancelled;
    (window as Window & { __say?: (text: string) => void }).__say = (text: string) => {
      const rec = state.rec;
      if (!rec) return;
      rec.onresult?.({
        resultIndex: 0,
        results: { length: 1, 0: { isFinal: true, 0: { transcript: text } } },
      });
      rec.onend?.();
    };
  });
}

test("streamed chat shows live status, paints deltas, and keeps done.reply", async ({ page }) => {
  const bodies: unknown[] = [];
  await signedIn(page, async (path, route) => {
    if (path !== "/api/ai/assistant/chat/stream") return false;
    bodies.push(route.request().postDataJSON());
    return route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache" },
      body: sseBody([
        { event: "status", data: { phase: "thinking" } },
        { event: "status", data: { phase: "searching", kind: "race" } },
        { event: "delta", data: { text: "Kiss n rose " } },
        { event: "delta", data: { text: "runs Saturday." } },
        {
          event: "done",
          data: {
            threadId: "t-stream",
            conversationId: "t-stream",
            messageId: "m-stream",
            reply: "Kiss n rose runs Saturday at Los Alamitos.",
            speaker: "Stayblz AI",
          },
        },
      ]),
    }), true;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Got it" }).click();
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as Window & { __statuses?: string[] }).__statuses = seen;
    const obs = new MutationObserver(() => {
      const status = document.querySelector("[data-live-status]")?.getAttribute("data-live-status");
      if (status) seen.push(status);
    });
    obs.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  await drawer.getByLabel("Ask Stayblz AI").fill("When does Kiss n rose run?");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByText("Kiss n rose runs Saturday at Los Alamitos.")).toBeVisible();
  await expect(drawer.getByText("Kiss n rose runs Saturday.", { exact: true })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => (window as Window & { __statuses?: string[] }).__statuses ?? [])).toContain("Searching races…");
  expect(bodies).toHaveLength(1);
  const body = bodies[0] as { message?: string; history?: unknown; threadId?: unknown; pathname?: string };
  expect(body.message).toBe("When does Kiss n rose run?");
  expect(body.pathname).toBe("/dashboard");
  expect(Array.isArray(body.history)).toBe(true);
});

test("missing stream route falls back to JSON chat", async ({ page }) => {
  let jsonChats = 0;
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/chat") {
      jsonChats += 1;
      return route.fulfill({ json: { threadId: "t-json", messageId: "m-json", reply: "JSON fallback reply.", speaker: "Stayblz AI" } }), true;
    }
    return false;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByLabel("Ask Stayblz AI").fill("Hello there");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByText("JSON fallback reply.")).toBeVisible();
  expect(jsonChats).toBe(1);
});

test("Stop aborts an in-flight stream and leaves the sheet usable", async ({ page }) => {
  let release: (() => void) | undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await signedIn(page, async (path, route) => {
    if (path !== "/api/ai/assistant/chat/stream") return false;
    await held;
    return route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      body: sseBody([
        { event: "status", data: { phase: "thinking" } },
        { event: "done", data: { threadId: "t-stream", messageId: "m-late", reply: "Too late.", speaker: "Stayblz AI" } },
      ]),
    }), true;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByLabel("Ask Stayblz AI").fill("Hold on");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByRole("status").filter({ hasText: "Thinking…" })).toBeVisible();
  const stop = drawer.getByRole("button", { name: "Stop", exact: true });
  await expect(stop).toBeVisible();
  const stopBox = await stop.boundingBox();
  expect(stopBox).toBeTruthy();
  expect(stopBox!.height).toBeGreaterThanOrEqual(44);
  await stop.click();
  await expect(drawer.getByRole("status").filter({ hasText: "Thinking…" })).toHaveCount(0);
  release?.();
  await expect(drawer.getByText("Too late.")).toHaveCount(0);
  await drawer.getByLabel("Ask Stayblz AI").fill("Still here");
  await expect(drawer.getByRole("button", { name: "Send", exact: true })).toBeEnabled();
});

test("follow-up stream sends prior history turns", async ({ page }) => {
  const histories: unknown[] = [];
  await signedIn(page, (path, route) => {
    if (path !== "/api/ai/assistant/chat/stream") return false;
    const body = route.request().postDataJSON() as { message?: string; history?: unknown };
    histories.push(body.history ?? []);
    const reply = /april/i.test(body.message ?? "") ? "About 12 foals in April." : "Foaling season is in spring.";
    return route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      body: sseBody([
        { event: "delta", data: { text: reply } },
        { event: "done", data: { threadId: "t-stream", conversationId: "t-stream", messageId: `m-${histories.length}`, reply, speaker: "Stayblz AI" } },
      ]),
    }), true;
  });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByLabel("Ask Stayblz AI").fill("When is foaling season");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByText("Foaling season is in spring.")).toBeVisible();
  await drawer.getByLabel("Ask Stayblz AI").fill("How many in April every year");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByText("About 12 foals in April.")).toBeVisible();
  expect(histories).toHaveLength(2);
  expect(histories[1]).toEqual([
    { role: "user", content: "When is foaling season" },
    { role: "assistant", content: "Foaling season is in spring." },
  ]);
});

test("mic starts two-way voice and auto-sends when speech ends", async ({ page }) => {
  await mockVoice(page);
  await signedIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Start voice conversation" }).click();
  await expect(drawer.getByText("Listening…").first()).toBeVisible();
  await page.evaluate(() => (window as Window & { __say?: (text: string) => void }).__say?.("equibase entries"));
  await expect(drawer.getByText("You asked: equibase entries")).toBeVisible();
});

test("two-way voice auto-sends, speaks sentences, resumes listening, and End Voice stops", async ({ page }) => {
  await mockVoice(page);
  await signedIn(page, (path, route) => {
    if (path !== "/api/ai/assistant/chat/stream") return false;
    return route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      body: sseBody([
        { event: "status", data: { phase: "searching", kind: "account" } },
        { event: "delta", data: { text: "You have two horses. " } },
        { event: "delta", data: { text: "Both are in work." } },
        { event: "done", data: { threadId: "t-voice", messageId: "m-voice", reply: "You have two horses. Both are in work.", speaker: "Stayblz AI" } },
      ]),
    }), true;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Got it" }).click();
  const start = drawer.getByRole("button", { name: "Start voice conversation" });
  await expect(start).toBeVisible();
  const startBox = await start.boundingBox();
  expect(startBox).toBeTruthy();
  expect(startBox!.height).toBeGreaterThanOrEqual(40);
  await start.click();
  const end = drawer.getByRole("button", { name: "Stop voice conversation" });
  await expect(end).toBeVisible();
  await expect(drawer.getByText("Listening…").first()).toBeVisible();
  await page.evaluate(() => (window as Window & { __say?: (text: string) => void }).__say?.("How many horses do I have?"));
  await expect(drawer.getByText("You have two horses. Both are in work.")).toBeVisible();
  await expect(drawer.getByText("Listening…")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => (window as Window & { __spoken?: string[] }).__spoken ?? [])).toEqual(
    expect.arrayContaining(["You have two horses.", "Both are in work."]),
  );
  await expect(drawer.getByText("Listening…").first()).toBeVisible();
  await end.click();
  await expect(drawer.getByRole("button", { name: "Start voice conversation" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Stop voice conversation" })).toHaveCount(0);
});

test("barge-in interrupt cancels speech and the active stream", async ({ page }) => {
  await mockVoice(page);
  let release: (() => void) | undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await signedIn(page, async (path, route) => {
    if (path !== "/api/ai/assistant/chat/stream") return false;
    await held;
    return route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      body: sseBody([{ event: "done", data: { reply: "Should not appear.", threadId: "t-voice", messageId: "m-x", speaker: "Stayblz AI" } }]),
    }), true;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Start voice conversation" }).click();
  await page.evaluate(() => (window as Window & { __say?: (text: string) => void }).__say?.("Hold this turn"));
  await expect(drawer.locator(".ai-orb-thinking")).toBeVisible();
  await drawer.getByRole("button", { name: "Interrupt" }).click();
  await expect(drawer.locator(".ai-orb-thinking")).toHaveCount(0);
  await expect(drawer.getByText("Listening…").first()).toBeVisible();
  release?.();
  await expect(drawer.getByText("Should not appear.")).toHaveCount(0);
  expect(await page.evaluate(() => (window as Window & { __cancelled?: () => number }).__cancelled?.() ?? 0)).toBeGreaterThan(0);
});

test("streamed barn choices send the follow-up prompt in one tap", async ({ page }) => {
  const messages: string[] = [];
  await signedIn(page, (path, route) => {
    if (path !== "/api/ai/assistant/chat/stream") return false;
    const message = typeof route.request().postDataJSON()?.message === "string" ? route.request().postDataJSON().message : "";
    messages.push(message);
    const done = /lg racing/i.test(message)
      ? {
          threadId: "t-stream",
          messageId: "m-bill",
          reply: "I can bill Ada on LG Racing after you confirm.",
          pendingAction: { id: "act-bill", title: "Bill Ada", summary: "Create a draft invoice for Ada.", confirmLabel: "Create invoice" },
          speaker: "Stayblz AI",
        }
      : {
          threadId: "t-stream",
          messageId: "m-choice",
          reply: "## Choose a barn\n\nPick the barn for this invoice.",
          choices: [
            { label: "Supreme Q Racing", prompt: "Bill Ada on Supreme Q Racing", barnId: "barn-1" },
            { label: "LG Racing", prompt: "Bill Ada on LG Racing", barnId: "barn-2" },
          ],
          speaker: "Stayblz AI",
        };
    return route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      body: sseBody([
        { event: "delta", data: { text: done.reply } },
        { event: "done", data: done },
      ]),
    }), true;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Got it" }).click();
  await drawer.getByLabel("Ask Stayblz AI").fill("Bill a client");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.locator(".ai-orb-md h2")).toHaveText("Choose a barn");
  await drawer.getByRole("group", { name: "Quick choices" }).getByRole("button", { name: "LG Racing" }).click();
  await expect(drawer.getByRole("group", { name: "Confirm with Stayblz AI" })).toBeVisible();
  expect(messages.at(-1)).toBe("Bill Ada on LG Racing");
});

test("streamed Markdown headings and bullets stay readable on a normal reply", async ({ page }) => {
  await signedIn(page, (path, route) => {
    if (path !== "/api/ai/assistant/chat/stream") return false;
    const reply = "## Foaling season\n\n**Watch the mare.** Then:\n\n- Check twice a day\n- Keep the stall dry";
    return route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      body: sseBody([
        { event: "delta", data: { text: reply } },
        { event: "done", data: { threadId: "t-stream", messageId: "m-md", reply, speaker: "Stayblz AI" } },
      ]),
    }), true;
  });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Got it" }).click();
  await drawer.getByLabel("Ask Stayblz AI").fill("How should I watch a mare?");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.locator(".ai-orb-md h2")).toHaveText("Foaling season");
  await expect(drawer.locator(".ai-orb-md strong")).toHaveText("Watch the mare.");
  await expect(drawer.locator(".ai-orb-md li")).toHaveCount(2);
  await expect(drawer.locator(".ai-orb-reply-chips")).toHaveCount(0);
});

test("header mute uses a monochrome speaker icon and voice turns start unmuted", async ({ page }) => {
  await mockVoice(page);
  await signedIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  const mute = drawer.getByRole("button", { name: "Mute voice" });
  await expect(mute).toBeVisible();
  await expect(mute).toHaveAttribute("aria-pressed", "false");
  await expect(mute.locator("svg")).toHaveCount(1);
  await expect(mute).not.toContainText("🔊");
  await mute.click();
  await expect(drawer.getByRole("button", { name: "Unmute voice" })).toHaveAttribute("aria-pressed", "true");
  await expect(drawer.getByRole("button", { name: "Unmute voice" }).locator("svg")).toHaveCount(1);
  await drawer.getByRole("button", { name: "Start voice conversation" }).click();
  await expect(drawer.getByRole("button", { name: "Mute voice" })).toBeVisible();
  await expect(drawer.getByText("Listening…").first()).toBeVisible();
});

test("finished streamed replies keep the Copy action even without a message id", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await signedIn(page, (path, route) => {
    if (path !== "/api/ai/assistant/chat/stream") return false;
    return route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      body: sseBody([
        { event: "delta", data: { text: "The farrier comes Friday." } },
        { event: "done", data: { threadId: "t-stream", reply: "The farrier comes Friday.", speaker: "Stayblz AI" } },
      ]),
    }), true;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByLabel("Ask Stayblz AI").fill("When is the farrier coming?");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByText("The farrier comes Friday.")).toBeVisible();
  await expect(drawer.getByRole("toolbar", { name: "Reply actions" }).getByRole("button", { name: "Copy" })).toBeVisible();
});

async function mockFailingSpeech(page: Page) {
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
          const spoken = (window as Window & { __spoken?: string[] }).__spoken ?? [];
          spoken.push(utterance.text);
          (window as Window & { __spoken?: string[] }).__spoken = spoken;
          queueMicrotask(() => utterance.onerror?.());
        },
      },
    });
  });
}

test("empty or failed streams show a retryable error and unlock voice", async ({ page }) => {
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/chat/stream") {
      return route.fulfill({
        status: 200,
        headers: { "Content-Type": "text/event-stream; charset=utf-8" },
        body: sseBody([{ event: "done", data: { threadId: "t-empty", messageId: "m-empty", reply: "", speaker: "Stayblz AI" } }]),
      }), true;
    }
    if (path === "/api/ai/assistant/chat") {
      return route.fulfill({ status: 503, json: { error: "Stayblz AI couldn't answer just now. Please try again." } }), true;
    }
    return false;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Got it" }).click();
  await drawer.getByLabel("Ask Stayblz AI").fill("Any update?");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByRole("alert")).toContainText(/couldn't answer|try again|can't reach|too long/i);
  await expect(drawer.getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(drawer.getByRole("status").filter({ hasText: "Thinking…" })).toHaveCount(0);
  await expect(drawer.getByRole("button", { name: "Start voice conversation" })).toBeEnabled();
});

test("a stalled stream times out with Retry and restores the voice button", async ({ page }) => {
  test.setTimeout(90_000);
  await signedIn(page, async (path) => {
    if (path !== "/api/ai/assistant/chat/stream") return false;
    await new Promise(() => undefined);
    return true;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Got it" }).click();
  await drawer.getByLabel("Ask Stayblz AI").fill("Hold this");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByRole("status").filter({ hasText: "Thinking…" })).toBeVisible();
  await expect(drawer.getByRole("alert")).toContainText(/too long|try again/i, { timeout: 70_000 });
  await expect(drawer.getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Start voice conversation" })).toBeEnabled();
});

test("muted replies skip auto-playback and never show the voice error toast", async ({ page }) => {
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
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Got it" }).click();
  await drawer.getByRole("button", { name: "Mute voice" }).click();
  await expect(drawer.getByRole("button", { name: "Unmute voice" })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Unmute voice" })).toHaveAttribute("aria-pressed", "true");
  for (const [index, reply] of replies.entries()) {
    await drawer.getByLabel("Ask Stayblz AI").fill(`Prompt ${index + 1}`);
    await drawer.getByRole("button", { name: "Send", exact: true }).click();
    await expect(drawer.getByText(reply)).toBeVisible();
    await page.waitForTimeout(1800);
    await expect(drawer.getByText("Voice playback didn't start. Tap the speaker icon to try again.")).toHaveCount(0);
  }
  const spoken = await page.evaluate(() => (window as Window & { __spoken?: string[] }).__spoken ?? []);
  expect(spoken.filter((text) => replies.includes(text))).toEqual([]);
});

test("turning Mute voice on clears a voice playback error and stops speech", async ({ page }) => {
  await mockFailingSpeech(page);
  await signedIn(page, (path, route) => {
    if (path !== "/api/ai/assistant/chat/stream") return false;
    return route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      body: sseBody([
        { event: "delta", data: { text: "The farrier comes Friday." } },
        { event: "done", data: { threadId: "t-stream", messageId: "m-unmute", reply: "The farrier comes Friday.", speaker: "Stayblz AI" } },
      ]),
    }), true;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Got it" }).click();
  await drawer.getByLabel("Ask Stayblz AI").fill("When is the farrier coming?");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByText("The farrier comes Friday.")).toBeVisible();
  await expect(drawer.getByText("Voice playback didn't start. Tap the speaker icon to try again.")).toHaveCount(0);
  await drawer.getByRole("button", { name: "Read aloud" }).click();
  await expect(drawer.getByText("Voice playback didn't start. Tap the speaker icon to try again.")).toBeVisible();
  await drawer.getByRole("button", { name: "Mute voice" }).click();
  await expect(drawer.getByText("Voice playback didn't start. Tap the speaker icon to try again.")).toHaveCount(0);
});

async function assertAssistantTableFits(page: Page, width: number, height: number, path = "/dashboard") {
  const reply = "| Option | Pros | Cons |\n| --- | --- | --- |\n| Claim | Immediate racing income and a known runner | Claiming price risk and possible unsoundness |\n| 2YO | Upside if the horse develops and stays sound | Longer wait, training costs, and unknown ability |";
  await signedIn(page, (apiPath, route) => {
    if (apiPath !== "/api/ai/assistant/chat/stream") return false;
    return route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      body: sseBody([
        { event: "delta", data: { text: reply } },
        { event: "done", data: { threadId: "t-stream", messageId: "m-table", reply, speaker: "Stayblz AI" } },
      ]),
    }), true;
  });
  await page.setViewportSize({ width, height });
  await page.goto(path);
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Got it" }).click();
  await drawer.getByLabel("Ask Stayblz AI").fill("Claim vs 2YO");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  const table = drawer.locator(".ai-orb-md table");
  await expect(table).toBeVisible();
  await expect(table.locator("th")).toHaveText(["Option", "Pros", "Cons"]);
  await expect(table.locator("td").first()).toHaveText("Claim");
  await expect(drawer.getByText("| Option | Pros | Cons |")).toHaveCount(0);
  const scroller = drawer.locator(".ai-orb-md-table");
  await expect(scroller).toBeVisible();
  const layout = await scroller.evaluate((node) => {
    const style = getComputedStyle(node);
    const drawerEl = node.closest(".ai-orb-drawer");
    const last = node.querySelector("th:last-child, td:last-child");
    const drawerBox = drawerEl?.getBoundingClientRect();
    const wrapBox = node.getBoundingClientRect();
    const lastBox = last?.getBoundingClientRect();
    const fits = !!drawerBox && !!lastBox && lastBox.right <= drawerBox.right + 1 && lastBox.left >= drawerBox.left - 1;
    const cells = [...node.querySelectorAll("th, td")];
    const widths = cells.map((cell) => cell.getBoundingClientRect().width);
    const minColWidth = Number.parseFloat(getComputedStyle(cells[0] ?? node).minWidth) || 0;
    return {
      overflowX: style.overflowX,
      width: style.width,
      maxWidth: style.maxWidth,
      wrapperFitsDrawer: !!drawerBox && wrapBox.right <= drawerBox.right + 1 && wrapBox.left >= drawerBox.left - 1,
      lastColVisible: fits,
      canScroll: node.scrollWidth > node.clientWidth + 1,
      minColWidth,
      narrowestCell: widths.length ? Math.min(...widths) : 0,
    };
  });
  expect(["hidden", "auto"]).toContain(layout.overflowX);
  expect(layout.maxWidth === "100%" || layout.maxWidth.endsWith("px")).toBe(true);
  expect(layout.wrapperFitsDrawer).toBe(true);
  expect(layout.lastColVisible).toBe(true);
  expect(layout.canScroll).toBe(false);
  const tableFit = await table.evaluate((node) => {
    const wrap = node.parentElement;
    return {
      tableLayout: getComputedStyle(node).tableLayout,
      wrapAnywhere: getComputedStyle(node.querySelector("td") ?? node).overflowWrap,
      fits: !!wrap && node.getBoundingClientRect().width <= wrap.getBoundingClientRect().width + 1,
    };
  });
  expect(tableFit.tableLayout).toBe("fixed");
  expect(tableFit.wrapAnywhere === "anywhere" || tableFit.wrapAnywhere === "break-word").toBe(true);
  expect(tableFit.fits).toBe(true);
}

test("GFM Markdown tables stay readable in a 390px assistant sheet", async ({ page }) => {
  await assertAssistantTableFits(page, 390, 844);
});

test("GFM Markdown tables stay readable in the desktop assistant drawer", async ({ page }) => {
  await assertAssistantTableFits(page, 1280, 800);
});

test("GFM Markdown tables stay readable when the assistant opens from billing", async ({ page }) => {
  await assertAssistantTableFits(page, 390, 844, "/billing");
});

test("streamed replies never flash json fence tokens", async ({ page }) => {
  const reply = "```json\n## Claim vs 2YO\n\nCompare both paths before you buy.\n```";
  await signedIn(page, (path, route) => {
    if (path !== "/api/ai/assistant/chat/stream") return false;
    return route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      body: sseBody([
        { event: "delta", data: { text: "```json" } },
        { event: "delta", data: { text: "\n## Claim vs 2YO\n\n" } },
        { event: "delta", data: { text: "Compare both paths before you buy.\n```" } },
        { event: "done", data: { threadId: "t-stream", messageId: "m-fence", reply, speaker: "Stayblz AI" } },
      ]),
    }), true;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Got it" }).click();
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as Window & { __aiPaint?: string[] }).__aiPaint = seen;
    const obs = new MutationObserver(() => {
      seen.push(document.querySelector(".ai-orb-drawer")?.textContent ?? "");
    });
    obs.observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await drawer.getByLabel("Ask Stayblz AI").fill("Claim vs 2YO");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.locator(".ai-orb-md h2")).toHaveText("Claim vs 2YO");
  await expect(drawer.getByText("Compare both paths before you buy.")).toBeVisible();
  await expect(drawer.getByText("```json")).toHaveCount(0);
  await expect(drawer.getByText("```")).toHaveCount(0);
  const paints = await page.evaluate(() => (window as Window & { __aiPaint?: string[] }).__aiPaint ?? []);
  expect(paints.some((text) => text.includes("```json") || text.includes("```"))).toBe(false);
});

test("Markdown horizontal rules render as hr instead of literal dashes", async ({ page }) => {
  const reply = "Claim keeps the horse racing now.\n\n---\n\nA 2YO needs more time and training.";
  await signedIn(page, (path, route) => {
    if (path !== "/api/ai/assistant/chat/stream") return false;
    return route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      body: sseBody([
        { event: "delta", data: { text: reply } },
        { event: "done", data: { threadId: "t-stream", messageId: "m-hr", reply, speaker: "Stayblz AI" } },
      ]),
    }), true;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Got it" }).click();
  await drawer.getByLabel("Ask Stayblz AI").fill("Claim vs 2YO");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByText("Claim keeps the horse racing now.")).toBeVisible();
  await expect(drawer.locator(".ai-orb-md hr")).toHaveCount(1);
  await expect(drawer.locator(".ai-orb-md hr")).toBeVisible();
  await expect(drawer.locator(".ai-orb-md")).not.toContainText("---");
  await expect(drawer.getByText("A 2YO needs more time and training.")).toBeVisible();
});

test("a reply that asks to tap Retry shows a visible Retry button under the reply", async ({ page }) => {
  const reply = "I couldn't reach the AI service just now. Tap Retry.";
  let chats = 0;
  await signedIn(page, (path, route) => {
    if (path === "/api/ai/assistant/chat/stream") {
      chats += 1;
      const text = chats === 1 ? reply : "The farrier comes Friday.";
      return route.fulfill({
        status: 200,
        headers: { "Content-Type": "text/event-stream; charset=utf-8" },
        body: sseBody([
          { event: "delta", data: { text } },
          { event: "done", data: { threadId: "t-stream", messageId: `m-retry-${chats}`, reply: text, speaker: "Stayblz AI" } },
        ]),
      }), true;
    }
    return false;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ai");
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await expect(drawer).toBeVisible();
  const gotIt = drawer.getByRole("button", { name: "Got it" });
  if (await gotIt.count()) await gotIt.click();
  await drawer.getByLabel("Ask Stayblz AI").fill("Any update?");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.getByText(reply)).toBeVisible();
  const retry = drawer.locator(".ai-orb-msg").filter({ hasText: reply }).getByRole("button", { name: "Retry" });
  await expect(retry).toBeVisible();
  await retry.click();
  await expect(drawer.getByText("The farrier comes Friday.")).toBeVisible();
});

test("streaming replies hide raw Markdown until each token is complete", async ({ page }) => {
  await signedIn(page, (path, route) => {
    if (path !== "/api/ai/assistant/chat/stream") return false;
    return route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      body: sseBody([
        { event: "delta", data: { text: "###" } },
        { event: "delta", data: { text: " Foaling notes\nWatch the mare *over" } },
        { event: "delta", data: { text: "night*.\n| Option | Pros |" } },
        { event: "delta", data: { text: "\n| --- | --- |\n| Claim | Income |" } },
        {
          event: "done",
          data: {
            threadId: "t-stream",
            messageId: "m-md",
            reply: "### Foaling notes\nWatch the mare *overnight*.\n| Option | Pros |\n| --- | --- |\n| Claim | Income |",
            speaker: "Stayblz AI",
          },
        },
      ]),
    }), true;
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Got it" }).click();
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as Window & { __aiPaint?: string[] }).__aiPaint = seen;
    const obs = new MutationObserver(() => {
      seen.push(document.querySelector(".ai-orb-drawer")?.textContent ?? "");
    });
    obs.observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await drawer.getByLabel("Ask Stayblz AI").fill("Foaling notes");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(drawer.locator(".ai-orb-md h3")).toHaveText("Foaling notes");
  await expect(drawer.locator(".ai-orb-md em")).toHaveText("overnight");
  await expect(drawer.locator(".ai-orb-md table")).toBeVisible();
  await expect(drawer.locator(".ai-orb-md")).not.toContainText("*overnight*");
  await expect(drawer.locator(".ai-orb-md")).not.toContainText("| Option |");
  const paints = await page.evaluate(() => (window as Window & { __aiPaint?: string[] }).__aiPaint ?? []);
  expect(paints.some((text) => text.includes("*over") || text.includes("| Option |") || /(^|\s)###(\s|$)/.test(text))).toBe(false);
});

test("a 6-column Markdown table fits the 460px assistant panel", async ({ page }) => {
  const reply = "| A | B | C | D | E | F |\n| --- | --- | --- | --- | --- | --- |\n| Alpha value | Bravo value | Charlie value | Delta value | Echo value | Foxtrot value |";
  await signedIn(page, (path, route) => {
    if (path !== "/api/ai/assistant/chat/stream") return false;
    return route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
      body: sseBody([
        { event: "delta", data: { text: reply } },
        { event: "done", data: { threadId: "t-stream", messageId: "m-wide", reply, speaker: "Stayblz AI" } },
      ]),
    }), true;
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  await drawer.getByRole("button", { name: "Got it" }).click();
  await drawer.getByLabel("Ask Stayblz AI").fill("Show the table");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  const table = drawer.locator(".ai-orb-md table");
  await expect(table).toBeVisible();
  const fit = await table.evaluate((node) => {
    const drawerEl = node.closest(".ai-orb-drawer");
    const last = node.querySelector("th:last-child");
    const drawerBox = drawerEl?.getBoundingClientRect();
    const lastBox = last?.getBoundingClientRect();
    const wrap = node.parentElement;
    return {
      lastVisible: !!drawerBox && !!lastBox && lastBox.right <= drawerBox.right + 1,
      fits: !!wrap && node.getBoundingClientRect().width <= wrap.getBoundingClientRect().width + 1,
      tableWidth: node.getBoundingClientRect().width,
    };
  });
  expect(fit.lastVisible).toBe(true);
  expect(fit.fits).toBe(true);
  expect(fit.tableWidth).toBeLessThanOrEqual(430);
});
