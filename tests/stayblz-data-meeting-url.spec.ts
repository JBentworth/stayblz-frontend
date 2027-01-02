import { expect, test, type Page } from "@playwright/test";

const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

async function mockStayblzData(page: Page, briefing?: (body: Record<string, unknown>) => unknown) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh")
      return json({ user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } });
    if (path === "/api/features") return json({ barnAssistant: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/ai/status")
      return json({
        available: true,
        configured: true,
        subscribed: true,
        complimentary: true,
        hasConsent: true,
        hasPaymentMethod: true,
      });
    if (path === "/api/ai/usage") return json({ used: 2, included: 100, remaining: 98, overage: 0 });
    if (path === "/api/health") return json({ ok: true });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/meetings") {
      const date = url.searchParams.get("from") ?? today();
      return json({
        from: date,
        to: url.searchParams.get("to") ?? date,
        partial: false,
        meetings: [
          {
            date,
            raceCode: "gallops",
            timezone: "America/New_York",
            track: "Gulfstream Park",
            slug: "gulfstream-park",
            country: "us",
            abandoned: false,
            races: [
              {
                number: 1,
                name: "Gulfstream Fillies",
                distance: "6f",
                raceClass: "MSW",
                abandoned: false,
                startTime: `${date}T18:00:00Z`,
                timezone: "America/New_York",
                runners: 8,
                purse: 50000,
                sex_restriction: "F",
              },
            ],
          },
          {
            date,
            raceCode: "gallops",
            timezone: "America/Los_Angeles",
            track: "Santa Anita Park",
            slug: "santa-anita-park",
            country: "us",
            abandoned: false,
            races: [
              {
                number: 1,
                name: "Santa Anita Allowance",
                distance: "6f",
                raceClass: "ALW",
                abandoned: false,
                startTime: `${date}T20:00:00Z`,
                timezone: "America/Los_Angeles",
                runners: 7,
              },
            ],
          },
        ],
      });
    }
    if (path === "/api/stayblz-data/formfav/race") {
      const date = url.searchParams.get("date") ?? today();
      const track = (url.searchParams.get("track") ?? "gulfstream-park").toLowerCase();
      const santaAnita = track.includes("santa-anita");
      return json({
        form: {
          date,
          track: santaAnita ? "Santa Anita Park" : "Gulfstream Park",
          raceNumber: Number(url.searchParams.get("race") ?? "1"),
          raceName: santaAnita ? "Santa Anita Allowance" : "Gulfstream Fillies",
          distance: "6f",
          raceClass: santaAnita ? "ALW" : "MSW",
          abandoned: false,
          startTime: `${date}T18:00:00Z`,
          timezone: santaAnita ? "America/Los_Angeles" : "America/New_York",
          numberOfRunners: santaAnita ? 7 : 8,
          runners: santaAnita ? [] : [{ number: 1, name: "Gulfstream Filly", jockey: "J Rider", trainer: "T Trainer", scratched: false }],
        },
        predictions: null,
        results: null,
      });
    }
    if (path === "/api/stayblz-data/formfav/horse") {
      const date = today();
      return json({
        name: url.searchParams.get("name") ?? "Gulfstream Filly",
        code: "gallops",
        countries: ["us"],
        starts: 1,
        wins: 0,
        places: 0,
        lastStart: null,
        nextEntry: {
          date,
          track: "Santa Anita Park",
          slug: "santa-anita-park",
          country: "us",
          code: "gallops",
          timezone: "America/Los_Angeles",
          raceNumber: 1,
          startTime: `${date}T20:00:00Z`,
        },
        jockey: "J Rider",
        trainer: "T Trainer",
        history: [
          {
            date,
            code: "gallops",
            timezone: "America/Los_Angeles",
            track: "Santa Anita Park",
            slug: "santa-anita-park",
            country: "us",
            raceNumber: 1,
            raceName: "Santa Anita Allowance",
            startTime: `${date}T20:00:00Z`,
            status: "entered",
            position: null,
            scratched: false,
            jockey: "J Rider",
            trainer: "T Trainer",
          },
        ],
      });
    }
    if (path === "/api/ai/race-briefing") {
      const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>;
      if (briefing) return route.fulfill(briefing(body) as { status?: number; json?: unknown });
      return json({ title: "Race overview", summary: "Fillies maiden.", sections: [] });
    }
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") return json({ reminders: [], items: [] });
    if (path === "/api/ai/assistant/chat/stream") return json({ error: "Not found", code: "route_not_found" }, 404);
    return json({});
  });
}

async function openGulfstreamMeeting(page: Page) {
  await page.goto("/stayblz-data");
  await page.getByRole("button", { name: /Gulfstream Park/ }).first().click();
  await expect(page.getByRole("button", { name: /R1 Gulfstream Fillies/ })).toBeVisible();
}

