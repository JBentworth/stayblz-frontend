import { test, expect, type Browser, type Page } from "@playwright/test";
import { FAKE_MEDIA, HANA, IVY, SAM, TOM, paddockServer, type FakeUser } from "./paddock-fixture";

// Real calls between pages: Chromium's fake camera/mic, a fake Paddock API shared by every page.
test.use({ launchOptions: FAKE_MEDIA.launchOptions, permissions: FAKE_MEDIA.permissions });
test.describe.configure({ timeout: 90_000 });

type Server = ReturnType<typeof paddockServer>;
async function open(browser: Browser, server: Server, who: FakeUser | null, path: string, viewport = { width: 1280, height: 820 }, idStart = "") {
  const context = await browser.newContext({ baseURL: "http://127.0.0.1:5178", permissions: FAKE_MEDIA.permissions, viewport, timezoneId: "America/Denver" });
  const page = await context.newPage();
  // The person with the smaller id starts each connection. Tests that need a known order choose how ids begin.
  if (idStart)
    await page.addInitScript((start) => {
      const real = crypto.randomUUID.bind(crypto);
      crypto.randomUUID = () => (start + real().slice(start.length)) as ReturnType<typeof real>;
    }, idStart);
  await server.attach(page, who);
  await page.goto(path);
  return page;
}
const tile = (page: Page, name: RegExp) => page.getByRole("group", { name });
/** Frames from the other browser are arriving in this tile. */
async function expectVideo(page: Page, name: RegExp) {
  await expect
    .poll(async () => tile(page, name).locator("video").first().evaluate((v: HTMLVideoElement) => v.videoWidth).catch(() => 0), {
      timeout: 25_000,
      message: `video from ${name}`,
    })
    .toBeGreaterThan(0);
}
async function joinNow(page: Page) {
  await expect(page.getByText("Before you go in")).toBeVisible();
  await page.getByRole("button", { name: "Go in", exact: true }).click();
  await expect(page.getByRole("region", { name: /^Call:/ })).toBeVisible();
}

