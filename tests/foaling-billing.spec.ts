import { expect, test, type Page } from "@playwright/test";
import { mockWorkspace, stableId } from "./workspace-fixture";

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

async function mockFoaling(page: Page, role = "owner", startEmpty = false) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockWorkspace(page, role);
  const posted: { path: string; body: Record<string, unknown> }[] = [];
  let stays = startEmpty ? [] as typeof stay[] : [stay];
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
      return json({ stays, charges, presets });
    }
    if (path === "/api/workspace/reproduction/foaling-billing/charges") {
      const horse = url.searchParams.get("memberHorseId");
      return json({ charges: horse ? charges.filter((charge) => charge.horseId === horse) : charges });
    }
    if (path === "/api/workspace/reproduction/foaling-billing/stays" && method === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      posted.push({ path: "stays", body });
      stays = [];
      return json({ stay: { ...stay, ...body, unbilledDays: 1, unbilledBoardCents: Number(body.dayRateCents ?? 3500) } }, 201);
    }
    if (path === `/api/workspace/reproduction/foaling-billing/stays/${stayId}/bill-through` && method === "POST") {
      posted.push({ path: "bill-through", body: (route.request().postDataJSON() as Record<string, unknown>) ?? {} });
      stays = [{ ...stay, unbilledDays: 0, unbilledBoardCents: 0, billedThrough: "2026-12-26" }];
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
      stays = [{ ...stay, active: false, departedOn: String(body.departedOn ?? "2026-12-26"), unbilledDays: 0, unbilledBoardCents: 0 }];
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

  await page.getByRole("button", { name: "Bill Days to Today" }).click();
  const bill = page.getByRole("dialog", { name: "Bill Days to Today" });
  await expect(bill.getByText("7 days")).toBeVisible();
  await expect(bill.getByText("$245")).toBeVisible();
  await bill.getByRole("button", { name: "Yes, bill these days" }).click();
  await expect.poll(() => posted.some((call) => call.path === "bill-through")).toBe(true);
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

test("check-in can add a client mare and continue to the client step", async ({ page }) => {
  await mockFoaling(page, "owner", true);
  const newId = "cdcdcdcd-cdcd-4cdc-8cdc-cdcdcdcdcdcd";
  const inventoryPosts: Record<string, unknown>[] = [];
  const enrollPosts: Record<string, unknown>[] = [];
  let inventory = [{
    id: horseId,
    horseName: "Silver Mare",
    sex: "Mare",
    breed: "Quarter Horse",
    status: "Breeding",
    ownership: "client",
    clientName: "Riley Client",
    billingClientId: clientId,
    saddlecloth: 12,
  }];
  let maresNow = [mare];
  await page.route("**/api/inventory", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      inventoryPosts.push(body);
      inventory = [...inventory, {
        id: newId,
        horseName: String(body.horseName),
        sex: "Mare",
        breed: "Thoroughbred",
        status: "Breeding",
        ownership: "client",
        clientName: String(body.clientName ?? ""),
        billingClientId: String(body.billingClientId ?? ""),
        saddlecloth: 0,
      }];
      return route.fulfill({ status: 201, json: { item: { id: newId, ...body } } });
    }
    return route.fulfill({ json: { items: inventory } });
  });
  await page.route("**/api/workspace/reproduction/mares", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      enrollPosts.push(body);
      maresNow = [...maresNow, { ...mare, id: "mare-new", memberHorseId: newId, horseName: "Molly", clientName: "Riley Client", billingClientId: clientId }];
      return route.fulfill({ status: 201, json: { mare: maresNow.at(-1) } });
    }
    return route.fulfill({ json: { mares: maresNow } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await page.getByRole("button", { name: "+ Check In Client Mare" }).click();
  const sheet = page.getByRole("dialog", { name: "Check In Client Mare" });
  await expect(sheet.getByRole("button", { name: "Add a client mare" })).toBeVisible();
  await sheet.getByLabel("Find a mare").fill("Molly");
  await expect(sheet.getByRole("button", { name: "Add Molly as a client mare" })).toBeVisible();
  await sheet.getByRole("button", { name: "Add Molly as a client mare" }).click();
  await expect(sheet.getByLabel("Mare name")).toHaveValue("Molly");
  await expect(sheet.getByLabel("Or type a client name")).toHaveCount(0);
  await sheet.getByLabel("Barn Office client").selectOption(clientId);
  await sheet.getByRole("button", { name: "Save client mare" }).click();
  await expect(sheet.getByText("Step 2 of 3")).toBeVisible();
  await expect(sheet.getByText("Who is the client, and where is Molly staying?")).toBeVisible();
  await expect(sheet.getByLabel("Barn Office client")).toHaveValue(clientId);
  expect(inventoryPosts).toHaveLength(1);
  expect(inventoryPosts[0]).toMatchObject({ horseName: "Molly", ownership: "client", billingClientId: clientId, age: 0, saddlecloth: 0 });
  expect(enrollPosts[0]).toMatchObject({ memberHorseId: newId, ownership: "client", billingClientId: clientId });
  await sheet.getByRole("button", { name: "Back" }).click();
  await expect(sheet.getByRole("button", { name: /Molly/ })).toBeVisible();
});

test("closing check-in after a mare is created does not create a second horse", async ({ page }) => {
  await mockFoaling(page, "owner", true);
  const newId = "efefefef-efef-4efe-8efe-efefefefefef";
  let inventoryPosts = 0;
  let enrollAttempts = 0;
  await page.route("**/api/inventory", async (route) => {
    if (route.request().method() === "POST") {
      inventoryPosts += 1;
      const body = route.request().postDataJSON() as Record<string, unknown>;
      return route.fulfill({ status: 201, json: { item: { id: newId, ...body } } });
    }
    return route.fulfill({
      json: {
        items: [{
          id: horseId,
          horseName: "Silver Mare",
          sex: "Mare",
          status: "Breeding",
          ownership: "client",
          clientName: "Riley Client",
          billingClientId: clientId,
        }],
      },
    });
  });
  await page.route("**/api/workspace/reproduction/mares", async (route) => {
    if (route.request().method() === "POST") {
      enrollAttempts += 1;
      if (enrollAttempts === 1) return route.fulfill({ status: 500, json: { error: "Enrollment failed." } });
      return route.fulfill({ status: 201, json: { mare: { ...mare, memberHorseId: newId, horseName: "Molly" } } });
    }
    return route.fulfill({ json: { mares: [mare] } });
  });
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await page.getByRole("button", { name: "+ Check In Client Mare" }).click();
  const sheet = page.getByRole("dialog", { name: "Check In Client Mare" });
  await sheet.getByRole("button", { name: "Add a client mare" }).click();
  await sheet.getByLabel("Mare name").fill("Molly");
  await sheet.getByLabel("Barn Office client").selectOption(clientId);
  await sheet.getByRole("button", { name: "Save client mare" }).click();
  await expect(sheet.getByRole("alert")).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "+ Check In Client Mare" }).click();
  const again = page.getByRole("dialog", { name: "Check In Client Mare" });
  await expect(again.getByText("This mare is already in inventory. Save again to enroll her.")).toBeVisible();
  await again.getByRole("button", { name: "Enroll mare" }).click();
  await expect(again.getByText("Step 2 of 3")).toBeVisible();
  await expect(again.getByLabel("Barn Office client")).toHaveValue(clientId);
  expect(inventoryPosts).toBe(1);
  expect(enrollAttempts).toBe(2);
});

test("members cannot log foaling board charges", async ({ page }) => {
  await mockFoaling(page, "member");
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await expect(page.getByRole("heading", { name: "Foaling Billing" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/owner and managers/)).toBeVisible();
  await expect(page.getByRole("button", { name: "+ Check In Client Mare" })).toHaveCount(0);
});