test("browser Back closes the Gulfstream race dialog and meeting panel when the URL no longer has them", async ({ page }) => {
  await mockStayblzData(page);
  await openGulfstreamMeeting(page);
  await expect(page).toHaveURL(/meeting=/);

  await page.getByRole("button", { name: /R1 Gulfstream Fillies/ }).click();
  const dialog = page.getByRole("dialog", { name: "Gulfstream Park race 1" });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/race=1/);

  await page.goBack();
  await expect(dialog).toHaveCount(0);
  await expect(page).not.toHaveURL(/race=/);
  await expect(page.locator(".sd-ff-race-panel")).toBeVisible();

  await page.goBack();
  await expect(page.locator(".sd-ff-race-panel")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Gulfstream Park/ }).first()).toBeVisible();
  await expect(page).not.toHaveURL(/meeting=/);
});

test("browser Forward reopens the Gulfstream race dialog from the URL", async ({ page }) => {
  await mockStayblzData(page);
  await openGulfstreamMeeting(page);
  await page.getByRole("button", { name: /R1 Gulfstream Fillies/ }).click();
  await expect(page.getByRole("dialog", { name: "Gulfstream Park race 1" })).toBeVisible();

  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goForward();
  await expect(page).toHaveURL(/race=1/);
  await expect(page.getByRole("dialog", { name: "Gulfstream Park race 1" })).toBeVisible();
});

test("Close on a race briefing removes briefing and meeting params and does not reopen", async ({ page }) => {
  await mockStayblzData(page);
  const date = today();
  await page.goto(`/stayblz-data?track=gulfstream-park&race=1&date=${date}&briefing=1`);
  const dialog = page.getByRole("dialog", { name: "Gulfstream Park race 1" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Briefing" })).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/briefing=1/);

  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).not.toHaveURL(/briefing=1/);
  await expect(page).not.toHaveURL(/race=/);
  await expect(page).not.toHaveURL(/track=/);
  await expect(page).not.toHaveURL(/meeting=/);
  await expect(page.locator(".sd-ff-race-panel")).toHaveCount(0);
  await page.waitForTimeout(400);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a Stayblz AI race-briefing deep link opens the Briefing tab from the URL", async ({ page }) => {
  await mockStayblzData(page);
  const date = today();
  await page.goto(`/ai?tool=race-briefing&track=Gulfstream%20Park&raceNumber=1&date=${date}`);
  const dialog = page.getByRole("dialog", { name: "Gulfstream Park race 1" });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/briefing=1/);
  await expect(dialog.getByRole("button", { name: "Briefing" })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByRole("button", { name: "Form" })).toHaveAttribute("aria-pressed", "false");
  await expect(dialog.getByText("Fillies maiden.")).toBeVisible();
});

test("a 504 race briefing shows Stayblz data and Retry", async ({ page }) => {
  const briefingKinds: string[] = [];
  await mockStayblzData(page, (body) => {
    briefingKinds.push(body.factsOnly === true ? "factsOnly" : "full");
    if (body.factsOnly === true) {
      return { json: { title: "Stored card", summary: "Eight fillies on the Gulfstream card.", factsOnly: true, sections: [] } };
    }
    // Foreground POSTs do not retry a 504. The first full briefing fails, then factsOnly fills the card.
    if (briefingKinds.filter((kind) => kind === "full").length === 1) return { status: 504, json: { error: "Gateway timeout" } };
    return { json: { title: "Race overview", summary: "Fillies maiden.", sections: [] } };
  });
  await openGulfstreamMeeting(page);
  await page.getByRole("button", { name: /R1 Gulfstream Fillies/ }).click();
  const dialog = page.getByRole("dialog", { name: "Gulfstream Park race 1" });
  await dialog.getByRole("button", { name: "Briefing" }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "Briefing is taking too long — showing Stayblz data" })).toBeVisible();
  await expect(dialog.getByText("Eight fillies on the Gulfstream card.")).toBeVisible();
  await dialog.getByRole("button", { name: "Retry" }).click();
  await expect(dialog.getByText("Fillies maiden.")).toBeVisible();
  expect(briefingKinds).toEqual(["full", "factsOnly", "full"]);
});

test("a degraded race briefing renders the backend notice", async ({ page }) => {
  await mockStayblzData(page, () => ({
    json: {
      title: "Stored briefing",
      summary: "Gulfstream fillies from the stored card.",
      degraded: true,
      notice: "Briefing is taking too long — showing Stayblz data",
      sections: [],
    },
  }));
  const date = today();
  await page.goto(`/stayblz-data?track=gulfstream-park&race=1&date=${date}&briefing=1`);
  const dialog = page.getByRole("dialog", { name: "Gulfstream Park race 1" });
  await expect(dialog.getByRole("button", { name: "Briefing" })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByRole("status").filter({ hasText: "Briefing is taking too long — showing Stayblz data" })).toBeVisible();
  await expect(dialog.getByText("Gulfstream fillies from the stored card.")).toBeVisible();
});