test("start a meeting, check devices, join, browse Stayblz with the mini window, leave", async ({ browser }) => {
  const server = paddockServer();
  const page = await open(browser, server, HANA, "/paddock");
  await expect(page.getByRole("heading", { name: "Stayblz Paddock", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Stayblz Paddock" })).toBeVisible(); // sidebar
  await expect(page.getByRole("heading", { name: "No meetings yet" })).toBeVisible();

  await page.getByRole("button", { name: "Start now" }).click();
  await expect(page).toHaveURL(/\/paddock\/[a-z]{4}-[a-z]{4}$/);
  await expect(page.getByRole("heading", { name: "Hana's meeting" })).toBeVisible();
  await expect(page.getByText("No one is in the call yet.")).toBeVisible();
  // The camera preview runs before joining; switching the camera off releases it.
  await expect.poll(() => page.locator(".pd-preview video").evaluate((v: HTMLVideoElement) => v.videoWidth)).toBeGreaterThan(0);
  const check = page.getByRole("list", { name: "Device check" });
  await expect(check.getByRole("listitem").filter({ hasText: "Camera" })).toContainText("Ready");
  await expect(check.getByRole("listitem").filter({ hasText: "Microphone" })).toContainText("Ready");
  await page.getByRole("button", { name: "Turn off camera" }).click();
  await expect(page.getByText("Camera is off")).toBeVisible();
  await expect(check.getByRole("listitem").filter({ hasText: "Camera" })).toContainText("Off");
  await page.getByRole("button", { name: "Turn on camera" }).click();
  await expect(page.locator(".pd-preview video")).toBeVisible();
  // The dock is Stayblz's own: one gate of labelled stalls, and Leave has no hang-up phone.

  await joinNow(page);
  // Like a meeting app: a "ready" card with the link while you're alone.
  const ready = page.getByRole("region", { name: "Your Paddock is open" });
  await expect(ready).toBeVisible();
  await expect(ready.getByLabel("Meeting link")).toHaveValue(/paddock\/[a-z]{4}-[a-z]{4}$/);
  await expect(tile(page, /^Hana Host \(you\)/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Turn off microphone/ })).toBeVisible();

  // Keep the call going while browsing.
  await page.getByRole("button", { name: /Browse Stayblz/ }).click();
  await expect(page).toHaveURL(/\/paddock$/);
  const mini = page.getByRole("region", { name: "Call in progress" });
  await expect(mini).toBeVisible();
  await expect(page.getByText("You're in a call right now.")).toBeVisible();
  await mini.getByRole("button", { name: /Return to the call/ }).first().click();
  await expect(page.getByRole("region", { name: /^Call:/ })).toBeVisible();

  await page.getByRole("button", { name: "Leave or end the call" }).click();
  await page.getByRole("menuitem", { name: "Leave the call" }).click();
  await expect(page.getByRole("heading", { name: "You've left the Paddock" })).toBeVisible();
  await page.getByRole("button", { name: "Back to Stayblz Paddock" }).click();
  await expect(page.getByRole("heading", { name: "Recent" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Hana's meeting" })).toBeVisible();
  await page.context().close();
});

test("two people: video both ways, mute, chat, hands, reactions and host tools", async ({ browser }) => {
  const server = paddockServer();
  const meeting = server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Saturday gallops", invitees: [IVY.id] });
  const hana = await open(browser, server, HANA, `/paddock/${meeting.code}`);
  await joinNow(hana);
  const ivy = await open(browser, server, IVY, `/paddock/${meeting.code}`);
  await expect(ivy.getByText(/Hana Host is in the call/)).toBeVisible();
  await joinNow(ivy);

  // Real video in both directions, with sound playing from a hidden audio element.
  await expectVideo(hana, /^Ivy Invitee/);
  await expectVideo(ivy, /^Hana Host(?! \(you\))/);
  await expect.poll(() => hana.locator(".pd-audio audio.is-voice").count()).toBe(1);

  // Muting shows for the other person.
  await ivy.getByRole("button", { name: /Turn off microphone/ }).click();
  await expect(tile(hana, /^Ivy Invitee, muted/)).toBeVisible();
  await ivy.keyboard.press("Control+d");
  await expect(tile(hana, /^Ivy Invitee(?!, muted)/)).toBeVisible();

  // Chat: a toast for the other person, who opens it.
  await hana.getByRole("button", { name: "Chat", exact: true }).click();
  await hana.getByLabel("Message everyone").fill("Morning, all");
  await hana.keyboard.press("Enter");
  await expect(hana.locator(".pd-msg", { hasText: "Morning, all" })).toBeVisible();
  await ivy.getByRole("button", { name: "Hana Host: Morning, all" }).click();
  await expect(ivy.locator(".pd-chat-list")).toContainText("Morning, all");

  // A raised hand shows in the host's people list; reactions float up.
  await ivy.getByRole("button", { name: /Raise your hand/ }).click();
  await expect(tile(hana, /hand raised/)).toBeVisible();
  await hana.getByRole("tab", { name: /People/ }).click();
  await expect(hana.getByRole("region", { name: "Raised hands" })).toContainText("Ivy Invitee");
  await ivy.getByRole("button", { name: "Send a reaction" }).click();
  await ivy.getByRole("button", { name: "React with 🐎" }).click();
  await expect(hana.locator(".pd-floater-emoji", { hasText: "🐎" })).toBeVisible();

  // Host mutes Ivy: her own browser turns the mic off and says why.
  await hana.getByRole("button", { name: "Options for Ivy Invitee" }).last().click();
  await hana.getByRole("menuitem", { name: "Mute" }).click();
  await expect(ivy.getByText("A host muted your microphone.", { exact: false })).toBeVisible();
  await expect(ivy.getByRole("button", { name: /Turn on microphone/ })).toBeVisible();

  // Ivy leaves: the host is told and sees the "alone" card again.
  await ivy.getByRole("button", { name: "Leave call" }).click();
  await expect(ivy.getByRole("heading", { name: "You've left the Paddock" })).toBeVisible();
  await expect(hana.getByText("Ivy Invitee left")).toBeVisible();
  await expect(hana.getByRole("region", { name: "Your Paddock is open" })).toBeVisible();
  await ivy.context().close();
  await hana.context().close();
});

test("four people all connect: call-setup requests stay under the server's size limit", async ({ browser }) => {
  // One connection offer is about 11 KB and a browser sends one per person. Three in one request went over the
  // API's 32 KB limit, were refused, and were sent again for ever: everyone saw "Connecting…". It needs
  // production's slower answers to show: signals pile up behind the request that is on its way.
  const server = paddockServer();
  server.sends.delayMs = 600;
  const meeting = server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Yard meeting", access: "open" });
  const pages: Page[] = [];
  // Each newcomer has the smallest id so far, so it starts every connection itself: the 4th sends 3 offers at once.
  for (const [who, idStart] of [[HANA, "d"], [IVY, "c"], [SAM, "b"], [TOM, "a"]] as const) {
    const page = await open(browser, server, who, `/paddock/${meeting.code}`, { width: 900, height: 640 }, idStart);
    await joinNow(page);
    pages.push(page);
  }
  const names = [/^Hana Host/, /^Ivy Invitee/, /^Sam Stranger/, /^Tom Teammate/];
  for (const [i, page] of pages.entries()) {
    for (const [j, name] of names.entries()) if (i !== j) await expectVideo(page, name);
    await expect(page.getByText("Connecting…")).toHaveCount(0, { timeout: 20_000 });
    // The room shows how many are here, not a ceiling.
    await expect(page.getByRole("button", { name: "People in the call: 4" })).toBeVisible();
  }
  expect(server.sends.refused).toBe(0);
  expect(server.sends.largest).toBeLessThan(32 * 1024);
  for (const page of pages) await page.context().close();
});

test("a refused call-setup request is never sent again as it was", async ({ browser }) => {
  // A server (or something in front of it) with a much smaller limit than expected: the browser sends less at
  // once instead of repeating the same request, and the call still connects.
  const server = paddockServer();
  server.sends.limit = 13_000; // room for one offer, not two
  server.sends.delayMs = 500; // a slow answer, so Sam's offers to Hana and Ivy wait and go out together
  const meeting = server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Small limit", access: "open" });
  const pages: Page[] = [];
  for (const [who, idStart] of [[HANA, "d"], [IVY, "c"], [SAM, "b"]] as const) {
    const page = await open(browser, server, who, `/paddock/${meeting.code}`, { width: 900, height: 640 }, idStart);
    await joinNow(page);
    pages.push(page);
  }
  // Sam's two offers together are refused once...
  await expect.poll(() => server.sends.refused, { timeout: 15_000 }).toBeGreaterThan(0);
  // ...and then go one at a time: everyone still connects.
  await expectVideo(pages[0], /^Ivy Invitee/);
  await expectVideo(pages[0], /^Sam Stranger/);
  await expectVideo(pages[2], /^Hana Host/);
  await expectVideo(pages[2], /^Ivy Invitee/);
  await expectVideo(pages[1], /^Sam Stranger/);
  expect(server.sends.refused).toBeLessThan(4); // not the same request over and over
  for (const page of pages) await page.context().close();
});

test("guests ask to join with a name; the host lets them in, and can remove them", async ({ browser }) => {
  const server = paddockServer();
  const meeting = server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Vet check-in" });
  const hana = await open(browser, server, HANA, `/paddock/${meeting.code}`);
  await joinNow(hana);

  const guest = await open(browser, server, null, `/paddock/${meeting.code}`);
  await expect(guest.getByRole("heading", { name: "Vet check-in" })).toBeVisible();
  await expect(guest.getByText("1 person is in the call.")).toBeVisible(); // no names for guests
  await guest.getByRole("button", { name: "Knock to go in" }).click();
  await expect(guest.getByText(/Enter your name/)).toBeVisible();
  await guest.getByLabel("Your name").fill("Gail Guest");
  await guest.getByRole("button", { name: "Knock to go in" }).click();
  await expect(guest.getByText("Waiting for the host to let you in…")).toBeVisible();

  const ask = hana.getByRole("alert").filter({ hasText: "Gail Guest (guest) wants to join" });
  await expect(ask).toBeVisible();
  await ask.getByRole("button", { name: "Admit" }).click();
  await expect(guest.getByRole("region", { name: /^Call: Vet check-in/ })).toBeVisible();
  await expectVideo(guest, /^Hana Host/);
  await expectVideo(hana, /^Gail Guest/);
  await expect(tile(hana, /^Gail Guest/).getByText("Guest", { exact: true })).toBeVisible();

  await hana.getByRole("button", { name: "Options for Gail Guest" }).last().click();
  await hana.getByRole("menuitem", { name: "Remove from call" }).click();
  await hana.getByRole("alertdialog", { name: "Remove Gail Guest?" }).getByRole("button", { name: "Remove" }).click();
  await expect(guest.getByRole("heading", { name: "You were removed from the call" })).toBeVisible();
  await expect(guest.getByRole("button", { name: "Go back in" })).toHaveCount(0);
  await guest.context().close();
  await hana.context().close();
});

test("schedule a meeting with a calendar file; wrong codes are explained", async ({ browser }) => {
  const server = paddockServer();
  const page = await open(browser, server, HANA, "/paddock");
  await page.getByRole("button", { name: "Schedule", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Schedule a meeting" });
  await dialog.getByLabel("Meeting name").fill("Breeze-up review");
  const tomorrow = new Date(Date.now() + 86_400_000);
  const day = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;
  await dialog.getByLabel("Date").fill(day);
  await dialog.getByLabel("Start time").fill("09:30");
  await dialog.getByLabel("Length").selectOption("45");
  await dialog.getByText("Any Stayblz member with the link").click();
  await dialog.getByRole("button", { name: "Schedule meeting" }).click();
  const ready = page.getByRole("dialog", { name: "Your Paddock is ready" });
  await expect(ready.getByLabel("Meeting link")).toHaveValue(/\/paddock\/[a-z]{4}-[a-z]{4}$/);
  const sent = server.posts.find((p) => p.path === "/api/paddock")!.body;
  expect(sent).toMatchObject({ title: "Breeze-up review", durationMinutes: 45, access: "open", guestsAllowed: true, inviteeIds: [] });
  expect(new Date(sent.scheduledFor).getHours()).toBe(9);
  await ready.locator(".dlg-actions").getByRole("button", { name: "Close" }).click();

  // The week strip jumps to that day and shows the meeting with its time.
  await expect(page.getByRole("button", { name: /has meetings/, pressed: true })).toBeVisible();
  await expect(page.locator(".pd-meeting", { hasText: "Breeze-up review" })).toContainText(/9:30 AM – 10:15 AM/);
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Coming up" })).toBeVisible();
  await expect(page.getByText(/Tomorrow at 9:30/)).toBeVisible();
  // Let the page finish scrolling first: a menu closes when its button scrolls away.
  await page.getByRole("button", { name: "More for Breeze-up review" }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await page.getByRole("button", { name: "More for Breeze-up review" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Add to calendar (.ics)" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("Breeze-up review.ics");
  const text = await (await file.createReadStream()).toArray().then((chunks) => Buffer.concat(chunks).toString("utf8"));
  expect(text).toContain("SUMMARY:Breeze-up review");
  expect(text).toMatch(/URL:http:\/\/127\.0\.0\.1:5178\/paddock\/[a-z]{4}-[a-z]{4}/);

  await page.getByLabel("Paddock code or link").fill("not a code");
  await page.getByRole("button", { name: "Go", exact: true }).click();
  await expect(page.getByText(/Enter a Paddock code like abcd-efgh/)).toBeVisible();
  await page.getByLabel("Paddock code or link").fill("https://stayblz-app.com/paddock/zzzz-zzzz");
  await page.getByRole("button", { name: "Go", exact: true }).click();
  await expect(page).toHaveURL(/\/paddock\/zzzz-zzzz$/);
  await expect(page.getByRole("heading", { name: "We couldn't find that meeting" })).toBeVisible();
  await page.context().close();
});

test("repeating meetings: quick start time, every week, on the mini calendar, and a repeating calendar file", async ({ browser }) => {
  const server = paddockServer();
  const page = await open(browser, server, HANA, "/paddock");
  const calendar = page.locator(".pd-cal");
  await expect(calendar.getByRole("heading", { level: 2 })).toHaveText(new Date().toLocaleDateString([], { month: "long", year: "numeric" }));

  // Pick a day ahead on the mini calendar, then schedule on it: the date is already filled in.
  const ahead = new Date();
  ahead.setDate(ahead.getDate() + 2);
  if (ahead.getMonth() !== new Date().getMonth()) await calendar.getByRole("button", { name: "Next month" }).click();
  await calendar.getByRole("button", { name: new RegExp(`^${ahead.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}`) }).click();
  await calendar.getByRole("button", { name: /^Schedule on / }).click();
  const dialog = page.getByRole("dialog", { name: "Schedule a meeting" });
  const pad = (n: number) => String(n).padStart(2, "0");
  await expect(dialog.getByLabel("Date")).toHaveValue(`${ahead.getFullYear()}-${pad(ahead.getMonth() + 1)}-${pad(ahead.getDate())}`);

  // One tap for a usual time; repeat every week with a reminder.
  await dialog.getByLabel("Meeting name").fill("Weekly yard meeting");
  await dialog.getByRole("button", { name: /^Tomorrow at/ }).click();
  await expect(dialog.getByLabel("Start time")).toHaveValue("09:00");
  const weekday = new Date(Date.now() + 86_400_000).toLocaleDateString([], { weekday: "long" });
  await dialog.getByLabel("Repeats").selectOption({ label: `Every ${weekday}` });
  await expect(dialog.getByText(/same link every time/)).toBeVisible();
  await dialog.getByLabel("Reminder").selectOption({ label: "15 minutes before" });
  await dialog.getByRole("button", { name: "Schedule meeting" }).click();
  await page.getByRole("dialog", { name: "Your Paddock is ready" }).locator(".dlg-actions").getByRole("button", { name: "Close" }).click();
  const sent = server.posts.find((p) => p.path === "/api/paddock")!.body;
  expect(sent).toMatchObject({ title: "Weekly yard meeting", repeat: "weekly", repeatUntil: null, remindMinutes: 15 });
  expect(sent.timeZone).toBeTruthy();

  // It shows on that day, and the next weeks on the calendar have meetings too.
  const card = page.locator(".pd-agenda > .pd-cards .pd-meeting", { hasText: "Weekly yard meeting" });
  await expect(card).toContainText(`Every ${weekday}`);
  const nextWeek = new Date(Date.now() + 8 * 86_400_000);
  if (nextWeek.getMonth() !== new Date(Date.now() + 86_400_000).getMonth()) await calendar.getByRole("button", { name: "Next month" }).click();
  const nextDay = calendar.getByRole("button", { name: new RegExp(`^${nextWeek.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}.*1 meeting`) });
  await nextDay.click();
  await expect(card).toBeVisible();
  // Arrow keys move along the calendar.
  await nextDay.press("ArrowRight");
  await expect(calendar.locator(".pd-cal-day.is-selected")).toBeFocused();
  await expect(card).toHaveCount(0);

  // The calendar file repeats too.
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await page.getByRole("button", { name: "More for Weekly yard meeting" }).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await page.getByRole("button", { name: "More for Weekly yard meeting" }).first().click();
  const download = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Add all dates to calendar (.ics)" }).click();
  const text = await (await (await download).createReadStream()).toArray().then((chunks) => Buffer.concat(chunks).toString("utf8"));
  expect(text).toContain("RRULE:FREQ=WEEKLY");
  expect(text).toMatch(/DTSTART;TZID=[A-Za-z_]+(\/[A-Za-z_]+)*:\d{8}T090000/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.context().close();
});

test("phones: compact controls, panels open as a sheet, nothing scrolls sideways", async ({ browser }) => {
  const server = paddockServer();
  const meeting = server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Barn huddle" });
  const page = await open(browser, server, HANA, `/paddock/${meeting.code}`, { width: 375, height: 740 });
  await expect(page.getByRole("heading", { name: "Barn huddle" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await joinNow(page);
  const dock = page.locator(".pd-dock");
  await expect(dock.getByRole("button", { name: "Microphone options" })).toHaveCount(0);
  await expect(dock.getByRole("button", { name: /^People/ })).toHaveCount(0);
  await dock.getByRole("button", { name: "More options" }).click();
  await page.getByRole("menuitem", { name: "People (1)" }).click();
  await expect(page.getByRole("tab", { name: /People/ })).toHaveAttribute("aria-selected", "true");
  const box = await page.locator(".pd-panel").boundingBox();
  expect(box!.width).toBeGreaterThan(340);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Close panel" }).click();
  await expect(page.locator(".pd-panel")).toHaveCount(0);
  await page.context().close();
});

test("calls ring: an invited person hears it anywhere in Stayblz and joins with one tap; declining tells the caller", async ({ browser }) => {
  const server = paddockServer();
  const meeting = server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Quick call", invitees: [IVY.id] });
  const hana = await open(browser, server, HANA, `/paddock/${meeting.code}`);
  await joinNow(hana);
  const ivy = await open(browser, server, IVY, "/paddock");
  await expect(ivy.getByRole("heading", { name: "Stayblz Paddock", level: 1 })).toBeVisible();

  // Ring, decline: the caller hears about it.
  await hana.getByRole("button", { name: "More options" }).click();
  await hana.getByRole("menuitem", { name: "Ring people who aren't here" }).click();
  await expect(hana.getByText("Ringing Ivy Invitee…")).toBeVisible();
  const card = ivy.getByRole("alertdialog", { name: "Video call from Hana Host" });
  await expect(card).toContainText("Quick call");
  await card.getByRole("button", { name: "Decline call from Hana Host" }).click();
  await expect(card).toHaveCount(0);
  await expect(hana.getByText("Ivy Invitee can't join right now")).toBeVisible();

  // Ring again from People; this time Ivy answers and is straight in the call.
  await hana.getByRole("button", { name: /^People/ }).first().click();
  await hana.getByRole("button", { name: "Ring invited" }).click();
  await ivy.getByRole("button", { name: "Join call from Hana Host" }).click();
  await expect(ivy.getByRole("region", { name: "Call: Quick call" })).toBeVisible();
  await expectVideo(hana, /^Ivy Invitee/);
  await expect(ivy.getByRole("alertdialog")).toHaveCount(0);
  await ivy.context().close();
  await hana.context().close();
});

test("host controls: chat off for everyone, spotlight, and the host admits a guest from the mini window", async ({ browser }) => {
  const server = paddockServer();
  const meeting = server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Yard meeting", invitees: [IVY.id] });
  const hana = await open(browser, server, HANA, `/paddock/${meeting.code}`);
  await joinNow(hana);
  const ivy = await open(browser, server, IVY, `/paddock/${meeting.code}`);
  await joinNow(ivy);

  await hana.getByRole("button", { name: "Host controls" }).click();
  await hana.getByRole("switch", { name: /Send chat messages/ }).uncheck();
  await expect(ivy.getByText(/turned off chat for everyone/)).toBeVisible();
  await ivy.getByRole("button", { name: "Chat", exact: true }).click();
  await expect(ivy.getByLabel("Message everyone")).toBeDisabled();
  await expect(ivy.getByText("The host turned off chat for everyone.")).toBeVisible();

  // Spotlight for everyone shows on every screen.
  await hana.getByRole("button", { name: "Options for Ivy Invitee" }).first().click();
  await hana.getByRole("menuitem", { name: "Spotlight for everyone" }).click();
  await expect(tile(ivy, /^Ivy Invitee \(you\)/).getByText("Spotlight")).toBeVisible();

  // Hana browses Stayblz; a guest asks to join; she lets them in from the mini window.
  await hana.getByRole("button", { name: /Browse Stayblz/ }).click();
  const mini = hana.getByRole("region", { name: "Call in progress" });
  await expect(mini).toBeVisible();
  const guest = await open(browser, server, null, `/paddock/${meeting.code}`);
  await guest.getByLabel("Your name").fill("Gus Guest");
  await guest.getByRole("button", { name: "Knock to go in" }).click();
  await expect(guest.getByText("Waiting for the host to let you in…")).toBeVisible();
  await expect(mini.getByText("Gus Guest")).toBeVisible();
  await mini.getByRole("button", { name: "Admit" }).click();
  await expect(guest.getByRole("region", { name: /^Call: Yard meeting/ })).toBeVisible();
  for (const p of [guest, ivy, hana]) await p.context().close();
});

test("layout choices are kept, and the shared confirm dialog is glass", async ({ browser }) => {
  const server = paddockServer();
  const meeting = server.addMeeting({ hostId: HANA.id, hostName: HANA.displayName, title: "Layout check" });
  const hana = await open(browser, server, HANA, `/paddock/${meeting.code}`);
  await joinNow(hana);
  await hana.getByRole("button", { name: "More options" }).click();
  await hana.getByRole("menuitem", { name: "Change layout" }).click();
  const dialog = hana.getByRole("dialog", { name: "Change layout" });
  await dialog.getByText("Tiled", { exact: true }).click();
  await dialog.getByRole("switch", { name: /Hide my own tile/ }).check();
  await dialog.getByRole("button", { name: "Done" }).click();
  expect(await hana.evaluate(() => JSON.parse(localStorage.getItem("stayblz.paddock.view") ?? "{}"))).toMatchObject({ mode: "grid", hideSelf: true });
  await hana.getByRole("button", { name: "Leave or end the call" }).click();
  await hana.getByRole("menuitem", { name: "End the call for everyone" }).click();
  const confirm = hana.getByRole("alertdialog", { name: "End the call for everyone?" });
  await expect(confirm).toHaveClass(/gx-layer/);
  await confirm.getByRole("button", { name: "End for everyone" }).click();
  await expect(hana.getByRole("heading", { name: "The call has ended" })).toBeVisible();
  await hana.context().close();
});
