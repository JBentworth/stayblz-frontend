import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const ART = "/opt/cursor/artifacts";
const disclaimer = "Stayblz does not establish legal ownership. Ownership is recorded by The Jockey Club (Thoroughbreds) and AQHA (Quarter Horses).";

const horse = {
  id: HORSE,
  ownerId: ME,
  name: "Avant Glory",
  breed: "Thoroughbred",
  sex: "mare",
  foaledYear: 2019,
  color: "Bay",
  sire: "Khozan",
  dam: "Shes Got the Look",
  status: "racing",
  trainer: "",
  location: "",
  description: "",
  owned: false,
  registryDocumented: false,
  disclaimer,
  mine: true,
  role: "lead",
  visibility: "members",
  coverImageId: null,
  stats: { starts: 4, wins: 1, places: 0, shows: 1, earningsCents: 1200000, lastRace: null },
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  images: [],
  records: [],
  owner: { id: ME, name: "Jason Berry", headline: "Owner", isFollowing: false, me: true },
};

async function signedIn(page: Page) {
  const records: Record<string, unknown>[] = [];
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    const user = { id: ME, username: "jason", displayName: "Jason Berry", role: "member", email: "jason@example.com" };
    if (path === "/api/auth/session" || path === "/api/auth/me") return route.fulfill({ json: { user } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [] } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/notifications") return route.fulfill({ json: { alerts: [], unread: 0 } });
    if (path === "/api/features")
      return route.fulfill({ json: { ownershipStates: true, transfers: true, breedConfirmation: true, registryMemberships: true, registryFilings: true } });
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse } });
    if (path === `/api/community/horses/${HORSE}/posts`) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/horse-papers/${HORSE}`) return route.fulfill({ json: { papers: [], role: "lead" } });
    if (path === `/api/my-horses/${HORSE}/claim` && method === "POST")
      return route.fulfill({
        status: 201,
        json: {
          claim: { id: "44444444-4444-4444-8444-444444444444", horseId: HORSE, status: "claim_pending", evidence: "transfer", breed: "thoroughbred", registry: "", registrationNumber: "", documentName: "", hasFile: false, createdAt: "2026-12-13T00:00:00.000Z" },
          disclaimer,
        },
      });
    if (path === `/api/my-horses/${HORSE}/send` && method === "POST")
      return route.fulfill({
        status: 201,
        json: {
          provider: { id: "55555555-5555-4555-8555-555555555555", providerType: "trainer", access: "view", defaultPayer: "owner", status: "pending", canBill: false, billingEnabled: false, createdAt: "2026-12-13T00:00:00.000Z" },
          link: null,
          suggestedText: null,
        },
      });
    if (path === `/api/my-horses/${HORSE}/providers`)
      return route.fulfill({ json: { providers: [{ id: "55555555-5555-4555-8555-555555555555", providerType: "trainer", accountId: "66666666-6666-4666-8666-666666666666", access: "view", defaultPayer: "owner", status: "pending", canBill: false, billingEnabled: false, createdAt: "2026-12-13T00:00:00.000Z", acceptedAt: null, endedAt: null }] } });
    if (path === `/api/my-horses/${HORSE}/activity`)
      return route.fulfill({ json: { activity: [{ id: "77777777-7777-4777-8777-777777777777", actorId: ME, action: "sent", summary: "Sent to a trainer", createdAt: "2026-12-13T18:00:00.000Z" }] } });
    if (path === `/api/horses/${HORSE}/records` && method === "GET") return route.fulfill({ json: { records } });
    if (path === `/api/horses/${HORSE}/records` && method === "POST") {
      const record = { id: "88888888-8888-4888-8888-888888888888", horseId: HORSE, providerId: null, authorId: ME, kind: "vaccine", recordOn: "2026-12-13", notes: "Flu/rhino.", expiresOn: null, shoeType: null, front: null, hind: null, nextDue: null, createdAt: "2026-12-13T18:00:00.000Z" };
      records.unshift(record);
      return route.fulfill({ status: 201, json: { record } });
    }
    if (path === `/api/my-horses/${HORSE}/transfers`) return route.fulfill({ json: { transfer: null, disclaimer } });
    if (path === "/api/provider-invites")
      return route.fulfill({
        json: {
          invites: [{ id: "99999999-9999-4999-8999-999999999999", horseId: HORSE, horseName: "Avant Glory", breed: "Thoroughbred", providerType: "vet", access: "view", createdAt: "2026-12-13T12:00:00.000Z" }],
        },
      });
    return route.fulfill({ json: {} });
  });
}

async function shot(page: Page, name: string) {
  if (!existsSync(ART)) mkdirSync(ART, { recursive: true });
  await page.screenshot({ path: `${ART}/${name}.png`, fullPage: false });
}

test("a pending claim unlocks view-only send without reloading the horse", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await signedIn(page);
  await page.goto(`/account/horses/${HORSE}/care?panel=claim`);
  await expect(page.getByText("Unverified").first()).toBeVisible();
  await page.getByRole("button", { name: /Self-claim only/ }).click();
  await page.getByRole("button", { name: "Submit self-claim" }).click();
  await expect(page.getByText("Claim pending").first()).toBeVisible();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("button", { name: "View only" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Edit records", exact: true })).toBeDisabled();
  await expect(page.getByText("A pending claim can share View only.")).toBeVisible();
  await page.getByRole("group", { name: "Who" }).getByRole("button", { name: "Trainer" }).click();
  await page.getByLabel("Or email").fill("trainer@example.com");
  await page.locator("form").getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("will see this in their invites")).toBeVisible();

  await page.locator(".care-tabs").getByRole("button", { name: "Records", exact: true }).click();
  await page.getByRole("group", { name: "Kind" }).getByRole("button", { name: "Vaccines" }).click();
  const records = page.locator("form");
  await records.getByRole("button", { name: "Date, choose a date" }).click();
  const sheet = page.getByRole("dialog", { name: "Date" });
  for (let i = 0; i < 18 && !(await sheet.locator("h3").innerText()).includes("December 2026"); i++) {
    const heading = await sheet.locator("h3").innerText();
    const forward = Date.parse(heading.replace(" ", " 1, ")) < Date.parse("December 1, 2026");
    await sheet.getByRole("button", { name: forward ? "Next month" : "Previous month" }).click();
  }
  await sheet.getByRole("button", { name: "December 13, 2026" }).click();
  await records.getByLabel("Notes").fill("Flu/rhino.");
  await page.getByRole("button", { name: "Add record" }).click();
  await expect(page.getByText("Vaccines · Dec 13, 2026")).toBeVisible();
  await expect(page.getByText("Flu/rhino.")).toBeVisible();

  await page.locator(".care-tabs").getByRole("button", { name: "Access", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Who has access" })).toBeVisible();
  await expect(page.getByText("Sent to a trainer")).toBeVisible();
  await page.getByRole("button", { name: "End access" }).click();

  await page.goto("/care/invites");
  await expect(page.getByRole("heading", { name: "Invites" })).toBeVisible();
  await expect(page.getByText("Avant Glory")).toBeVisible();
  await expect(page.getByRole("button", { name: "Accept" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Decline" })).toBeVisible();
});

for (const width of [390, 768, 1280, 1440]) {
  test(`care flows at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 900 });
    await signedIn(page);
    const frame = async (heading: string, file: string) => {
      const title = page.getByRole("heading", { name: heading });
      await expect(title).toBeVisible();
      await expect.poll(async () => page.locator(".care-card").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
      await expect(page.locator(".care-card")).toContainText(heading);
      await page.evaluate(() => window.scrollTo(0, 0));
      await shot(page, file);
    };
    await page.goto(`/account/horses/${HORSE}/care?panel=claim`);
    await expect(page.getByRole("link", { name: "Back to My horses" })).toHaveCount(0);
    if (width <= 900) await expect(page.locator(".gx-mobile-back")).toBeVisible();
    const tabs = page.locator(".care-tabs");
    const strip = await tabs.evaluate((el) => {
      const host = el.getBoundingClientRect();
      const buttons = [...el.querySelectorAll("button")];
      const rows = new Set(buttons.map((button) => Math.round(button.getBoundingClientRect().top)));
      const clipped = buttons.some((button) => {
        const box = button.getBoundingClientRect();
        return button.scrollWidth > button.clientWidth + 1 || box.left < host.left - 1 || box.right > host.right + 1;
      });
      return { rows: rows.size, clipped, overflow: el.scrollWidth > el.clientWidth + 1 };
    });
    expect(strip, `tabs are uneven at ${width}`).toEqual({ rows: 1, clipped: false, overflow: false });
    await frame("Claim ownership", `care-polish-claim-${width}`);
    const native = await page.evaluate(() => {
      const shown = (el: Element) => {
        const style = getComputedStyle(el);
        const box = el.getBoundingClientRect();
        return style.visibility !== "hidden" && style.display !== "none" && Number(style.opacity) > 0.2 && box.width > 8 && box.height > 8;
      };
      return {
        date: [...document.querySelectorAll('input[type="date"]')].filter(shown).length,
        file: [...document.querySelectorAll('input[type="file"]')].filter(shown).length,
        grip: [...document.querySelectorAll("textarea")].filter((el) => shown(el) && getComputedStyle(el).resize !== "none").length,
      };
    });
    expect(native, `native chrome on claim at ${width}`).toEqual({ date: 0, file: 0, grip: 0 });
    await page.getByRole("button", { name: /Self-claim only/ }).click();
    await page.getByRole("button", { name: "Submit self-claim" }).click();
    await expect(page.getByText("Claim pending").first()).toBeVisible();

    await page.getByRole("button", { name: "Send", exact: true }).click();
    await frame("Send to trainer, vet or farrier", `care-polish-send-${width}`);
    if (width <= 900) {
      const clears = async (locator: ReturnType<typeof page.locator>, label: string) => {
        await locator.evaluate((el) => el.scrollIntoView({ block: "end", inline: "nearest" }));
        const ok = await locator.evaluate((el) => {
          const bar = document.querySelector(".gx-tabbar")?.getBoundingClientRect();
          if (!bar) return false;
          const box = el.getBoundingClientRect();
          return box.bottom <= bar.top + 1 && box.top >= 0;
        });
        expect(ok, `${label} scrolls fully above the tab bar at ${width}`).toBe(true);
      };
      await clears(page.getByLabel("Or email"), "email");
      await clears(page.locator("form").getByRole("button", { name: "Send" }), "send button");
      await shot(page, `care-polish-send-clear-${width}`);
    }

    await page.locator(".care-tabs").getByRole("button", { name: "Records", exact: true }).click();
    await frame("Records", `care-polish-records-${width}`);
    const kindRows = await page.getByRole("group", { name: "Kind" }).evaluate((el) => {
      const counts = new Map<number, number>();
      for (const button of el.querySelectorAll("button")) {
        const top = Math.round(button.getBoundingClientRect().top);
        counts.set(top, (counts.get(top) ?? 0) + 1);
      }
      return [...counts.values()];
    });
    expect(kindRows, `kind grid at ${width}`).toEqual([3, 3, 1]);
    await expect(page.getByText("Upload file")).toBeVisible();
    await expect(page.getByRole("button", { name: "Date, choose a date" })).toBeVisible();

    await page.locator(".care-tabs").getByRole("button", { name: "Access", exact: true }).click();
    await frame("Who has access", `care-polish-access-${width}`);
    for (const name of ["View only", "Edit records", "Edit records and bill"]) {
      const box = await page.locator(".care-levels").getByRole("button", { name, exact: true }).boundingBox();
      expect(box && box.height >= 44, `${name} chip at ${width}`).toBe(true);
    }

    await page.locator(".care-tabs").getByRole("button", { name: "Transfer", exact: true }).click();
    await frame("Transfer ownership", `care-polish-transfer-${width}`);
  });
}
