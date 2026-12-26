import { expect, test, type Page } from "@playwright/test";

const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const race = (date: string, number: number) => ({
  number,
  name: `Race ${number}`,
  distance: "6f",
  raceClass: "MCL",
  abandoned: false,
  startTime: `${date}T20:00:00Z`,
  timezone: "America/New_York",
  runners: 8,
});

const TRACKS: [string, string, number][] = [
  ["Laurel Park", "laurel-park", 9],
  ["Gulfstream Park", "gulfstream-park", 10],
  ["Tampa Bay Downs", "tampa-bay-downs", 9],
  ["Oaklawn Park", "oaklawn-park", 9],
  ["Fair Grounds", "fair-grounds", 8],
  ["Santa Anita Park", "santa-anita-park", 8],
  ["Turf Paradise", "turf-paradise", 8],
];

async function mockMeetings(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh")
      return json({ user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/ai/status") return json({ available: true });
    if (path === "/api/health") return json({ ok: true });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/meetings") {
      const date = url.searchParams.get("from") ?? today();
      return json({
        from: date,
        to: url.searchParams.get("to") ?? date,
        partial: false,
        meetings: TRACKS.map(([track, slug, count]) => ({
          date,
          raceCode: "gallops",
          timezone: "America/New_York",
          track,
          slug,
          country: "us",
          abandoned: false,
          races: Array.from({ length: count }, (_, i) => race(date, i + 1)),
        })),
      });
    }
    return json({});
  });
}

function boxesOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) {
  return !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
}

async function openTrackCards(page: Page) {
  await mockMeetings(page);
  await page.goto("/stayblz-data");
  await expect(page.getByRole("button", { name: /Laurel Park/ }).first()).toBeVisible();
  await page.locator(".sd-card.sd-ff-meeting").first().scrollIntoViewIfNeeded();
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 430, height: 932 },
]) {
  test(`track cards fill the mobile width at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openTrackCards(page);

    const card = page.locator(".sd-card.sd-ff-meeting").first();
    const box = await card.boundingBox();
    expect(box).toBeTruthy();
    const left = box!.x;
    const rightGap = viewport.width - (box!.x + box!.width);
    expect(Math.abs(left - rightGap), "symmetric left/right card margins").toBeLessThanOrEqual(2);
    expect(rightGap / viewport.width, "no wide blank right gutter").toBeLessThanOrEqual(0.1);
    expect(box!.width / viewport.width, "card uses the mobile content width").toBeGreaterThan(0.85);

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflow.scrollWidth, "no horizontal overflow").toBeLessThanOrEqual(overflow.innerWidth);
  });

  test(`connection notice does not cover the first track title at ${viewport.width}x${viewport.height}`, async ({ page, context }) => {
    await page.setViewportSize(viewport);
    await openTrackCards(page);
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));

    const notice = page.getByRole("status", { name: "Connection status" });
    await expect(notice).toBeVisible();
    const firstCard = page.locator(".sd-card.sd-ff-meeting").first();
    await firstCard.scrollIntoViewIfNeeded();
    const title = firstCard.locator(".sd-title");
    await expect(title).toHaveText("Laurel Park");
    await expect(title).toBeVisible();

    const noticeBox = await notice.boundingBox();
    const titleBox = await title.boundingBox();
    expect(noticeBox && titleBox).toBeTruthy();
    expect(boxesOverlap(noticeBox!, titleBox!), "notice vs first track title").toBe(false);

    const tab = await page.locator(".gx-tabbar").boundingBox();
    expect(tab).toBeTruthy();
    expect(noticeBox!.y + noticeBox!.height, "notice sits above the tab bar").toBeLessThanOrEqual(tab!.y + 1);
  });
}

test("desktop track cards keep a multi-column meetings grid", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openTrackCards(page);
  const cards = page.locator(".sd-card.sd-ff-meeting");
  await expect(cards).toHaveCount(7);
  const first = await cards.nth(0).boundingBox();
  const second = await cards.nth(1).boundingBox();
  expect(first && second).toBeTruthy();
  expect(second!.x, "desktop cards sit side by side").toBeGreaterThan(first!.x + first!.width - 1);
  const pad = await page.locator(".sd-ff-grid").evaluate((el) => getComputedStyle(el).paddingRight);
  expect(pad).toBe("0px");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
