import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";

const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DEADLINE = "d-pay";

const member = {
  id: USER,
  username: "owner",
  displayName: "Example Owner",
  role: "member",
  platformRole: "member",
  emailVerified: true,
  profile: { firstName: "Example", lastName: "Owner" },
  preferences: { updatesSeenAt: "2099-01-01T00:00:00.000Z", updatesPopup: false },
};

test("the pay kit stays hidden until FEATURE_NOMINATION_PAY is on", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session") return route.fulfill({ json: { user: member, passSeconds: 3600 } });
    if (path === "/api/features") return route.fulfill({ json: { nominationsCalendar: true, nominationPay: false } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path.startsWith("/api/messages")) return route.fulfill({ json: { personal: 0, alerts: [], alertsUnread: 0 } });
    return route.fulfill({ json: {} });
  });
  await page.goto(`/nominations/races/race-preview/pay?deadlineId=${DEADLINE}`);
  await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible();
});

test("a returning member with one horse reaches the kit in three taps", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true, nominationPay: true, nominationChecks: false });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0 });
    if (path === "/api/nominations/my-schedule") {
      return json({
        schedule: [{
          horseId: "horse-colt",
          horseName: "Preview Yearling",
          raceId: "race-preview",
          raceName: "Preview Cup",
          deadlineId: DEADLINE,
          label: "Sustaining payment",
          dueOn: "2026-12-17",
          amountCents: 25000,
          paymentStatus: "unpaid",
          payeeName: "Example Association",
          paymentUrl: "https://example.com/pay",
        }],
      });
    }
    if (path === "/api/nominations/races/race-preview/documents") {
      return json({ documents: [{ id: "doc-preview", title: "Preview Cup nomination form", kind: "nomination_form" }] });
    }
    if (path === "/api/nominations/races/race-preview/kit") {
      if (route.request().method() === "POST") {
        return json({
          filledForm: { id: "filled-preview", strategy: "overlay", signedAt: "2026-12-16T00:00:00.000Z" },
          cover: {
            payableTo: "Preview Cup Sustaining",
            addressLines: ["100 Example Ave", "Cypress, CA 90630"],
            payeeVerified: true,
            deadlineLabel: "Sustaining payment",
            dueOn: "2026-12-17",
            amountCents: 25000,
            certifiedMail: true,
            email: null,
            fax: null,
          },
          pdfBase64: "aGVsbG8=",
        });
      }
      return json({
        facts: { horseName: "Preview Yearling", ownerName: "Example Owner" },
        strategy: "overlay",
        cover: {
          payableTo: "Preview Cup Sustaining",
          addressLines: ["100 Example Ave", "Cypress, CA 90630"],
          payeeVerified: true,
          deadlineLabel: "Sustaining payment",
          dueOn: "2026-12-17",
          amountCents: 25000,
          certifiedMail: true,
          email: null,
          fax: null,
        },
        blocked: ["cardNumber", "ssn", "taxId", "signature"],
        document: { id: "doc-preview", title: "Preview Cup nomination form" },
      });
    }
    if (path.includes("/payments/")) return json({ ok: true });
    return json({});
  });
  await page.goto("/nominations");
  await page.getByRole("link", { name: "Pay", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Looks right" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Which horse?" })).toHaveCount(0);
  await page.getByRole("button", { name: "Looks right" }).click();
  await expect(page.getByRole("heading", { name: "Sign" })).toBeVisible();
  const pad = page.getByLabel("Draw your signature");
  const box = await pad.boundingBox();
  if (!box) throw new Error("missing pad");
  await page.mouse.move(box.x + 20, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 80);
  await page.mouse.up();
  await page.getByRole("button", { name: "Use this signature" }).click();
  await expect(page.getByRole("heading", { name: "Get my kit" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Preview Yearling" })).toBeVisible();
  await expect(page.getByText("Send this by certified mail.")).toBeVisible();
  await expect(page.getByText("Pay digitally")).toHaveCount(0);
});

test("a real not-found stays an error instead of the example kit", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true, nominationPay: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0 });
    if (path === "/api/nominations/races/missing/documents") return json({ documents: [{ id: "doc-missing", kind: "nomination_form", title: "Form" }] });
    if (path === "/api/nominations/races/missing/kit") return json({ error: "That race was not found.", code: "not_found" }, 404);
    return json({});
  });
  await page.goto("/nominations/races/missing/pay?deadlineId=d-pay&horseId=horse-colt");
  await expect(page.getByRole("alert")).toContainText("That race was not found.");
  await expect(page.getByText("Preview Yearling")).toHaveCount(0);
});

