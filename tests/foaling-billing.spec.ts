import { expect, test, type Page } from "@playwright/test";
import { mockWorkspace, stableId } from "./workspace-fixture";

function denverToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(new Date());
}

function addDays(day: string, days: number) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return day;
  return new Date(Date.UTC(+match[1], +match[2] - 1, +match[3] + days)).toISOString().slice(0, 10);
}

function inclusiveDays(start: string, end: string) {
  if (end < start) return 0;
  return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1;
}

function endOfLastMonth(today: string) {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(today);
  if (!match) return today;
  return new Date(Date.UTC(+match[1], +match[2] - 1, 0)).toISOString().slice(0, 10);
}

function money(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

function shortDay(day: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return day;
  return new Date(Date.UTC(+match[1], +match[2] - 1, +match[3], 12)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };
const horseId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const stayId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const clientId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const mareId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const mare = {
  id: mareId,
  memberHorseId: horseId,
  horseName: "Silver Mare",
  ownership: "client",
  clientName: "Riley Client",
  billingClientId: clientId,
  ownerHorseId: null,
  role: "broodmare",
  reproductiveStatus: "in_foal",
  recipStatus: null,
  recipSyncDate: null,
  recipNotes: "",
  notes: "",
  createdAt: "2026-12-01T12:00:00.000Z",
  updatedAt: "2026-12-20T12:00:00.000Z",
};

const stay = {
  id: stayId,
  stableId,
  memberHorseId: horseId,
  reproMareId: mareId,
  locationName: "Wyoming Ranch",
  billingClientId: clientId,
  arrivedOn: "2026-12-20",
  departedOn: null,
  dayRateCents: 3500,
  billedThrough: null,
  notes: "",
  active: true,
  unbilledDays: 7,
  unbilledBoardCents: 24500,
  unbilledFrom: "2026-12-20",
  unbilledThrough: "2026-12-26",
  horseName: "Silver Mare",
  collarNumber: "12",
  photoUrl: null,
  clientName: "Riley Client",
};

const presets = [
  { id: "foaling_fee", label: "Foaling Fee", category: "breeding", unitCents: 50000, description: "Foaling Fee", custom: false },
  { id: "vet_check", label: "Vet Check / Ultrasound", category: "vet", unitCents: 7500, description: "Vet Check / Ultrasound", custom: false },
  { id: "custom_service", label: "Custom Service", category: "other", unitCents: null, description: "", custom: true },
];

const recipStayId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const recipHorseId = "99999999-9999-4999-8999-999999999999";
const donorHorseId = "88888888-8888-4888-8888-888888888888";

const recipStay = {
  ...stay,
  id: recipStayId,
  memberHorseId: recipHorseId,
  reproMareId: null,
  horseName: "Recip Star",
  collarNumber: "573",
  clientName: "Riley Client",
  isRecip: true,
  carryingLabel: "Carrying: Dash Ta Fame x Typed Donor",
  carrying: {
    pregnancyId: "preg-recip",
    sireName: "Dash Ta Fame",
    stallionId: null,
    donorMareName: "Typed Donor",
    donorHorseId: null,
    conceptionDate: "2026-03-03",
    transferDate: null,
    expectedFoalingDate: "2027-02-06",
  },
};

async function mockFoaling(page: Page, role = "owner", startEmpty = false, options: {
  canSettle?: boolean;
  canCheckInRecip?: boolean;
  stay?: typeof stay & { settleFloor?: string | null };
  extraStays?: Array<Record<string, unknown>>;
  conflictSettle?: boolean;
  recipConflict?: { status: number; code: string; error: string };
} = {}) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockWorkspace(page, role);
  const posted: { path: string; body: Record<string, unknown> }[] = [];
  const boardStay = options.stay ?? stay;
  let stays = startEmpty ? [] as Array<Record<string, unknown>> : [boardStay as Record<string, unknown>, ...(options.extraStays ?? [])];
  let charges = [{
    id: "chg-board",
    horseId,
    horseName: "Silver Mare",
    clientId,
    category: "board",
    description: "Foaling board Dec 20–26",
    quantity: 7,
    unitCents: 3500,
    amountCents: 24500,
    serviceOn: "2026-12-26",
    status: "unbilled",
    boardingStayId: stayId,
    createdAt: "2026-12-26T12:00:00.000Z",
  }];

  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ reproduction: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Test stable", role }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/inventory") {
      return json({
        items: [{
          id: horseId,
          horseName: "Silver Mare",
          sex: "Mare",
          breed: "Quarter Horse",
          status: "Breeding",
          ownership: "client",
          clientName: "Riley Client",
          billingClientId: clientId,
          saddlecloth: 12,
        }, {
          id: donorHorseId,
          horseName: "Barn Donor",
          sex: "Mare",
          breed: "Quarter Horse",
          status: "Breeding",
          ownership: "stable",
        }],
      });
    }
    if (path === "/api/workspace/reproduction/overview") {
      return json({
        activeMares: 1,
        maresDueForCheckToday: 0,
        openSyncedRecips: 0,
        activeEmbryoTransfers: 0,
        inFoalCount: 1,
        foalWatchCount: 0,
        frozenEmbryosInStorage: 0,
        upcomingReminders: [],
      });
    }
    if (path === "/api/workspace/reproduction/mares") return json({ mares: [mare] });
    if (path === "/api/workspace/reproduction/recips") return json({ recips: [] });
    if (path === "/api/workspace/reproduction/embryo-transfers") return json({ embryoTransfers: [] });
    if (path === "/api/workspace/reproduction/reminders") return json({ reminders: [] });
    if (path === "/api/workspace/reproduction/pregnancies") return json({ pregnancies: [] });
    if (path === "/api/workspace/reproduction/cycles") return json({ cycles: [] });
    if (path === "/api/workspace/reproduction/checks") return json({ checks: [] });
    if (path === "/api/workspace/reproduction/shares") return json({ shares: [] });
    if (path === "/api/workspace/reproduction/icsi-sessions") return json({ sessions: [] });
    if (path === "/api/workspace/reproduction/frozen-embryos") return json({ items: [] });
    if (path === "/api/workspace/billing/clients") return json({ clients: [{ id: clientId, name: "Riley Client" }] });
    if (path === "/api/workspace/reproduction/billing/clients") return json({ clients: [{ id: clientId, name: "Riley Client" }] });
    if (path === "/api/workspace/reproduction/foaling-billing/overview") {
      return json({
        stays,
        charges,
        presets,
        ...(options.canSettle ? { canSettle: true } : {}),
        ...(options.canCheckInRecip ? { canCheckInRecip: true } : {}),
      });
    }
    if (path === "/api/workspace/reproduction/foaling-billing/charges") {
      const horse = url.searchParams.get("memberHorseId");
      return json({ charges: horse ? charges.filter((charge) => charge.horseId === horse) : charges });
    }
    if (path === "/api/workspace/reproduction/foaling-billing/stays" && method === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      posted.push({ path: "stays", body });
      stays = [];
      const settledThrough = typeof body.settledThrough === "string" ? body.settledThrough : null;
      return json({
        stay: {
          ...boardStay,
          ...body,
          billedThrough: settledThrough,
          unbilledDays: settledThrough ? 0 : 1,
          unbilledBoardCents: settledThrough ? 0 : Number(body.dayRateCents ?? 3500),
        },
      }, 201);
    }
    if (path === `/api/workspace/reproduction/foaling-billing/stays/${stayId}/bill-through` && method === "POST") {
      posted.push({ path: "bill-through", body: (route.request().postDataJSON() as Record<string, unknown>) ?? {} });
      const throughDate = String((route.request().postDataJSON() as Record<string, unknown>)?.throughDate ?? boardStay.unbilledThrough ?? "2026-12-26");
      stays = [{ ...boardStay, unbilledDays: 0, unbilledBoardCents: 0, billedThrough: throughDate }];
      return json({
        billed: true,
        days: 7,
        stay: stays[0],
        charge: {
          id: "chg-board",
          horseId,
          horseName: "Silver Mare",
          clientId,
          category: "board",
          description: "Foaling board Dec 20–26",
          quantity: 7,
          unitCents: 3500,
          amountCents: 24500,
          serviceOn: "2026-12-26",
          status: "unbilled",
          boardingStayId: stayId,
          createdAt: "2026-12-26T12:00:00.000Z",
        },
      });
    }
    if (path === `/api/workspace/reproduction/foaling-billing/stays/${stayId}/depart` && method === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      posted.push({ path: "depart", body });
      stays = [{ ...boardStay, active: false, departedOn: String(body.departedOn ?? "2026-12-26"), unbilledDays: 0, unbilledBoardCents: 0 }];
      return json({
        billed: body.billRemaining !== false,
        days: 7,
        stay: stays[0],
        charge: {
          id: "chg-board",
          horseId,
          horseName: "Silver Mare",
          clientId,
          category: "board",
          description: "Foaling board Dec 20–26",
          quantity: 7,
          unitCents: 3500,
          amountCents: 24500,
          serviceOn: "2026-12-26",
          status: "unbilled",
          boardingStayId: stayId,
          createdAt: "2026-12-26T12:00:00.000Z",
        },
      });
    }
    if (path === `/api/workspace/reproduction/foaling-billing/stays/${stayId}/settle` && method === "POST") {
      const body = (route.request().postDataJSON() as Record<string, unknown>) ?? {};
      posted.push({ path: "settle", body });
      if (options.conflictSettle) {
        return json({ error: "This stay changed while you were working.", code: "stay_changed" }, 409);
      }
      const throughDate = body.throughDate == null ? null : String(body.throughDate);
      const today = denverToday();
      const leftoverStart = throughDate ? addDays(throughDate, 1) : boardStay.arrivedOn;
      const leftoverDays = inclusiveDays(leftoverStart, today);
      stays = [{
        ...boardStay,
        billedThrough: throughDate,
        unbilledDays: leftoverDays,
        unbilledBoardCents: leftoverDays * boardStay.dayRateCents,
        unbilledFrom: leftoverDays ? leftoverStart : null,
        unbilledThrough: leftoverDays ? today : null,
      }];
      return json({ stay: stays[0], days: throughDate ? boardStay.unbilledDays : 0 });
    }
    if (path === "/api/workspace/reproduction/foaling-billing/recips" && method === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      posted.push({ path: "recips", body });
      if (options.recipConflict && body.reuseHorse !== true) {
        return json({ error: options.recipConflict.error, code: options.recipConflict.code }, options.recipConflict.status);
      }
      const nextStay = {
        ...recipStay,
        horseName: String(body.horseName ?? body.tagNumber ?? recipStay.horseName),
        arrivedOn: String(body.arrivedOn ?? recipStay.arrivedOn),
        dayRateCents: Number(body.dayRateCents ?? recipStay.dayRateCents),
        billedThrough: typeof body.settledThrough === "string" ? body.settledThrough : null,
        carryingLabel: `Carrying: ${String(body.sireName ?? "")} x ${String(body.donorMareName ?? "")}`,
        carrying: {
          ...recipStay.carrying,
          sireName: String(body.sireName ?? ""),
          donorMareName: String(body.donorMareName ?? ""),
          donorHorseId: typeof body.donorHorseId === "string" ? body.donorHorseId : null,
          expectedFoalingDate: typeof body.expectedFoalingDate === "string" ? body.expectedFoalingDate : recipStay.carrying.expectedFoalingDate,
          conceptionDate: typeof body.conceptionDate === "string" ? body.conceptionDate : recipStay.carrying.conceptionDate,
          transferDate: typeof body.transferDate === "string" ? body.transferDate : null,
        },
      };
      stays = [nextStay as typeof boardStay, ...stays.filter((item) => item.id !== nextStay.id)];
      return json({ stay: nextStay, createdStay: true }, 201);
    }
    if (path === `/api/workspace/reproduction/foaling-billing/stays/${recipStayId}/recip` && method === "PATCH") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      posted.push({ path: "recip-patch", body });
      stays = stays.map((item) => item.id === recipStayId ? {
        ...item,
        carryingLabel: `Carrying: ${String(body.sireName ?? "")} x ${String(body.donorMareName ?? "")}`,
        carrying: {
          ...recipStay.carrying,
          ...(item as typeof recipStay).carrying,
          sireName: String(body.sireName ?? recipStay.carrying.sireName),
          donorMareName: String(body.donorMareName ?? recipStay.carrying.donorMareName),
          expectedFoalingDate: typeof body.expectedFoalingDate === "string" ? body.expectedFoalingDate : recipStay.carrying.expectedFoalingDate,
        },
      } : item);
      return json({ stay: stays.find((item) => item.id === recipStayId) });
    }
    if (path === `/api/workspace/reproduction/foaling-billing/stays/${recipStayId}/recip` && method === "DELETE") {
      posted.push({ path: "recip-undo", body: {} });
      stays = stays.map((item) => item.id === recipStayId ? { ...item, isRecip: false, carryingLabel: null, carrying: null } : item);
      return json({ stay: stays.find((item) => item.id === recipStayId) });
    }
    if (path === "/api/workspace/reproduction/foaling-billing/services" && method === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      posted.push({ path: "services", body });
      charges = [{
        id: "chg-service",
        horseId,
        horseName: "Silver Mare",
        clientId,
        category: "breeding",
        description: String(body.label ?? "Foaling Fee"),
        quantity: 1,
        unitCents: Number(body.amountCents ?? 50000),
        amountCents: Number(body.amountCents ?? 50000),
        serviceOn: String(body.serviceOn ?? "2026-12-26"),
        status: "unbilled",
        boardingStayId: stayId,
        createdAt: "2026-12-26T13:00:00.000Z",
      }, ...charges];
      return json({ charge: charges[0] }, 201);
    }
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    return json({});
  });

  return posted;
}

