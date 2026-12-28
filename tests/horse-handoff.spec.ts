import { expect, test, type Page, type Route } from "@playwright/test";

const shots = "/workspace/horse-handoff-shots";
const token = "a".repeat(64);
const user = { id: "owner-1", username: "jason", displayName: "Jason Berry", role: "member", email: "jason@example.test" };
const trainer = { id: "trainer-1", username: "rigo", displayName: "Rigo Guillen", role: "member", email: "rigo@example.test" };

const horses = [
  { id: "11111111-1111-4111-8111-111111111111", name: "XS NME", breed: "Thoroughbred", sex: "gelding", mine: true, coverImageId: null, stats: { starts: 4, wins: 1, places: 1, shows: 0, earningsCents: 0, lastRace: null } },
  { id: "22222222-2222-4222-8222-222222222222", name: "Fedra", breed: "Thoroughbred", sex: "mare", mine: true, coverImageId: null, stats: { starts: 2, wins: 0, places: 1, shows: 0, earningsCents: 0, lastRace: null } },
];

function ownerHandoff(display = { key: "sent", label: "Sent" }, extra: Record<string, unknown> = {}) {
  return {
    id: "h1",
    recipientRole: "trainer",
    recipientRoleLabel: "Trainer",
    recipientName: "Rigo Guillen",
    recipientPhone: "+16025550142",
    recipientEmail: null,
    note: "Both ready to breeze.",
    status: display.key === "returned" ? "returned" : display.key === "accepted" ? "accepted" : "sent",
    display,
    shareUrl: "https://stayblz-app.com/handoff/" + token,
    sentAt: "2026-12-27T15:00:00Z",
    openedAt: display.key === "sent" ? null : "2026-12-27T15:20:00Z",
    acceptedAt: ["accepted", "returned"].includes(display.key) ? "2026-12-27T16:00:00Z" : null,
    returnedAt: null,
    lastRemindedAt: display.key === "pending" ? "2026-12-28T15:00:00Z" : null,
    reminderCount: display.key === "pending" ? 1 : 0,
    delivery: { sms: "sent", email: "none" },
    horses: horses.map((h) => ({
      id: h.id,
      name: h.name,
      breed: h.breed,
      sex: h.sex,
      photoUrl: null,
      handoffStatus: display,
      returnedAt: display.key === "returned" ? "2026-12-30T18:00:00Z" : null,
      returnStrategy: null,
    })),
    ...extra,
  };
}

async function mock(page: Page, opts: { signedIn: null | typeof user; handoffs?: unknown[]; preview?: Record<string, unknown> }) {
  let list = opts.handoffs ?? [];
  const calls: { method: string; path: string; body: unknown }[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    let body: unknown = null;
    try { body = req.postDataJSON(); } catch { body = null; }
    calls.push({ method: req.method(), path, body });
    if (path === "/api/auth/session" || path === "/api/auth/refresh") return route.fulfill({ json: { user: opts.signedIn } });
    if (path === "/api/auth/me") return opts.signedIn ? route.fulfill({ json: { user: opts.signedIn } }) : route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/community/me") return route.fulfill({ json: { settings: {}, person: { id: "owner-1", name: "Jason Berry" } } });
    if (path === "/api/community/people/owner-1/horses") return route.fulfill({ json: { horses, restricted: false } });
    if (path === "/api/horse-handoffs" && req.method() === "GET") return route.fulfill({ json: { handoffs: list } });
    if (path === "/api/horse-handoffs" && req.method() === "POST") {
      const created = ownerHandoff();
      list = [created];
      return route.fulfill({ status: 201, json: { handoff: created } });
    }
    if (path === "/api/public/handoffs/" + token) {
      return route.fulfill({ json: {
        valid: true, status: "sent", display: { key: "pending", label: "Pending acceptance" }, senderName: "Jason Berry",
        recipientName: "Rigo Guillen", recipientRole: "trainer", recipientRoleLabel: "Trainer", note: "Both ready to breeze.",
        sentAt: "2026-12-27T15:00:00Z", acceptedByMe: false, acceptedByOther: false, isSender: false,
        horses: horses.map((h) => ({ id: h.id, name: h.name, breed: h.breed, sex: h.sex, foaledYear: 2022, sire: "Sire", dam: "Dam", photoUrl: null })),
        ...opts.preview,
      } });
    }
    if (path === "/api/public/handoffs/" + token + "/accept") return route.fulfill({ json: { ok: true, landing: "/horses-in-my-care", alreadyAccepted: false } });
    if (path === "/api/horse-handoffs/care") return route.fulfill({ json: { handoffs: [{
      id: "h1", token, senderName: "Jason Berry", recipientRole: "trainer", recipientRoleLabel: "Trainer", note: "Both ready to breeze.",
      acceptedAt: "2026-12-27T16:00:00Z", status: "accepted", display: { key: "accepted", label: "In training" },
      horses: horses.map((h) => ({ id: h.id, name: h.name, breed: h.breed, sex: h.sex, photoUrl: null, returnedAt: null, handoffStatus: { key: "accepted", label: "In training" } })),
    }] } });
    if (/^\/api\/horse-handoffs\/h1\/horses\//.test(path) && req.method() === "GET") {
      const h = horses.find((x) => path.endsWith(x.id)) ?? horses[0];
      return route.fulfill({ json: {
        handoffId: "h1", senderName: "Jason Berry", recipientRole: "trainer", recipientRoleLabel: "Trainer", note: "Both ready to breeze.", returnedAt: null,
        horse: { id: h.id, name: h.name, breed: h.breed, sex: h.sex, foaledYear: 2022, color: "Bay", sire: "Sire", dam: "Dam", status: "training", location: "Turf Paradise", description: "Easy keeper. Light work daily.", photoUrl: null, photos: [] },
        vetRecords: [{ id: "v1", kind: "vaccine", date: "2026-11-02", notes: "Flu/rhino booster", expiresOn: null, nextDue: "2027-05-02", shoeType: "" }],
        raceHistory: [{ id: "r1", date: "2026-10-12", track: "Turf Paradise", raceName: "Allowance", distance: "6f", surface: "dirt", finish: 2, fieldSize: 8, earningsCents: 400000, notes: "" }],
        papers: [{ id: "p1", kind: "coggins", title: "Coggins", expiresOn: "2027-03-01" }],
      } });
    }
    return route.fulfill({ json: {} });
  });
  return calls;
}

