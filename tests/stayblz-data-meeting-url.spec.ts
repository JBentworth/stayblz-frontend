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
        ],
      });
    }
    if (path === "/api/stayblz-data/formfav/race") {
      const date = url.searchParams.get("date") ?? today();
      return json({
        form: {
          date,
          track: "Gulfstream Park",
          raceNumber: 1,
          raceName: "Gulfstream Fillies",
          distance: "6f",
          raceClass: "MSW",
          abandoned: false,
          startTime: `${date}T18:00:00Z`,
          timezone: "America/New_York",
          numberOfRunners: 8,
          runners: [],
        },
        predictions: null,
        results: null,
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
  let briefingCalls = 0;
  await mockStayblzData(page, (body) => {
    briefingCalls += 1;
    if (body.factsOnly === true) {
      return { json: { title: "Stored card", summary: "Eight fillies on the Gulfstream card.", factsOnly: true, sections: [] } };
    }
    // The API client retries one 504, so the first open has to fail twice before Retry can succeed.
    if (briefingCalls <= 2) return { status: 504, json: { error: "Gateway timeout" } };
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