function shell(page: import("@playwright/test").Page, extra: (path: string, method: string) => unknown | undefined) {
  return page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true, nominationPay: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0 });
    const owned = extra(path, route.request().method());
    if (owned !== undefined) return json(owned);
    return json({});
  });
}

test("grouped schedule horses and the owner's horses show as cards", async ({ page }) => {
  const names = ["Amber", "Bravo", "Cedar", "Delta", "Echo", "Foxtrot", "Gust"];
  await shell(page, (path) => {
    if (path === "/api/community/me") return { person: { id: USER, name: "Example Owner" }, settings: {} };
    if (path === `/api/community/people/${USER}/horses`) {
      return { horses: names.map((name, index) => ({ id: `h-${index}`, name })), restricted: false };
    }
    if (path === "/api/nominations/my-schedule") {
      return {
        schedule: [{
          raceId: "race-preview",
          deadlineId: DEADLINE,
          eligibleHorses: [{ id: "h-track", name: "Track Colt" }],
        }],
      };
    }
    return undefined;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/nominations/races/race-preview/pay?deadlineId=${DEADLINE}&horseId=h-track`);
  await expect(page.getByRole("heading", { name: "Which horse?" })).toHaveCount(0);
  await page.goto(`/nominations/races/race-preview/pay?deadlineId=${DEADLINE}`);
  await expect(page.getByRole("heading", { name: "Which horse?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Track Colt" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Amber" })).toBeVisible();
  await expect(page.getByLabel("Search horses")).toBeVisible();
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await page.screenshot({ path: "/opt/cursor/artifacts/pay-horse-390.png", fullPage: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: "/opt/cursor/artifacts/pay-horse-1280.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("Search horses").fill("fox");
  await expect(page.getByRole("button", { name: "Foxtrot" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Amber" })).toHaveCount(0);
  const card = page.getByRole("button", { name: "Foxtrot" });
  const box = await card.boundingBox();
  expect(box && box.height >= 44).toBeTruthy();
});

test("an account with no horses explains how to add one", async ({ page }) => {
  await shell(page, (path) => {
    if (path === "/api/community/me") return { person: { id: USER, name: "Example Owner" }, settings: {} };
    if (path === `/api/community/people/${USER}/horses`) return { horses: [], restricted: false };
    if (path === "/api/nominations/my-schedule") return { schedule: [] };
    return undefined;
  });
  await page.goto(`/nominations/races/race-preview/pay?deadlineId=${DEADLINE}`);
  await expect(page.getByRole("heading", { name: "No horses on this account" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Add a horse" })).toBeVisible();
  await expect(page.locator(".nom-horse-step").getByRole("link", { name: "My horses" })).toBeVisible();
});

test("a failed horse load offers retry", async ({ page }) => {
  let fail = true;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true, nominationPay: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0 });
    if (path === "/api/community/me" || path === "/api/nominations/my-schedule") {
      if (fail) return json({ error: "The horses couldn't load.", code: "unavailable" }, 503);
    }
    if (path === "/api/community/me") return json({ person: { id: USER, name: "Example Owner" }, settings: {} });
    if (path === `/api/community/people/${USER}/horses`) {
      return json({ horses: [{ id: "h-1", name: "Retry Colt" }, { id: "h-2", name: "Second Colt" }], restricted: false });
    }
    if (path === "/api/nominations/my-schedule") return json({ schedule: [] });
    return json({});
  });
  await page.goto(`/nominations/races/race-preview/pay?deadlineId=${DEADLINE}`);
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("button", { name: "Retry Colt" })).toBeVisible();
});

function denverPlus(days: number) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return new Date(Date.parse(`${today}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** One race: a passed deadline first, then a later one listed before the next open one. Reads only: any write is recorded. */
async function payRace(page: import("@playwright/test").Page) {
  const kitDeadlines: string[] = [];
  const writes: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (!url.pathname.startsWith("/api/nominations/")) return;
    if (request.method() !== "GET") writes.push(`${request.method()} ${url.pathname}`);
    if (url.pathname.endsWith("/kit")) kitDeadlines.push(url.searchParams.get("deadlineId") ?? "");
  });
  const deadlines = [
    { id: "d-passed", kind: "original_nomination", label: "Original nomination", dueOn: denverPlus(-20), amountCents: 10000 },
    { id: "d-later", kind: "sustaining", label: "Second sustaining", dueOn: denverPlus(45), amountCents: 30000 },
    { id: "d-next", kind: "sustaining", label: "First sustaining", dueOn: denverPlus(10), amountCents: 20000 },
  ];
  const race = {
    id: "pay-cup",
    name: "Pay Cup Futurity",
    year: Number(denverPlus(45).slice(0, 4)),
    state: "CA",
    track: { id: "la", name: "Los Alamitos", slug: "los-alamitos", state: "CA" },
    eligibility: { breed: "quarter_horse", sexes: [] },
    payable: true,
    closedLabel: "",
  };
  await shell(page, (path) => {
    if (path === "/api/community/me") return { person: { id: USER, name: "Example Owner" }, settings: {} };
    if (path === `/api/community/people/${USER}/horses`) return { horses: [{ id: "h-1", name: "Pay Colt" }], restricted: false };
    if (path === "/api/nominations/my-schedule") return { items: [] };
    if (path === "/api/nominations/races") {
      // The list's own deadlines carry no id, like the server's. Only nextDeadline does.
      const listed = deadlines.map(({ id: _id, ...item }) => item);
      return { races: [{ ...race, deadlines: listed, nextDeadline: deadlines[2] }], items: [], total: 1 };
    }
    if (path === "/api/nominations/races/pay-cup") return { race: { ...race, deadlines } };
    if (path === "/api/nominations/races/pay-cup/documents") return { documents: [{ id: "doc-cup", title: "Pay Cup form", kind: "nomination_form" }] };
    if (path === "/api/nominations/races/pay-cup/kit") {
      return {
        facts: { horseName: "Pay Colt", ownerName: "Example Owner" },
        strategy: "overlay",
        cover: { payableTo: "Pay Cup", addressLines: [], payeeVerified: true, deadlineLabel: "First sustaining", dueOn: denverPlus(10), amountCents: 20000 },
        blocked: [],
        document: { id: "doc-cup", title: "Pay Cup form" },
      };
    }
    return undefined;
  });
  return { kitDeadlines, writes };
}

for (const [from, path] of [
  ["the race page", "/nominations/races/pay-cup"],
  ["a featured shop card", "/nominations?tab=shop&breed=quarter_horse"],
  ["a track's shop card", "/nominations?tab=shop&breed=quarter_horse&track=los-alamitos"],
]) {
  test(`Nominate & pay from ${from} opens the next open deadline`, async ({ page }) => {
    const { kitDeadlines, writes } = await payRace(page);
    await page.goto(path);
    const link = page.getByRole("link", { name: "Nominate & pay" });
    await expect(link).toHaveAttribute("href", "/nominations/races/pay-cup/pay?deadlineId=d-next");
    await link.click();
    await expect(page).toHaveURL(/\/nominations\/races\/pay-cup\/pay\?deadlineId=d-next$/);
    await expect(page.getByRole("heading", { name: "Looks right" })).toBeVisible();
    await expect(page.getByText("Loading this payment…")).toHaveCount(0);
    expect(kitDeadlines.length).toBeGreaterThan(0);
    expect(new Set(kitDeadlines)).toEqual(new Set(["d-next"]));
    expect(writes).toEqual([]);
  });
}

/** Pay with these horses. The kit answers for whichever horse is asked for, or the form is missing. Nothing is submitted. */
async function payHorses(page: import("@playwright/test").Page, horses: { id: string; name: string }[], formReady = true) {
  const kitHorses: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith("/kit")) kitHorses.push(url.searchParams.get("horseId") ?? "");
  });
  await shell(page, (path) => {
    if (path === "/api/community/me") return { person: { id: USER, name: "Example Owner" }, settings: {} };
    if (path === `/api/community/people/${USER}/horses`) return { horses, restricted: false };
    if (path === "/api/nominations/my-schedule") return { items: [] };
    if (path === "/api/nominations/races/race-preview/documents") {
      return { documents: formReady ? [{ id: "doc-preview", title: "Preview form", kind: "nomination_form" }] : [] };
    }
    if (path === "/api/nominations/races/race-preview/kit") {
      return { facts: { ownerName: "Example Owner", ownerPhone: "" }, strategy: "overlay", cover: null, blocked: [], document: { id: "doc-preview", title: "Preview form" } };
    }
    return undefined;
  });
  return kitHorses;
}