for (const vp of [{ name: "mobile", width: 390, height: 844 }, { name: "desktop", width: 1280, height: 800 }]) {
  test.describe(vp.name, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("owner sends two horses from My Horses in one screen", async ({ page }) => {
      const calls = await mock(page, { signedIn: user, handoffs: [] });
      await page.goto("/account/horses");
      const panel = page.locator("#handoffs");
      await expect(panel.getByRole("button", { name: "Send horse" })).toBeVisible({ timeout: 20000 });
      await panel.getByRole("button", { name: "Send horse" }).click();
      const dialog = page.getByRole("dialog", { name: "Send horse" });
      await expect(dialog.getByLabel("XS NME")).toBeVisible();
      await dialog.getByLabel("XS NME").check();
      await dialog.getByLabel("Fedra").check();
      await dialog.getByRole("radio", { name: "Trainer" }).click();
      await dialog.getByLabel("Trainer name").fill("Rigo Guillen");
      await dialog.getByLabel("Phone (text)").fill("602-555-0142");
      await page.screenshot({ path: shots + "/" + vp.name + "-01-send-sheet.png", fullPage: false });
      await dialog.getByRole("button", { name: "Send 2 horses" }).click();
      await expect(page.getByRole("dialog", { name: "Handoff sent" })).toBeVisible();
      await expect(page.getByText("Text sent")).toBeVisible();
      const post = calls.find((c) => c.method === "POST" && c.path === "/api/horse-handoffs");
      expect((post?.body as { horseIds: string[] }).horseIds.sort()).toEqual(horses.map((h) => h.id).sort());
      await page.screenshot({ path: shots + "/" + vp.name + "-02-sent-confirmation.png" });
    });

    test("owner sees live status, follow-ups, resend and returned strategy", async ({ page }) => {
      await mock(page, { signedIn: user, handoffs: [
        ownerHandoff({ key: "pending", label: "Pending acceptance" }),
        { ...ownerHandoff({ key: "accepted", label: "At breeding farm" }), id: "h2", recipientRole: "breeding_farm", recipientRoleLabel: "Breeding farm", recipientName: "Supreme Q Farm" },
        { ...ownerHandoff({ key: "returned", label: "Returned" }), id: "h3" },
      ] });
      await page.goto("/account/horses#handoffs");
      const panel = page.locator("#handoffs");
      await expect(panel.getByText("Pending acceptance").first()).toBeVisible({ timeout: 20000 });
      await expect(panel.getByText("At breeding farm").first()).toBeVisible();
      await expect(panel.getByText("1 follow-up")).toBeVisible();
      await expect(panel.getByRole("button", { name: "Resend" })).toBeVisible();
      await expect(panel.getByRole("button", { name: "Update strategy" }).first()).toBeVisible();
      await panel.scrollIntoViewIfNeeded();
      await panel.screenshot({ path: shots + "/" + vp.name + "-03-owner-status.png" });
    });

    test("claim page for a signed-out recipient", async ({ page }) => {
      await mock(page, { signedIn: null });
      await page.goto("/handoff/" + token);
      await expect(page.getByRole("heading", { name: "Jason Berry sent you 2 horses" })).toBeVisible({ timeout: 20000 });
      await expect(page.getByText("XS NME")).toBeVisible();
      await expect(page.getByText("Fedra")).toBeVisible();
      await expect(page.getByRole("link", { name: "Accept horses" })).toBeVisible();
      await page.screenshot({ path: shots + "/" + vp.name + "-04-claim-signed-out.png", fullPage: true });
    });

    test("existing user accepts in one tap and lands on Horses in My Care", async ({ page }) => {
      await mock(page, { signedIn: trainer });
      await page.goto("/handoff/" + token);
      await expect(page.getByRole("button", { name: "Accept 2 horses" })).toBeVisible({ timeout: 20000 });
      await page.screenshot({ path: shots + "/" + vp.name + "-05-claim-signed-in.png", fullPage: true });
      await page.getByRole("button", { name: "Accept 2 horses" }).click();
      await expect(page).toHaveURL(/\/horses-in-my-care$/);
      await expect(page.getByRole("heading", { name: "Horses in My Care" })).toBeVisible();
      await expect(page.getByText("Track billing & expenses for these horses in Barn Office")).toBeVisible();
      await page.screenshot({ path: shots + "/" + vp.name + "-06-horses-in-my-care.png", fullPage: true });
      await page.getByRole("button", { name: "Open profile & records" }).first().click();
      await expect(page.getByRole("heading", { name: "Vet records & papers" })).toBeVisible();
      await expect(page.getByText("Flu/rhino booster")).toBeVisible();
      await page.screenshot({ path: shots + "/" + vp.name + "-07-care-horse-detail.png", fullPage: true });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(1);
    });
  });
}