test("a degraded stallion-comparison table reply shows the notice above the table", async ({ page }) => {
  await mockStayblzData(page);
  await page.route("**/api/ai/assistant/chat", async (route) => {
    return route.fulfill({
      json: {
        threadId: "t-stallion",
        messageId: "m-stallion",
        speaker: "Stayblz AI",
        degraded: true,
        notice: "Live search unavailable — showing Stayblz data",
        reply: "| Stallion | Stud Fee |\n| --- | --- |\n| Curlin | $250,000 |\n| Into Mischief | $250,000 |",
      },
    });
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Ask Stayblz AI" }).click();
  const drawer = page.getByRole("dialog", { name: "Stayblz AI" });
  const gotIt = drawer.getByRole("button", { name: "Got it" });
  if (await gotIt.count()) await gotIt.click();
  await drawer.getByLabel("Ask Stayblz AI").fill("Compare Curlin and Into Mischief");
  await drawer.getByRole("button", { name: "Send", exact: true }).click();
  const notice = drawer.getByRole("status").filter({ hasText: "Live search unavailable — showing Stayblz data" });
  const table = drawer.getByRole("table");
  await expect(notice).toBeVisible();
  await expect(table).toContainText("Curlin");
  const noticeBox = await notice.boundingBox();
  const tableBox = await table.boundingBox();
  expect(noticeBox && tableBox && noticeBox.y < tableBox.y).toBeTruthy();
});

test("opening a horse from a meeting race can open that horse's race at another track", async ({ page }) => {
  await mockStayblzData(page);
  await openGulfstreamMeeting(page);
  await page.getByRole("button", { name: /R1 Gulfstream Fillies/ }).click();
  const gulfstream = page.getByRole("dialog", { name: "Gulfstream Park race 1" });
  await expect(gulfstream).toBeVisible();
  await gulfstream.getByRole("button", { name: "Gulfstream Filly" }).click();
  const horse = page.getByRole("dialog", { name: /Gulfstream Filly/ });
  await expect(horse).toBeVisible();
  const openRace = horse.getByRole("button", { name: /Open race|R1/ }).first();
  await expect(openRace).toBeVisible();
  await openRace.click();
  const santaAnita = page.getByRole("dialog", { name: "Santa Anita Park race 1" });
  await expect(santaAnita).toBeVisible();
  await expect(santaAnita.getByRole("heading", { name: "Santa Anita Allowance" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Gulfstream Park race 1" })).toHaveCount(0);
  await expect(page).toHaveURL(/track=santa-anita-park/);
  await expect(page).toHaveURL(/race=1/);
});

test("Close after Back from a race stays on the meeting instead of leaving it", async ({ page }) => {
  await mockStayblzData(page);
  await page.goto("/dashboard");
  await openGulfstreamMeeting(page);
  await page.getByRole("button", { name: /R1 Gulfstream Fillies/ }).click();
  await expect(page.getByRole("dialog", { name: "Gulfstream Park race 1" })).toBeVisible();

  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".sd-ff-race-panel")).toBeVisible();
  await expect(page).toHaveURL(/meeting=/);
  await expect(page).not.toHaveURL(/race=/);

  // Reopen through the URL, not a click, so a stale pushed-race flag would still be set.
  // A full page.goto would remount and clear that flag, so push the race onto the live history instead.
  await page.evaluate((date) => {
    const next = `/stayblz-data?track=gulfstream-park&race=1&date=${date}`;
    window.history.pushState(window.history.state, "", next);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, today());
  const dialog = page.getByRole("dialog", { name: "Gulfstream Park race 1" });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/race=1/);
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe("/stayblz-data");
  await expect(page).not.toHaveURL(/race=/);
  await expect(page.getByRole("button", { name: /Gulfstream Park/ }).first()).toBeVisible();
});

test("Close after opening a horse and another race does not walk history off the meeting unexpectedly", async ({ page }) => {
  await mockStayblzData(page);
  await page.goto("/dashboard");
  await openGulfstreamMeeting(page);
  await page.getByRole("button", { name: /R1 Gulfstream Fillies/ }).click();
  const gulfstream = page.getByRole("dialog", { name: "Gulfstream Park race 1" });
  await expect(gulfstream).toBeVisible();
  await gulfstream.getByRole("button", { name: "Gulfstream Filly" }).click();
  const horse = page.getByRole("dialog", { name: /Gulfstream Filly/ });
  await expect(horse).toBeVisible();
  await horse.getByRole("button", { name: /Open race|R1/ }).first().click();
  const santaAnita = page.getByRole("dialog", { name: "Santa Anita Park race 1" });
  await expect(santaAnita).toBeVisible();
  await santaAnita.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe("/stayblz-data");
  await expect(page).not.toHaveURL(/race=/);
});