test("Review names the only horse, even when the form isn't ready", async ({ page }) => {
  await payHorses(page, [{ id: "h-1", name: "Only Colt" }], false);
  await page.goto(`/nominations/races/race-preview/pay?deadlineId=${DEADLINE}`);
  await expect(page.getByRole("alert")).toContainText("That official form isn't ready yet.");
  await expect(page.getByText("Loading this payment…")).toHaveCount(0);
  await expect(page.getByText("Horse: Only Colt")).toBeVisible();
  await expect(page.getByRole("button", { name: "Change horse" })).toHaveCount(0);
});

test("Review names the horse from the link and lets the member change it", async ({ page }) => {
  const kitHorses = await payHorses(page, [{ id: "h-1", name: "First Colt" }, { id: "h-2", name: "Second Filly" }]);
  await page.goto(`/nominations/races/race-preview/pay?deadlineId=${DEADLINE}&horseId=h-1`);
  await expect(page.getByRole("heading", { name: "Looks right" })).toBeVisible();
  await expect(page.getByText("Horse: First Colt")).toBeVisible();
  await page.getByRole("button", { name: "Change horse" }).click();
  await expect(page.getByRole("heading", { name: "Which horse?" })).toBeVisible();
  await page.getByRole("button", { name: "Second Filly" }).click();
  await expect(page.getByText("Horse: Second Filly")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Looks right" })).toBeVisible();
  expect(kitHorses[kitHorses.length - 1]).toBe("h-2");
});

test("details typed on Review go with the kit, also after going back from Sign", async ({ page }) => {
  await payHorses(page, [{ id: "h-1", name: "Only Colt" }]);
  await page.goto(`/nominations/races/race-preview/pay?deadlineId=${DEADLINE}`);
  await page.getByLabel("Phone").fill("555-0142");
  await page.getByRole("button", { name: "Looks right" }).click();
  await page.getByRole("button", { name: "Back to Review" }).click();
  await expect(page.getByLabel("Phone")).toHaveValue("555-0142");
  await page.getByRole("button", { name: "Looks right" }).click();
  const box = await page.getByLabel("Draw your signature").boundingBox();
  if (!box) throw new Error("missing pad");
  await page.mouse.move(box.x + 20, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 80);
  await page.mouse.up();
  const sent = page.waitForRequest((request) => request.method() === "POST" && request.url().endsWith("/race-preview/kit"));
  await page.getByRole("button", { name: "Use this signature" }).click();
  expect((await sent).postDataJSON()).toMatchObject({ horseId: "h-1", deadlineId: DEADLINE, facts: { ownerName: "Example Owner", ownerPhone: "555-0142" } });
});