test("foaling billing tab shows boarders, unbilled total, and recent charges", async ({ page }) => {
  await mockFoaling(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await expect(page.getByRole("heading", { name: "Mares on foaling board" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Active foaling boarders")).toBeVisible();
  await expect(page.getByText("$245").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Silver Mare" })).toBeVisible();
  await expect(page.getByText("Collar #12")).toBeVisible();
  await expect(page.getByText("Riley Client").first()).toBeVisible();
  await expect(page.getByText("Wyoming Ranch")).toBeVisible();
  await expect(page.getByText("$35/day")).toBeVisible();
  await expect(page.getByText("7 unbilled days ($245)")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Barn Office Invoices →" })).toHaveAttribute("href", "/workspace/billing");
  await expect(page.getByText("Foaling board Dec 20–26")).toBeVisible();
  await expect(page.getByText("Unbilled").first()).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("barn staff can check in a client mare in three guided steps", async ({ page }) => {
  const posted = await mockFoaling(page, "owner", true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await page.getByRole("button", { name: "+ Check In Client Mare" }).click();
  const sheet = page.getByRole("dialog", { name: "Check In Client Mare" });
  await expect(sheet.getByText("Step 1 of 3")).toBeVisible();
  await sheet.getByRole("button", { name: /Silver Mare/ }).click();
  await expect(sheet.getByText("Step 2 of 3")).toBeVisible();
  await expect(sheet.getByLabel("Where is she?")).toHaveValue("Wyoming Ranch");
  await sheet.getByRole("button", { name: "Next: set the daily rate" }).click();
  await expect(sheet.getByText("Step 3 of 3")).toBeVisible();
  await sheet.getByRole("button", { name: "$35/day" }).click();
  await sheet.getByRole("button", { name: "Start Foaling Board" }).click();
  await expect.poll(() => posted.find((call) => call.path === "stays")?.body).toMatchObject({
    memberHorseId: horseId,
    dayRateCents: 3500,
    billingClientId: clientId,
    locationName: "Wyoming Ranch",
    reproMareId: mareId,
  });
});

test("log service, bill days, and check out stay obvious on a phone", async ({ page }) => {
  const posted = await mockFoaling(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await expect(page.getByRole("button", { name: "+ Log Service" })).toBeVisible({ timeout: 20_000 });

  await page.getByRole("button", { name: "+ Log Service" }).click();
  const service = page.getByRole("dialog", { name: "Log a service for Silver Mare" });
  await service.getByRole("button", { name: /Foaling Fee/ }).click();
  await service.getByRole("button", { name: "Save Charge" }).click();
  await expect.poll(() => posted.find((call) => call.path === "services")?.body).toMatchObject({
    memberHorseId: horseId,
    presetId: "foaling_fee",
    amountCents: 50000,
    boardingStayId: stayId,
    billingClientId: clientId,
  });
  await expect(page.getByText("Saved Foaling Fee for Silver Mare.")).toBeVisible();

  await page.getByRole("button", { name: "Bill Days" }).click();
  const bill = page.getByRole("dialog", { name: "Bill days for Silver Mare" });
  const today = denverToday();
  const billDays = inclusiveDays("2026-12-20", today);
  await expect(bill.getByText(billDays === 1 ? "1 day" : `${billDays} days`)).toBeVisible();
  await expect(bill.getByText(money(billDays * 3500))).toBeVisible();
  await bill.getByRole("button", { name: "Yes, bill these days" }).click();
  await expect.poll(() => posted.find((call) => call.path === "bill-through")?.body).toMatchObject({ throughDate: today });
  await expect(page.getByText("Added 7 days ($245) to Barn Office billing")).toBeVisible();

  await page.getByRole("button", { name: "Check Out Mare" }).click();
  const depart = page.getByRole("dialog", { name: "Check Out Silver Mare" });
  await expect(depart.getByLabel("Bill remaining days automatically")).toBeChecked();
  await depart.getByRole("button", { name: "Check Out Mare" }).click();
  await expect.poll(() => posted.find((call) => call.path === "depart")?.body).toMatchObject({ billRemaining: true });
});

test("foaling billing schema_pending asks staff to apply the reproduction migration", async ({ page }) => {
  await mockFoaling(page);
  await page.route("**/api/workspace/reproduction/foaling-billing/**", (route) =>
    route.fulfill({ status: 503, json: { error: "Foaling boarding stays are not on this database yet.", code: "schema_pending", migrationPending: true } }),
  );
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await expect(page.getByRole("heading", { name: "Reproduction records are not ready yet" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/Apply reproduction migration/)).toBeVisible();
  await expect(page.getByText(/Foaling board stays are not on this database yet/)).toBeVisible();
});

test("members cannot log foaling board charges", async ({ page }) => {
  await mockFoaling(page, "member");
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await expect(page.getByRole("heading", { name: "Foaling Billing" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/owner and managers/)).toBeVisible();
  await expect(page.getByRole("button", { name: "+ Check In Client Mare" })).toHaveCount(0);
});

const longStay = {
  ...stay,
  arrivedOn: "2026-08-15",
  dayRateCents: 1500,
  billedThrough: null as string | null,
  settleFloor: null as string | null,
  unbilledDays: 137,
  unbilledBoardCents: 205500,
  unbilledFrom: "2026-08-15",
  unbilledThrough: "2026-12-29",
  horseName: "Grant Me a Wish",
  collarNumber: "1",
  clientName: "Colton Vantassel",
};

test("older backends hide already-paid controls", async ({ page }) => {
  await mockFoaling(page, "owner", false, { stay: { ...longStay, billedThrough: "2026-11-30" } });
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await expect(page.getByRole("heading", { name: "Grant Me a Wish" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Already paid through…" })).toHaveCount(0);
  await expect(page.getByText("Billed through", { exact: true })).toBeVisible();
  await expect(page.getByText("Paid through", { exact: true })).toHaveCount(0);
});

test("a stay billed in Stayblz says billed through, not paid through", async ({ page }) => {
  await mockFoaling(page, "owner", false, {
    canSettle: true,
    stay: { ...longStay, billedThrough: "2026-11-30", settleFloor: "2026-11-30", unbilledDays: 29, unbilledBoardCents: 43500 },
  });
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await expect(page.getByRole("heading", { name: "Grant Me a Wish" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Billed through", { exact: true })).toBeVisible();
  await expect(page.getByText("Paid through", { exact: true })).toHaveCount(0);
});

test("staff can mark outside payments as already paid through a date", async ({ page }) => {
  const posted = await mockFoaling(page, "owner", false, { canSettle: true, stay: longStay });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await expect(page.getByRole("heading", { name: "Grant Me a Wish" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Already paid through…" }).click();
  const sheet = page.getByRole("dialog", { name: "Already paid through for Grant Me a Wish" });
  const today = denverToday();
  const lastMonth = endOfLastMonth(today);
  await sheet.getByRole("button", { name: "End of last month" }).click();
  const leftoverDays = inclusiveDays(addDays(lastMonth, 1), today);
  await expect(sheet.getByText(`${shortDay("2026-08-15")} – ${shortDay(lastMonth)} marked paid.`)).toBeVisible();
  await expect(sheet.getByText(`${leftoverDays} days (${money(leftoverDays * 1500)}) left to bill. No charge is created.`)).toBeVisible();
  await sheet.getByRole("button", { name: "Save paid-through date" }).click();
  await expect.poll(() => posted.find((call) => call.path === "settle")?.body).toMatchObject({
    throughDate: lastMonth,
    expectedBilledThrough: null,
  });
  await expect(page.getByText(/Marked paid through/)).toBeVisible();
  await expect(page.getByText("Paid through", { exact: true })).toBeVisible();
});

test("bill sheet hides the already-paid prompt for a normal monthly balance", async ({ page }) => {
  await mockFoaling(page, "owner", false, {
    canSettle: true,
    stay: { ...longStay, unbilledDays: 30, unbilledBoardCents: 45000 },
  });
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await expect(page.getByRole("button", { name: "Bill Days" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Bill Days" }).click();
  const bill = page.getByRole("dialog", { name: "Bill days for Grant Me a Wish" });
  await expect(bill.getByRole("button", { name: "Already paid through…" })).toHaveCount(0);
});

test("bill sheet offers already paid when many days are unbilled, and can bill through last month", async ({ page }) => {
  const posted = await mockFoaling(page, "owner", false, { canSettle: true, stay: longStay });
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await expect(page.getByRole("button", { name: "Bill Days" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Bill Days" }).click();
  const bill = page.getByRole("dialog", { name: "Bill days for Grant Me a Wish" });
  await expect(bill.getByText(/137 unbilled days/)).toBeVisible();
  await expect(bill.getByRole("button", { name: "Already paid through…" })).toBeVisible();
  const today = denverToday();
  const lastMonth = endOfLastMonth(today);
  await bill.getByRole("button", { name: "End of last month" }).click();
  const days = inclusiveDays("2026-08-15", lastMonth);
  await expect(bill.getByText(days === 1 ? "1 day" : `${days} days`)).toBeVisible();
  await expect(bill.getByText(money(days * 1500))).toBeVisible();
  await bill.getByRole("button", { name: "Yes, bill these days" }).click();
  await expect.poll(() => posted.find((call) => call.path === "bill-through")?.body).toMatchObject({ throughDate: lastMonth });
});

test("check-in asks about past payments when arrival is in the past", async ({ page }) => {
  const posted = await mockFoaling(page, "owner", true, { canSettle: true });
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await page.getByRole("button", { name: "+ Check In Client Mare" }).click();
  const sheet = page.getByRole("dialog", { name: "Check In Client Mare" });
  await sheet.getByRole("button", { name: /Silver Mare/ }).click();
  await sheet.getByLabel("Arrival date").fill("2026-08-15");
  await sheet.getByRole("button", { name: "Next: set the daily rate" }).click();
  await expect(sheet.getByText("Step 3 of 4")).toBeVisible();
  await sheet.getByRole("button", { name: "Next: already paid?" }).click();
  await expect(sheet.getByText("Step 4 of 4")).toBeVisible();
  await sheet.getByRole("button", { name: "Yes, already paid through…" }).click();
  const lastMonth = endOfLastMonth(denverToday());
  await sheet.getByRole("button", { name: "End of last month" }).click();
  await sheet.getByRole("button", { name: "Start Foaling Board" }).click();
  await expect.poll(() => posted.find((call) => call.path === "stays")?.body).toMatchObject({
    arrivedOn: "2026-08-15",
    settledThrough: lastMonth,
  });
});

test("a settle conflict reloads the board", async ({ page }) => {
  await mockFoaling(page, "owner", false, { canSettle: true, stay: longStay, conflictSettle: true });
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await page.getByRole("button", { name: "Already paid through…" }).click();
  const sheet = page.getByRole("dialog", { name: "Already paid through for Grant Me a Wish" });
  await sheet.getByRole("button", { name: "Save paid-through date" }).click();
  await expect(page.getByText("This stay changed somewhere else. The board was reloaded.")).toBeVisible();
});

test("older backends hide recip mare check-in", async ({ page }) => {
  await mockFoaling(page);
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await page.getByRole("button", { name: "+ Check In Client Mare" }).click();
  const sheet = page.getByRole("dialog", { name: "Check In Client Mare" });
  await expect(sheet.getByRole("button", { name: "Add a recip mare" })).toHaveCount(0);
  await expect(page.getByText("Recip", { exact: true })).toHaveCount(0);
});

test("staff can add a recip mare and see the foal she is carrying", async ({ page }) => {
  const posted = await mockFoaling(page, "owner", true, { canCheckInRecip: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await page.getByRole("button", { name: "+ Check In Client Mare" }).click();
  await page.getByRole("dialog", { name: "Check In Client Mare" }).getByRole("button", { name: "Add a recip mare" }).click();
  const sheet = page.getByRole("dialog", { name: "Add a recip mare" });
  await sheet.getByLabel("Recip mare name or tag").fill("Recip Star");
  await sheet.getByRole("button", { name: "Next: who owns the foal" }).click();
  await sheet.getByLabel("Barn Office client").selectOption(clientId);
  await sheet.getByRole("button", { name: "Next: set the daily rate" }).click();
  await sheet.getByRole("button", { name: "Next: the foal she is carrying" }).click();
  await sheet.getByLabel("Sire").fill("Dash Ta Fame");
  await sheet.getByLabel("Donor mare").fill("Typed Donor");
  await sheet.getByRole("button", { name: "Due", exact: true }).click();
  await sheet.getByLabel("Due date").fill("2027-02-06");
  await sheet.getByRole("button", { name: "Check in recip mare" }).click();
  await expect.poll(() => posted.find((call) => call.path === "recips")?.body).toMatchObject({
    horseName: "Recip Star",
    billingClientId: clientId,
    sireName: "Dash Ta Fame",
    donorMareName: "Typed Donor",
    donorHorseId: null,
    expectedFoalingDate: "2027-02-06",
  });
  const body = posted.find((call) => call.path === "recips")?.body ?? {};
  expect(typeof body.idempotencyKey).toBe("string");
  expect(String(body.idempotencyKey).length).toBeGreaterThan(8);
  await expect(page.getByRole("heading", { name: "Recip Star" })).toBeVisible();
  await expect(page.getByText("Recip", { exact: true })).toBeVisible();
  await expect(page.getByText("Dash Ta Fame x Typed Donor")).toBeVisible();
  await expect(page.getByText("Due Feb 6, 2027")).toBeVisible();
});

test("picking an existing mare can mark her as a recip", async ({ page }) => {
  await mockFoaling(page, "owner", true, { canCheckInRecip: true });
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await page.getByRole("button", { name: "+ Check In Client Mare" }).click();
  const sheet = page.getByRole("dialog", { name: "Check In Client Mare" });
  await sheet.getByRole("button", { name: /Silver Mare/ }).click();
  await expect(sheet.getByText("Step 2 of 3")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "She’s a recip mare" })).toBeVisible();
  await sheet.getByRole("button", { name: "She’s a recip mare" }).click();
  await expect(page.getByRole("dialog", { name: "Check in Silver Mare as a recip" })).toBeVisible();
});

test("a recip card can edit the cross and undo with confirmation", async ({ page }) => {
  const posted = await mockFoaling(page, "owner", false, { canCheckInRecip: true, extraStays: [recipStay] });
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await expect(page.getByRole("heading", { name: "Recip Star" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Dash Ta Fame x Typed Donor")).toBeVisible();
  await page.getByRole("button", { name: "Edit foal details" }).click();
  const edit = page.getByRole("dialog", { name: "Edit foal details for Recip Star" });
  await expect(edit.getByLabel("ET clinic (optional)")).toHaveCount(0);
  await edit.getByLabel("Sire").fill("New Sire");
  await edit.getByRole("button", { name: "Save foal details" }).click();
  await expect.poll(() => posted.find((call) => call.path === "recip-patch")?.body).toMatchObject({
    sireName: "New Sire",
    donorMareName: "Typed Donor",
  });
  const patch = posted.find((call) => call.path === "recip-patch")?.body ?? {};
  expect(patch.expectedFoalingDate).toBeUndefined();
  expect(patch.conceptionDate).toBeUndefined();
  expect(patch.transferDate).toBeUndefined();
  await page.getByRole("button", { name: "Edit foal details" }).click();
  await page.getByRole("dialog", { name: "Edit foal details for Recip Star" }).getByRole("button", { name: "Not a recip" }).click();
  await expect(page.getByRole("alertdialog").getByText(/clear the donor and transfer details and keep the pregnancy as her own/)).toBeVisible();
  await page.getByRole("alertdialog").getByRole("button", { name: "Not a recip" }).click();
  await expect.poll(() => posted.some((call) => call.path === "recip-undo")).toBe(true);
  await expect(page.getByText("Recip Star is no longer listed as a recip. The pregnancy stays as her own.")).toBeVisible();
});

test("recip reuse can happen in place without losing the typed cross", async ({ page }) => {
  const posted = await mockFoaling(page, "owner", true, {
    canCheckInRecip: true,
    recipConflict: {
      status: 409,
      code: "recip_reuse_required",
      error: "That recip was checked out earlier. Choose her from the barn list to use her again.",
    },
  });
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await page.getByRole("button", { name: "+ Check In Client Mare" }).click();
  await page.getByRole("dialog", { name: "Check In Client Mare" }).getByRole("button", { name: "Add a recip mare" }).click();
  const sheet = page.getByRole("dialog", { name: "Add a recip mare" });
  await sheet.getByLabel("Recip mare name or tag").fill("Recip Star");
  await sheet.getByRole("button", { name: "Next: who owns the foal" }).click();
  await sheet.getByLabel("Barn Office client").selectOption(clientId);
  await sheet.getByRole("button", { name: "Next: set the daily rate" }).click();
  await sheet.getByRole("button", { name: "Next: the foal she is carrying" }).click();
  await sheet.getByLabel("Sire").fill("Dash Ta Fame");
  await sheet.getByLabel("Donor mare").fill("Typed Donor");
  await sheet.getByLabel("Due date").fill("2027-02-06");
  await sheet.getByRole("button", { name: "Check in recip mare" }).click();
  await expect(sheet.getByRole("alert")).toHaveText(/checked out earlier/);
  await expect(sheet.getByLabel("Sire")).toHaveValue("Dash Ta Fame");
  await expect(sheet.getByLabel("Donor mare")).toHaveValue("Typed Donor");
  await sheet.getByRole("button", { name: "Use her again" }).click();
  await expect.poll(() => posted.filter((call) => call.path === "recips").at(-1)?.body).toMatchObject({
    horseName: "Recip Star",
    sireName: "Dash Ta Fame",
    donorMareName: "Typed Donor",
    reuseHorse: true,
  });
});

test("a recip with no active pregnancy shows only the Recip tag", async ({ page }) => {
  await mockFoaling(page, "owner", false, {
    canCheckInRecip: true,
    extraStays: [{ ...recipStay, carrying: null, carryingLabel: null }],
  });
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await expect(page.getByRole("heading", { name: "Recip Star" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Recip", { exact: true })).toBeVisible();
  await expect(page.getByText(/Carrying/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit foal details" })).toHaveCount(0);
});
