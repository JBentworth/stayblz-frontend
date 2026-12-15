import { test, expect, type Page } from "@playwright/test";
import { FAKE_MEDIA, HANA, paddockServer } from "./paddock-fixture";

// User decision 2026-12-09: every date and time on Stayblz is US Mountain Time (Utah), whatever zone the device is
// in. QA saw Philippine times because the app used the device's zone. These run on a device set to Manila.
test.use({ timezoneId: "Asia/Manila", launchOptions: FAKE_MEDIA.launchOptions, permissions: FAKE_MEDIA.permissions });

/** Load one of the app's own modules (Vite serves the source) inside this Manila-zoned browser. */
async function inBrowser<T>(page: Page, fn: string): Promise<T> {
  return page.evaluate(async (code) => {
    const time = await import("../src/appTime.ts");
    const chat = await import("../src/components/messenger/format.tsx");
    const paddock = await import("../src/components/paddock/time.ts");
    const schedule = await import("../src/components/messenger/scheduleApi.ts");
    // eslint-disable-next-line no-new-func
    return new Function("time", "chat", "paddock", "schedule", `return (${code})`)(time, chat, paddock, schedule);
  }, fn);
}

test("a Manila device sees Utah time: chat times, day lines, meeting inputs and scheduled-update times", async ({ page }) => {
  await page.goto("/status");
  expect(await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)).toBe("Asia/Manila");

  // 22:05 UTC on Dec 9 = 3:05 PM in Utah (MST), but 6:05 AM Dec 10 in Manila.
  expect(await inBrowser<string>(page, `chat.clock("2026-12-09T22:05:00Z")`)).toBe("3:05 PM");
  expect(await inBrowser<string>(page, `time.fmtDateTime("2026-12-09T22:05:00Z")`)).toBe("Dec 9, 2026, 3:05 PM");
  expect(await inBrowser<string>(page, `time.zoneAbbr(Date.parse("2026-12-09T22:05:00Z"))`)).toBe("MST");
  expect(await inBrowser<string>(page, `time.zoneAbbr(Date.parse("2026-07-09T22:05:00Z"))`)).toBe("MDT");
  // Day lines follow Utah's calendar: 06:30 UTC Dec 10 is still Dec 9 (11:30 PM) in Utah.
  expect(
    await inBrowser<string>(page, `chat.dayLabel("2026-12-10T06:30:00Z", new Date("2026-12-10T05:00:00Z"))`),
  ).toBe("Today");
  expect(
    await inBrowser<string>(page, `chat.dayLabel("2026-12-10T07:30:00Z", new Date("2026-12-10T05:00:00Z"))`),
  ).not.toBe("Today");
  // A meeting typed as Dec 12, 9:30 is 9:30 in Utah, sent as 16:30 UTC.
  expect(await inBrowser<string>(page, `paddock.fromInputs("2026-12-12", "09:30")`)).toBe("2026-12-12T16:30:00.000Z");
  expect(await inBrowser<{ date: string; clock: string }>(page, `paddock.toInputs("2026-12-12T16:30:00.000Z")`)).toEqual({
    date: "2026-12-12",
    clock: "09:30",
  });
  // Scheduled updates: the server keeps the Philippine clock time; the screen shows it in Utah time and back.
  expect(await inBrowser<string>(page, `schedule.phToUtah("21:00", Date.parse("2026-12-09T12:00:00Z"))`)).toBe("06:00");
  expect(await inBrowser<string>(page, `schedule.utahToPh("06:00", Date.parse("2026-12-09T12:00:00Z"))`)).toBe("21:00");
});

test("Paddock on a Manila device shows meeting times in Mountain Time", async ({ browser }) => {
  const context = await browser.newContext({ baseURL: "http://127.0.0.1:5178", permissions: FAKE_MEDIA.permissions, timezoneId: "Asia/Manila" });
  const page = await context.newPage();
  const server = paddockServer();
  await server.attach(page, HANA);
  await page.goto("/status");
  // Tomorrow 9:00 AM in Utah.
  const start = await page.evaluate(async () => {
    const t = await import("../src/appTime.ts");
    const p = t.zoneParts(Date.now());
    return new Date(t.zonedTime(p.year, p.month, p.day + 1, 9, 0)).toISOString();
  });
  server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Morning works", scheduledFor: start } as never);
  await page.goto("/paddock");
  await expect(page.getByText(/Tomorrow at 9:00 AM – 10:00 AM M[SD]T/)).toBeVisible();
  // The header clock (every signed-in page) ticks in Utah time too, never the device's Manila time.
  const clock = page.locator("header .gx-clock");
  await expect(clock).toContainText(/M[SD]T/);
  const utahNow = await page.evaluate(async () => (await import("../src/appTime.ts")).fmt(Date.now(), { hour: "numeric", minute: "2-digit" }));
  await expect(clock).toContainText(utahNow.replace(/ [AP]M$/, ""));
  await page.getByRole("button", { name: "Schedule", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Schedule a meeting" }).getByText(/Times are in Mountain Time \(Utah, M[SD]T\)/)).toBeVisible();
  await context.close();
});
