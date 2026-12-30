import { expect, test, type Page } from "@playwright/test";
import { mockWorkspace, stableId } from "./workspace-fixture";

const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };
const horseId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const mare = {
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  memberHorseId: horseId,
  horseName: "Silver Mare",
  ownership: "client",
  clientName: "Riley Client",
  ownerHorseId: null,
  role: "broodmare",
  reproductiveStatus: "in_heat",
  recipStatus: null,
  recipSyncDate: null,
  recipNotes: "",
  notes: "",
  createdAt: "2026-12-01T12:00:00.000Z",
  updatedAt: "2026-12-20T12:00:00.000Z",
};

async function mockBarn(page: Page, features: Record<string, unknown> = { reproduction: true }) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockWorkspace(page);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json(features);
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Test stable", role: "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/inventory") {
      return json({ items: [{ id: horseId, horseName: "Silver Mare", sex: "Mare", breed: "Quarter Horse", status: "Breeding", ownership: "client", clientName: "Riley Client" }] });
    }
    if (path === "/api/workspace/reproduction/overview") {
      return json({
        activeMares: 1,
        maresDueForCheckToday: 1,
        openSyncedRecips: 0,
        activeEmbryoTransfers: 0,
        inFoalCount: 0,
        foalWatchCount: 0,
        frozenEmbryosInStorage: 2,
        upcomingReminders: [{ id: "r1", memberHorseId: horseId, reminderType: "mare_check", title: "Check Silver Mare", dueAt: "2026-12-25T16:00:00.000Z", status: "pending", notes: "", cycleId: null, pregnancyId: null, sentAt: null, createdAt: "2026-12-24T12:00:00.000Z" }],
      });
    }
    if (path === "/api/workspace/reproduction/mares") return json({ mares: [mare] });
    if (path === "/api/workspace/reproduction/recips") return json({ recips: [] });
    if (path === "/api/workspace/reproduction/embryo-transfers") return json({ embryoTransfers: [] });
    if (path === "/api/workspace/reproduction/reminders") return json({ reminders: [] });
    if (path === "/api/workspace/reproduction/pregnancies") return json({ pregnancies: [] });
    if (path === "/api/workspace/reproduction/cycles") return json({ cycles: [] });
    if (path === "/api/workspace/reproduction/checks") return json({ checks: [] });
    if (path === `/api/workspace/reproduction/mares/${horseId}`) {
      return json({ mare, cycles: [], checks: [], pregnancy: null });
    }
    if (path === "/api/workspace/reproduction/timing-recommendation") {
      return json({
        recommendation: {
          dominantFollicleMm: 35,
          uterineEdemaGrade: 3,
          breedingMethod: "cooled_ai",
          inductionPreference: "deslorelin",
          deslorelin: { administerNow: true, reason: "Follicle is large enough.", expectedOvulationHours: [36, 48] },
          naturalWindow: { open: false, reason: "Wait for a larger follicle.", coverEveryHours: null },
          breedingWindow: { summary: "Breed 24 to 36 hours after Deslorelin.", hoursAfterInduction: [24, 36], hoursAroundOvulation: null },
          nextCheckHours: 24,
          nextCheckReason: "Recheck tomorrow.",
        },
      });
    }
    if (path === "/api/stallions/mine") return json({ stallions: [], access: { allowed: true }, writer: false });
    if (path === "/api/public/stallions") return json({ stallions: [], total: 0, page: 0, more: false });
    if (path === "/api/workspace/reproduction/billing/presets") {
      return json({ presets: [{ id: "palp_ultrasound", label: "Palpation / ultrasound", category: "breeding", unitCents: 7500, description: "Mare palpation and ultrasound" }] });
    }
    if (path === "/api/workspace/reproduction/shares") return json({ shares: [] });
    if (path === "/api/workspace/reproduction/icsi-sessions") return json({ sessions: [] });
    if (path === "/api/workspace/billing/clients") return json({ clients: [] });
    if (path === "/api/workspace/reproduction/frozen-embryos") {
      return json({
        items: [{
          id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
          stableId,
          ownership: "stable",
          billingClientId: null,
          clientName: "",
          donorHorseId: horseId,
          donorMareName: "Silver Mare",
          stallionId: null,
          stallionName: "Dash stallion",
          origin: "icsi",
          grade: "1",
          stage: "blastocyst",
          sex: "filly",
          freezeDate: "2026-11-02",
          labName: "North Lab",
          storageFacility: "Barn tank room",
          tankName: "Tank A",
          canister: "2",
          caneCode: "C-14",
          strawId: "S-3",
          status: "in_storage",
          embryoTransferId: null,
          acquisitionCostCents: null,
          notes: "",
          createdAt: "2026-11-02T12:00:00.000Z",
          updatedAt: "2026-11-02T12:00:00.000Z",
        }],
      });
    }
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    return json({});
  });
}

test("reproduction stays hidden until the feature flag is on", async ({ page }) => {
  await mockBarn(page, { reproduction: false });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace");
  await expect(page.getByRole("heading", { name: "Test stable" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("link", { name: "Reproduction" })).toHaveCount(0);
});

test("workspace and reproduction overview load from the staff API", async ({ page }) => {
  await mockBarn(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace");
  await expect(page.getByRole("link", { name: "Reproduction" }).first()).toBeVisible({ timeout: 20_000 });
  await page.getByRole("link", { name: "Reproduction" }).first().click();
  await expect(page.getByRole("heading", { name: "Reproduction & foaling" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Log Mare Check" })).toBeVisible();
  await expect(page.getByText("Active mares")).toBeVisible();
  await expect(page.getByText("Frozen embryos", { exact: true })).toBeVisible();
  await expect(page.getByText("Check Silver Mare")).toBeVisible();
  await page.getByRole("button", { name: "Frozen Embryos" }).click();
  await expect(page.getByRole("heading", { name: "ICSI & frozen embryos" })).toBeVisible();
  await expect(page.getByText("Silver Mare × Dash stallion")).toBeVisible();
  await expect(page.getByText("Tank A", { exact: false })).toBeVisible();
  await expect(page.getByText("Tank Tank A")).toHaveCount(0);
  await page.getByRole("button", { name: "Thaw & Transfer to Recip" }).click();
  const transfer = page.getByRole("dialog", { name: "Thaw & Transfer to Recip" });
  await expect(transfer).toBeVisible();
  await expect(transfer.getByRole("button", { name: "Close" })).toBeVisible();
  const transferPad = await transfer.locator(".rp-sheet").evaluate((el) => getComputedStyle(el).paddingLeft);
  expect(Number.parseFloat(transferPad)).toBeGreaterThanOrEqual(20);
  const dateBorder = await transfer.locator("#fe-tdate").evaluate((el) => getComputedStyle(el).borderTopWidth);
  expect(Number.parseFloat(dateBorder)).toBeGreaterThan(0);
  await transfer.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Mares" }).click();
  await expect(page.getByRole("link", { name: /Silver Mare/ })).toBeVisible();
  await page.getByRole("link", { name: /Silver Mare/ }).click();
  await expect(page.getByRole("heading", { name: "Silver Mare" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Follicle and breeding timing" })).toBeVisible();
  await expect(page.getByText("Give Deslorelin now.")).toBeVisible();
});

test("schema_pending tells staff to run the reproduction migration", async ({ page }) => {
  await mockBarn(page);
  await page.route("**/api/workspace/reproduction/**", (route) =>
    route.fulfill({ status: 503, json: { error: "Reproduction records are not on this database yet.", code: "schema_pending", migrationPending: true } }),
  );
  await page.goto("/workspace/reproduction");
  await expect(page.getByRole("heading", { name: "Reproduction records are not ready yet" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/Apply reproduction migration/)).toBeVisible();
});

test("a public share link shows the client report without signing in", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "signed out" } });
    if (path === "/api/reproduction/share/public-token-abcdefghijklmnopqrstuv") {
      return route.fulfill({
        json: {
          report: {
            title: "Silver Mare pregnancy report",
            reportType: "pregnancy_report",
            customNote: "Heartbeat confirmed this morning.",
            stableName: "Test stable",
            mare: { name: "Silver Mare", breed: "Quarter Horse", color: "Bay" },
            breeding: { stallionName: "Dash stallion", breedingMethod: "cooled_ai", breedingDates: ["2026-03-01"], ovulationAt: null },
            checks: [],
            pregnancy: { status: "in_foal", stallionName: "Dash stallion", conceptionDate: "2026-03-02", expectedFoalingDate: "2027-02-05", foalWatchStartDate: "2027-01-16" },
            foaling: null,
            media: [],
            expiresAt: null,
          },
        },
      });
    }
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/repro/share/public-token-abcdefghijklmnopqrstuv");
  await expect(page.getByRole("heading", { name: "Silver Mare pregnancy report" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Heartbeat confirmed this morning.")).toBeVisible();
  await expect(page.getByText("Test stable")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Barn note" })).toBeVisible();
  await expect(page.getByText("Continue to dashboardDashboard")).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("reproduction overview and frozen embryos fit a 390px phone", async ({ page }) => {
  await mockBarn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction");
  await expect(page.getByRole("heading", { name: "Reproduction & foaling" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Log Mare Check" })).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Reproduction views" });
  await expect(tabs).toBeVisible();
  const tabBox = await tabs.evaluate((el) => ({ wrap: getComputedStyle(el).flexWrap, overflow: getComputedStyle(el).overflowX }));
  expect(tabBox.wrap).toBe("nowrap");
  expect(tabBox.overflow).toBe("auto");
  let overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Frozen Embryos" }).click();
  await expect(page.getByRole("heading", { name: "ICSI & frozen embryos" })).toBeVisible();
  overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "ET & Recips" }).click();
  await expect(page.getByRole("button", { name: "Recip pool" })).toBeVisible();
  await page.getByRole("button", { name: "Mares" }).click();
  await page.getByRole("link", { name: /Silver Mare/ }).click();
  await expect(page.getByRole("heading", { name: "Silver Mare" })).toBeVisible();
  overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("empty barn quick actions explain that a mare must be enrolled", async ({ page }) => {
  await mockBarn(page);
  let enrolled = false;
  await page.route("**/api/workspace/reproduction/overview", (route) =>
    route.fulfill({
      json: {
        activeMares: enrolled ? 1 : 0,
        maresDueForCheckToday: 0,
        openSyncedRecips: 0,
        activeEmbryoTransfers: 0,
        inFoalCount: 0,
        foalWatchCount: 0,
        frozenEmbryosInStorage: 0,
        upcomingReminders: [],
      },
    }),
  );
  await page.route("**/api/workspace/reproduction/mares", async (route) => {
    if (route.request().method() === "POST") {
      enrolled = true;
      return route.fulfill({ json: { mare } });
    }
    return route.fulfill({ json: { mares: enrolled ? [mare] : [] } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction");
  await expect(page.getByRole("heading", { name: "Start with a mare" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Log Mare Check" })).toHaveCount(0);
  await page.getByRole("button", { name: "Enroll mare" }).click();
  await expect(page).toHaveURL(/tab=mares/);
  await expect(page.getByRole("heading", { name: "Enroll a mare", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Start with a mare" })).toHaveCount(0);
  await expect(page.locator("#rp-enroll-horse")).toBeFocused();
  await page.locator("#rp-enroll-horse").selectOption(horseId);
  await page.getByRole("button", { name: "Enroll in reproduction" }).click();
  await expect(page.getByRole("link", { name: /Silver Mare/ })).toBeVisible();
  await expect(page.getByText("Enroll a mare first to share a client pregnancy report.")).toHaveCount(0);
});

test("live ultrasound walkthrough keeps the header and composer padded", async ({ page }) => {
  await mockBarn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction");
  await expect(page.getByRole("button", { name: "Live Ultrasound AI" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Live Ultrasound AI" }).click();
  const walk = page.getByRole("dialog", { name: "Live ultrasound walkthrough" });
  await expect(walk).toBeVisible();
  await expect(walk.getByText("Live palp walkthrough")).toBeVisible();
  const bar = walk.locator(".rp-walk-bar");
  const barBox = await bar.evaluate((el) => {
    const style = getComputedStyle(el);
    const title = el.querySelector("strong")!.getBoundingClientRect();
    const actions = el.querySelector(".rp-walk-bar-actions")!.getBoundingClientRect();
    return {
      paddingTop: Number.parseFloat(style.paddingTop),
      paddingLeft: Number.parseFloat(style.paddingLeft),
      justify: style.justifyContent,
      titleLeft: title.left,
      actionsRight: actions.right,
      barRight: el.getBoundingClientRect().right,
    };
  });
  expect(barBox.paddingTop).toBeGreaterThanOrEqual(14);
  expect(barBox.paddingLeft).toBeGreaterThanOrEqual(16);
  expect(barBox.justify).toBe("space-between");
  expect(barBox.actionsRight).toBeGreaterThan(barBox.titleLeft + 80);
  expect(barBox.barRight - barBox.actionsRight).toBeGreaterThanOrEqual(12);
  await expect(walk.getByText("Camera permission was not granted. Use the photo button instead.")).toBeVisible();
  const fallbackPad = await walk.locator(".rp-walk-fallback").evaluate((el) => Number.parseFloat(getComputedStyle(el).paddingLeft));
  expect(fallbackPad).toBeGreaterThanOrEqual(16);
  const foot = walk.locator(".rp-walk-foot");
  const footBox = await foot.evaluate((el) => {
    const style = getComputedStyle(el);
    return {
      paddingLeft: Number.parseFloat(style.paddingLeft),
      paddingBottom: Number.parseFloat(style.paddingBottom),
    };
  });
  expect(footBox.paddingLeft).toBeGreaterThanOrEqual(16);
  expect(footBox.paddingBottom).toBeGreaterThanOrEqual(12);
  await expect(walk.getByRole("button", { name: "Ask" })).toBeVisible();
  const close = walk.getByRole("button", { name: "Close" });
  await expect(close).toBeVisible();
  await expect(close).toHaveText("× Close");
  const closeBox = await close.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return { height: rect.height, width: rect.width, top: rect.top };
  });
  expect(closeBox.height).toBeGreaterThanOrEqual(44);
  expect(closeBox.width).toBeGreaterThanOrEqual(44);
  expect(closeBox.top).toBeGreaterThanOrEqual(14);
  const overlay = await walk.evaluate((el) => {
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const stage = el.querySelector(".rp-walk-stage")!.getBoundingClientRect();
    const foot = el.querySelector(".rp-walk-foot")!.getBoundingClientRect();
    return {
      position: style.position,
      overflow: style.overflow,
      height: rect.height,
      bottom: rect.bottom,
      viewport: window.innerHeight,
      bodyOverflow: document.body.style.overflow,
      stageBottom: stage.bottom,
      footBottom: foot.bottom,
      footTop: foot.top,
    };
  });
  expect(overlay.position).toBe("fixed");
  expect(overlay.overflow).toBe("hidden");
  expect(overlay.height).toBeLessThanOrEqual(overlay.viewport + 1);
  expect(overlay.bottom).toBeLessThanOrEqual(overlay.viewport + 1);
  expect(overlay.bodyOverflow).toBe("hidden");
  expect(overlay.stageBottom).toBeLessThanOrEqual(overlay.footTop + 1);
  expect(overlay.footBottom).toBeLessThanOrEqual(overlay.viewport + 1);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.keyboard.press("Escape");
  await expect(walk).toHaveCount(0);
  await page.getByRole("button", { name: "Live Ultrasound AI" }).click();
  await expect(page.getByRole("dialog", { name: "Live ultrasound walkthrough" })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  const desktopBar = await page.locator(".rp-walk-bar").evaluate((el) => getComputedStyle(el).justifyContent);
  expect(desktopBar).toBe("space-between");
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog", { name: "Live ultrasound walkthrough" })).toHaveCount(0);
});

const billingClient = { id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", name: "Riley Client", email: "", phone: "", company: "", notes: "", archived: false };
const icsiId = "ffffffff-ffff-4fff-8fff-ffffffffffff";

async function mockHybrid(page: Page) {
  await mockBarn(page);
  const posted: { path: string; body: Record<string, unknown> }[] = [];
  let sessions: Record<string, unknown>[] = [];
  let frozenItems: Record<string, unknown>[] = [];
  let mares = [{
    ...mare,
    serviceMode: "outsourced",
    providerName: "North Clinic",
    locationName: "At Clinic",
    billingClientId: billingClient.id,
  }];
  await page.route("**/api/workspace/billing/clients", (route) => route.fulfill({ json: { clients: [billingClient] } }));
  await page.route("**/api/workspace/reproduction/mares", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      posted.push({ path: "mares", body });
      mares = [{ ...mares[0], ...body, horseName: "Silver Mare", memberHorseId: horseId }];
      return route.fulfill({ status: 201, json: { mare: mares[0] } });
    }
    return route.fulfill({ json: { mares } });
  });
  await page.route("**/api/workspace/reproduction/embryo-transfers", async (route) => {
    if (route.request().method() === "POST") {
      posted.push({ path: "et", body: route.request().postDataJSON() as Record<string, unknown> });
      return route.fulfill({ status: 201, json: { embryoTransfer: { id: "et1" } } });
    }
    return route.fulfill({
      json: {
        embryoTransfers: [{
          id: "et1",
          donorHorseId: horseId,
          cycleId: null,
          flushDate: "2026-12-20",
          embryoCount: 1,
          embryoGrade: 1,
          embryoStage: "",
          embryoSize: "",
          transferType: "fresh",
          transferDate: null,
          recipHorseId: null,
          outcome: "pending",
          notes: "",
          billingChargeId: null,
          serviceMode: "outsourced",
          providerName: "West Lab",
          locationName: "Recipient Farm",
          createdAt: "2026-12-20T12:00:00.000Z",
          updatedAt: "2026-12-20T12:00:00.000Z",
        }],
      },
    });
  });
  await page.route("**/api/workspace/reproduction/icsi-sessions", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      posted.push({ path: "icsi", body });
      sessions = [{
        id: icsiId,
        donorHorseId: horseId,
        donorMareName: "Silver Mare",
        stallionName: String(body.stallionName ?? "Dash stallion"),
        aspirationDate: body.aspirationDate ?? "2026-12-25",
        clinicName: body.clinicName ?? "North Clinic",
        labName: body.labName ?? "North Lab",
        serviceMode: body.serviceMode ?? "outsourced",
        providerName: body.providerName ?? "North Clinic",
        locationName: body.locationName ?? "At Clinic",
        status: "in_lab",
        oocytesCollected: 12,
        oocytesMatured: 9,
        oocytesCleaved: 6,
        embryosProduced: 3,
        ownership: body.ownership ?? "client",
        billingClientId: body.billingClientId ?? billingClient.id,
        clientName: body.clientName ?? "Riley Client",
        notes: "",
        createdAt: "2026-12-25T12:00:00.000Z",
        updatedAt: "2026-12-25T12:00:00.000Z",
      }];
      return route.fulfill({ status: 201, json: { session: sessions[0] } });
    }
    return route.fulfill({ json: { sessions } });
  });
  await page.route(`**/api/workspace/reproduction/icsi-sessions/${icsiId}/freeze`, async (route) => {
    posted.push({ path: "freeze", body: route.request().postDataJSON() as Record<string, unknown> });
    sessions = sessions.map((session) => ({ ...session, status: "embryos_frozen" }));
    frozenItems = [{
      id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      stableId,
      ownership: "client",
      billingClientId: billingClient.id,
      clientName: "Riley Client",
      donorHorseId: horseId,
      donorMareName: "Silver Mare",
      stallionId: null,
      stallionName: "Dash stallion",
      origin: "icsi",
      grade: "1",
      stage: "blastocyst",
      sex: "unknown",
      freezeDate: "2026-12-25",
      labName: "North Lab",
      storageFacility: "Ranch tank room",
      tankName: "Tank B",
      canister: "1",
      caneCode: "C-2",
      strawId: "S-9",
      status: "in_storage",
      embryoTransferId: null,
      acquisitionCostCents: null,
      notes: "",
      createdAt: "2026-12-25T12:00:00.000Z",
      updatedAt: "2026-12-25T12:00:00.000Z",
    }];
    return route.fulfill({ json: { session: sessions[0], items: frozenItems } });
  });
  await page.route("**/api/workspace/reproduction/frozen-embryos", (route) => route.fulfill({ json: { items: frozenItems } }));
  return posted;
}

test("in-house and outsourced toggles show clinic fields and badges", async ({ page }) => {
  await mockHybrid(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=mares");
  await expect(page.getByRole("heading", { name: "Enroll a mare" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("radio", { name: "In-house (Ranch)" })).toBeVisible();
  await page.getByRole("radio", { name: "Outsourced (Clinic / Lab)" }).click();
  await expect(page.getByLabel("Clinic / Lab")).toBeVisible();
  await page.getByLabel("Clinic / Lab").fill("North Clinic");
  await page.getByLabel("Current location").fill("At Clinic");
  await expect(page.getByText("Outsourced · North Clinic")).toBeVisible();
  await expect(page.getByText("At Clinic")).toBeVisible();
  await page.getByLabel("Service").selectOption("outsourced");
  await expect(page.getByRole("link", { name: /Silver Mare/ })).toBeVisible();
  await page.getByLabel("Service").selectOption("in_house");
  await expect(page.getByRole("link", { name: /Silver Mare/ })).toHaveCount(0);
  let overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("button", { name: "ET & Recips" }).click();
  await expect(page.getByText("Outsourced · West Lab")).toBeVisible();
  await expect(page.getByText("Recipient Farm")).toBeVisible();
  overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("ICSI session creation can freeze embryos into inventory", async ({ page }) => {
  const posted = await mockHybrid(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/reproduction?tab=icsi");
  await expect(page.getByRole("heading", { name: "ICSI sessions", exact: true })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "New ICSI session" }).click();
  const form = page.getByRole("dialog", { name: "New ICSI session" });
  await expect(form.getByRole("radio", { name: "Outsourced (Clinic / Lab)" })).toHaveAttribute("aria-checked", "true");
  await form.getByLabel("Donor mare").selectOption(horseId);
  await form.getByLabel("Stallion name").fill("Dash stallion");
  await form.getByLabel("Clinic / Lab").fill("North Clinic");
  await form.getByLabel("Clinic", { exact: true }).fill("North Clinic");
  await form.getByLabel("Lab", { exact: true }).fill("North Lab");
  await form.getByLabel("Ownership").selectOption("client");
  await form.getByLabel("Barn Office client").selectOption(billingClient.id);
  await form.getByRole("button", { name: "Save ICSI session" }).click();
  await expect(page.getByRole("heading", { name: "Silver Mare × Dash stallion" })).toBeVisible();
  await expect(page.getByRole("listitem").getByText("In lab")).toBeVisible();
  expect(posted.find((item) => item.path === "icsi")?.body).toMatchObject({
    donorHorseId: horseId,
    stallionName: "Dash stallion",
    serviceMode: "outsourced",
    ownership: "client",
    billingClientId: billingClient.id,
  });
  await page.getByRole("button", { name: "Freeze into Embryos" }).click();
  const freeze = page.getByRole("dialog", { name: "Freeze into Embryos" });
  await freeze.getByLabel("Embryo count").fill("3");
  await freeze.getByLabel("Storage facility").fill("Ranch tank room");
  await freeze.getByLabel("Tank").fill("Tank B");
  await freeze.getByLabel("Canister").fill("1");
  await freeze.getByLabel("Cane").fill("C-2");
  await freeze.getByLabel("Straw").fill("S-9");
  await freeze.getByRole("button", { name: "Freeze into Embryos" }).click();
  await expect(page.getByRole("listitem").getByText("Embryos frozen")).toBeVisible();
  expect(posted.find((item) => item.path === "freeze")?.body).toMatchObject({
    count: 3,
    storageFacility: "Ranch tank room",
    tankName: "Tank B",
    canister: "1",
    caneCode: "C-2",
    strawId: "S-9",
    grade: "1",
  });
  await page.getByRole("button", { name: "Frozen Embryos" }).click();
  await expect(page.getByRole("heading", { name: "ICSI & frozen embryos" })).toBeVisible();
  await expect(page.getByText("Silver Mare × Dash stallion")).toBeVisible();
  await expect(page.getByText("Tank B")).toBeVisible();
});

test("marking a mare in foal shows stallion, breed date, and due date on the list card", async ({ page }) => {
  await mockBarn(page);
  let current = { ...mare };
  const patched: Record<string, unknown>[] = [];
  await page.route("**/api/stallions/mine", (route) =>
    route.fulfill({ json: { stallions: [{ id: "stallion-1", name: "Dash stallion", farm: "North Farm" }], access: { allowed: true }, writer: false } }),
  );
  await page.route(`**/api/workspace/reproduction/mares/${horseId}`, async (route) => {
    if (route.request().method() === "PATCH") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      patched.push(body);
      current = { ...current, ...body, horseName: "Silver Mare", memberHorseId: horseId };
      return route.fulfill({ json: { mare: current } });
    }
    return route.fulfill({ json: { mare: current, cycles: [], checks: [], pregnancy: null } });
  });
  await page.route("**/api/workspace/reproduction/mares", async (route) => {
    if (route.request().method() === "POST") return route.fulfill({ json: { mare: current } });
    return route.fulfill({ json: { mares: [current] } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/workspace/reproduction/mares/${horseId}`);
  await expect(page.getByRole("heading", { name: "Silver Mare" })).toBeVisible({ timeout: 20_000 });
  await page.getByLabel("Reproductive status").selectOption("in_foal");
  await expect(page.getByLabel("Stallion name")).toBeVisible();
  await page.getByLabel("Stallion name").fill("Dash stallion");
  await expect(page.getByText("Linked to Stayblz Stallion")).toBeVisible();
  await page.getByRole("textbox", { name: "Breed date", exact: true }).fill("2026-03-01");
  await expect(page.getByLabel("Expected foaling date")).toHaveValue("2027-02-04");
  await page.getByRole("button", { name: "Save mare profile" }).click();
  await expect.poll(() => patched.at(-1)).toMatchObject({
    reproductiveStatus: "in_foal",
    inFoalTo: "Dash stallion",
    stallionName: "Dash stallion",
    stallionId: "stallion-1",
    breedDates: ["2026-03-01"],
    conceptionDate: "2026-03-01",
    expectedFoalingDate: "2027-02-04",
  });
  await page.getByRole("link", { name: "All mares" }).click();
  const card = page.getByRole("link", { name: /Silver Mare/ });
  await expect(card.getByText("In foal to Dash stallion")).toBeVisible();
  await expect(card.getByText("Bred Mar 1, 2026")).toBeVisible();
  await expect(card.getByText("Due Feb 4, 2027")).toBeVisible();
});

test("recording a foaling stores and shows the foaling date", async ({ page }) => {
  await mockBarn(page);
  const pregnancyId = "99999999-9999-4999-8999-999999999999";
  let foaledAt = "";
  const posted: Record<string, unknown>[] = [];
  const pregnancy = {
    id: pregnancyId,
    carryingHorseId: horseId,
    donorHorseId: null,
    stallionId: null,
    stallionName: "Dash stallion",
    cycleId: null,
    embryoTransferId: null,
    conceptionDate: "2026-03-01",
    expectedFoalingDate: "2027-02-04",
    foalWatchStartDate: "2027-01-15",
    status: "in_foal",
    notes: "",
    createdAt: "2026-03-01T12:00:00.000Z",
    updatedAt: "2026-03-01T12:00:00.000Z",
  };
  await page.route("**/api/workspace/reproduction/pregnancies", (route) =>
    route.fulfill({
      json: {
        pregnancies: [{ ...pregnancy, status: foaledAt ? "foaled" : "in_foal", foaledAt: foaledAt || null }],
      },
    }),
  );
  await page.route(`**/api/workspace/reproduction/pregnancies/${pregnancyId}`, (route) =>
    route.fulfill({
      json: {
        pregnancy: { ...pregnancy, status: foaledAt ? "foaled" : "in_foal", foaledAt: foaledAt || null },
        watchLogs: [],
        foaling: foaledAt
          ? {
              id: "foaling-1",
              pregnancyId,
              foaledAt,
              presentation: "",
              assistanceNeeded: false,
              foalSex: "filly",
              foalColor: "",
              foalMarkings: "",
              birthWeightLbs: null,
              placentaPassedAt: null,
              placentaIntact: null,
              stoodAt: null,
              nursedAt: null,
              iggLevel: null,
              vetNotes: "",
              billingChargeId: null,
              createdMemberHorseId: null,
              createdOwnerHorseId: null,
              createdAt: "2027-02-02T12:00:00.000Z",
              updatedAt: "2027-02-02T12:00:00.000Z",
            }
          : null,
      },
    }),
  );
  await page.route(`**/api/workspace/reproduction/pregnancies/${pregnancyId}/foal`, async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    posted.push(body);
    foaledAt = String(body.foaledAt ?? "");
    return route.fulfill({
      json: {
        foaling: {
          id: "foaling-1",
          pregnancyId,
          foaledAt,
          presentation: "",
          assistanceNeeded: false,
          foalSex: "filly",
          foalColor: "",
          foalMarkings: "",
          birthWeightLbs: null,
          placentaPassedAt: null,
          placentaIntact: null,
          stoodAt: null,
          nursedAt: null,
          iggLevel: null,
          vetNotes: "",
          billingChargeId: null,
          createdMemberHorseId: null,
          createdOwnerHorseId: null,
          createdAt: "2027-02-02T12:00:00.000Z",
          updatedAt: "2027-02-02T12:00:00.000Z",
        },
      },
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("heading", { name: "Open a pregnancy" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByLabel("Stallion name")).toBeVisible();
  await page.getByRole("button", { name: "View Details", exact: true }).click();
  await expect(page.getByLabel("Foaling date")).toBeVisible();
  await page.getByLabel("Foaling date").fill("2027-02-02");
  await page.getByRole("button", { name: "Record foaling" }).click();
  await expect.poll(() => posted.at(-1)).toMatchObject({ foaledAt: "2027-02-02" });
  await expect(page.getByText("Foaled Feb 2, 2027").first()).toBeVisible();
});

test("Barn Office client picker links client mares and frozen embryos", async ({ page }) => {
  await mockHybrid(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=mares");
  await expect(page.getByRole("heading", { name: "Enroll a mare" })).toBeVisible({ timeout: 20_000 });
  await page.locator("#rp-enroll-own").selectOption("client");
  await expect(page.getByLabel("Barn Office client")).toBeVisible();
  await page.getByLabel("Barn Office client").selectOption(billingClient.id);
  await page.getByRole("button", { name: "Frozen Embryos" }).click();
  await page.getByRole("button", { name: "Add embryo" }).click();
  const form = page.getByRole("dialog", { name: "Add frozen embryo" });
  await form.getByLabel("Ownership").selectOption("client");
  await expect(form.getByLabel("Barn Office client")).toBeVisible();
  await form.getByLabel("Barn Office client").selectOption(billingClient.id);
  await expect(form.getByLabel("Barn Office client")).toHaveValue(billingClient.id);
});

async function mockCalendars(page: Page) {
  await mockBarn(page);
  const cycle = {
    id: "cycle-1",
    memberHorseId: horseId,
    seasonYear: 2027,
    cycleNumber: 1,
    breedingMethod: "cooled_ai",
    stallionId: null,
    stallionName: "Dash stallion",
    stallionFarm: "",
    stallionContact: "",
    breedingDates: ["2027-03-01"],
    inductionAgent: "deslorelin",
    inductionAt: "2027-02-28T18:00:00.000Z",
    ovulationAt: "2027-03-02T16:00:00.000Z",
    status: "bred",
    notes: "Second cover",
    createdAt: "2027-02-20T12:00:00.000Z",
    updatedAt: "2027-03-02T12:00:00.000Z",
  };
  const pregnancy = {
    id: "preg-1",
    carryingHorseId: horseId,
    donorHorseId: null,
    stallionId: null,
    stallionName: "Dash stallion",
    cycleId: cycle.id,
    embryoTransferId: null,
    conceptionDate: "2027-03-02",
    expectedFoalingDate: "2028-02-05",
    foalWatchStartDate: "2028-01-16",
    breedDates: ["2027-03-01"],
    status: "in_foal",
    notes: "Single vesicle",
    createdAt: "2027-03-16T12:00:00.000Z",
    updatedAt: "2027-03-16T12:00:00.000Z",
  };
  await page.route("**/api/workspace/reproduction/mares", (route) =>
    route.fulfill({
      json: {
        mares: [{
          ...mare,
          reproductiveStatus: "in_foal",
          inFoalTo: "Dash stallion",
          breedDates: ["2027-03-01"],
          expectedFoalingDate: "2028-02-05",
        }],
      },
    }),
  );
  await page.route("**/api/workspace/reproduction/cycles", (route) => route.fulfill({ json: { cycles: [cycle] } }));
  await page.route("**/api/workspace/reproduction/checks", (route) =>
    route.fulfill({
      json: {
        checks: [{
          id: "check-1",
          memberHorseId: horseId,
          cycleId: cycle.id,
          embryoTransferId: null,
          checkedAt: "2027-02-27T17:00:00.000Z",
          checkedBy: null,
          checkType: "ultrasound",
          leftFollicleMm: 38,
          rightFollicleMm: 20,
          uterineEdemaGrade: 3,
          cervixTone: "",
          clPresent: null,
          ovulationDetected: false,
          pregnancyStatus: "unknown",
          gestationalDays: null,
          vesicleSizeMm: null,
          heartbeatDetected: null,
          treatmentGiven: "",
          notes: "Ready for Deslorelin",
          aiAnalysis: null,
          billingChargeId: null,
          createdAt: "2027-02-27T17:00:00.000Z",
          updatedAt: "2027-02-27T17:00:00.000Z",
        }],
      },
    }),
  );
  await page.route("**/api/workspace/reproduction/reminders", (route) =>
    route.fulfill({
      json: {
        reminders: [
          {
            id: "r-check",
            memberHorseId: horseId,
            cycleId: cycle.id,
            pregnancyId: null,
            reminderType: "preg_check_14",
            title: "14-day pregnancy check",
            dueAt: "2027-03-16T16:00:00.000Z",
            status: "pending",
            notes: "",
            sentAt: null,
            createdAt: "2027-03-02T12:00:00.000Z",
          },
          {
            id: "r-foal",
            memberHorseId: horseId,
            cycleId: null,
            pregnancyId: pregnancy.id,
            reminderType: "foal_watch",
            title: "Foal watch",
            dueAt: "2028-01-26T16:00:00.000Z",
            status: "pending",
            notes: "10 days out",
            sentAt: null,
            createdAt: "2028-01-01T12:00:00.000Z",
          },
        ],
      },
    }),
  );
  await page.route("**/api/workspace/reproduction/pregnancies", (route) => route.fulfill({ json: { pregnancies: [pregnancy] } }));
}

test("breeding calendar stays on the mares tab and excludes foaling dates", async ({ page }) => {
  await mockCalendars(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/reproduction?tab=mares");
  await expect(page.getByRole("tab", { name: "Calendar" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "Enroll a mare" })).toBeVisible();
  await page.getByRole("tab", { name: "Calendar" }).click();
  await expect(page.getByRole("heading", { name: "Breeding Calendar" })).toBeVisible();
  await expect(page.getByText("Breeding only")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Foaling Calendar" })).toHaveCount(0);
  await page.getByRole("button", { name: "Next event" }).click();
  await expect(page.getByText("Ultrasound").first()).toBeVisible();
  await expect(page.getByText("LIVE FOALING DATE")).toHaveCount(0);
  await page.getByRole("button", { name: /Silver Mare/ }).first().click();
  const sheet = page.getByRole("dialog", { name: "Breeding event" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("heading", { name: "Silver Mare" })).toBeVisible();
  await expect(sheet.getByText("Dash stallion")).toBeVisible();
  await sheet.getByRole("button", { name: "View Mare" }).click();
  const mareSheet = page.getByRole("dialog", { name: "Mare profile" });
  await expect(mareSheet).toBeVisible();
  await expect(mareSheet.getByRole("link", { name: "View full mare record" })).toHaveAttribute("href", `/workspace/reproduction/mares/${horseId}`);
  await mareSheet.getByRole("button", { name: "Close" }).click();
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toHaveCount(0);
  await page.getByRole("button", { name: "Foaling", exact: true }).click();
  await page.getByRole("tab", { name: "Calendar" }).click();
  await expect(page.getByRole("heading", { name: "Foaling Calendar" })).toBeVisible();
  await expect(page.getByText("Foaling only")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Breeding Calendar" })).toHaveCount(0);
});

test("foaling calendar highlights live foaling dates and jumps to the next foaling", async ({ page }) => {
  await mockCalendars(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/reproduction?tab=foaling&view=calendar");
  await expect(page.getByRole("heading", { name: "Foaling Calendar" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("tab", { name: "Month-by-Month" })).toBeVisible();
  await expect(page.locator(".rp-cal-month")).toHaveText("February 2028");
  await page.getByRole("button", { name: "Jump to February 2028" }).click();
  await expect(page.getByText("LIVE FOALING DATE").first()).toBeVisible();
  await expect(page.getByText("In foal to Dash stallion").first()).toBeVisible();
  await expect(page.getByText("Bred Mar 1, 2027").first()).toBeVisible();
  await expect(page.getByText("Ultrasound")).toHaveCount(0);
  await expect(page.getByText("Cooled AI")).toHaveCount(0);
  await page.getByRole("button", { name: /Silver Mare/ }).first().click();
  const sheet = page.getByRole("dialog", { name: "Foaling event" });
  await expect(sheet.getByText("LIVE FOALING DATE Feb 5, 2028")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "View Mare" })).toBeVisible();
});

test("breeding and foaling calendars use a phone agenda at 390px", async ({ page }) => {
  await mockCalendars(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=mares&view=calendar");
  await expect(page.getByRole("heading", { name: "Breeding Calendar" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Next event" }).click();
  await expect(page.locator(".rp-cal-agenda")).toBeVisible();
  await expect(page.locator(".rp-cal-desktop")).toBeHidden();
  await expect(page.locator(".rp-cal-agenda").getByText("Silver Mare").first()).toBeVisible();
  let overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Foaling", exact: true }).click();
  await page.getByRole("tab", { name: "Calendar" }).click();
  await expect(page.getByRole("heading", { name: "Foaling Calendar" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Month-by-Month" })).toBeVisible();
  await expect(page.locator(".rp-cal-month")).toHaveText("February 2028");
  await expect(page.locator(".rp-cal-agenda").getByText("LIVE FOALING DATE").first()).toBeVisible();
  await expect(page.locator(".rp-cal-agenda").getByText("Client Mare").first()).toBeVisible();
  await page.getByRole("button", { name: "Previous month" }).click();
  await expect(page.locator(".rp-cal-agenda").getByText("10 days out").first()).toBeVisible();
  await expect(page.locator(".rp-cal-agenda").getByText("3 days out", { exact: true })).toHaveCount(0);
  overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.getByRole("tab", { name: "Master Schedule" }).click();
  const card = page.locator(".rp-schedule-card").filter({ hasText: "Silver Mare" });
  await expect(card.getByRole("heading", { name: "Silver Mare" })).toBeVisible();
  await expect(card.getByText("Client Mare")).toBeVisible();
  await expect(card.getByRole("button", { name: "View Mare" })).toBeVisible();
  overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("foaling master schedule searches, filters, and shows client mare dates", async ({ page }) => {
  await mockCalendars(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/reproduction?tab=foaling&view=calendar");
  await expect(page.getByRole("heading", { name: "Foaling Calendar" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("tab", { name: "Master Schedule" }).click();
  const table = page.getByRole("table");
  await expect(table).toBeVisible();
  await expect(table.getByRole("button", { name: "Silver Mare" })).toBeVisible();
  await expect(table.getByText("Client Mare")).toBeVisible();
  await expect(table.getByText("Dash stallion")).toBeVisible();
  await expect(table.getByText("Mar 1, 2027")).toBeVisible();
  await expect(table.getByText("Feb 5, 2028")).toBeVisible();
  await expect(table.getByText("Jan 26, 2028")).toBeVisible();
  await expect(table.getByText("Feb 2, 2028")).toBeVisible();
  await page.getByLabel("Search mares").fill("nobody");
  await expect(page.getByText("No mares match this search.")).toBeVisible();
  await page.getByLabel("Search mares").fill("Silver");
  await page.getByLabel("Foaling status").selectOption("foaled");
  await expect(page.getByText("No mares match this search.")).toBeVisible();
  await page.getByLabel("Foaling status").selectOption("in_foal");
  await expect(table.getByRole("button", { name: "Silver Mare" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Breeding Calendar" })).toHaveCount(0);
});

const TINY_JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  "base64",
);

test("foaling cards and reminders show mare photos, recip badges, and View Mare", async ({ page }) => {
  await mockBarn(page);
  const pregnancyId = "99999999-9999-4999-8999-999999999999";
  await page.route("**/api/inventory", (route) =>
    route.fulfill({
      json: {
        items: [{
          id: horseId,
          horseName: "Remember Mia Rose",
          sex: "Mare",
          breed: "Quarter Horse",
          status: "Breeding",
          ownership: "stable",
          photoVersion: "v3",
          ownerHorseId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        }],
      },
    }),
  );
  await page.route("**/api/inventory-photos/**", (route) =>
    route.fulfill({ status: 200, contentType: "image/jpeg", body: TINY_JPEG }),
  );
  await page.route("**/api/community/horses/**", (route) =>
    route.fulfill({ json: { horse: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Remember Mia Rose", coverImageId: "cover-mia" } } }),
  );
  await page.route("**/api/workspace/reproduction/mares", (route) =>
    route.fulfill({
      json: {
        mares: [{
          ...mare,
          horseName: "Remember Mia Rose",
          ownerHorseId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          reproductiveStatus: "in_foal",
        }],
      },
    }),
  );
  await page.route("**/api/workspace/reproduction/pregnancies", (route) =>
    route.fulfill({
      json: {
        pregnancies: [{
          id: pregnancyId,
          carryingHorseId: horseId,
          donorHorseId: horseId,
          stallionId: null,
          stallionName: "Open Me a Corona",
          cycleId: null,
          embryoTransferId: null,
          conceptionDate: "2026-03-14",
          expectedFoalingDate: "2027-02-19",
          foalWatchStartDate: "2027-01-30",
          status: "in_foal",
          notes: "",
          createdAt: "2026-03-14T12:00:00.000Z",
          updatedAt: "2026-03-14T12:00:00.000Z",
        }],
      },
    }),
  );
  await page.route("**/api/workspace/reproduction/reminders", (route) =>
    route.fulfill({
      json: {
        reminders: [{
          id: "r-mia",
          memberHorseId: horseId,
          reminderType: "custom",
          title: "Remember Mia Rose — 2nd Pre-Foaling Shot [Recip 573 (#22)]",
          dueAt: "2027-01-07T17:00:00.000Z",
          status: "pending",
          notes: "",
          cycleId: null,
          pregnancyId,
          sentAt: null,
          createdAt: "2026-12-01T12:00:00.000Z",
        }],
      },
    }),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("button", { name: "View Mare" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Open", exact: true })).toHaveCount(0);
  await expect(page.getByText("Recip: 573 (#22)")).toBeVisible();
  await expect(page.locator(".rp-mare-thumb img")).toBeVisible();
  let overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "View Mare" }).click();
  const drawer = page.getByRole("dialog", { name: "Mare profile" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("heading", { name: "Remember Mia Rose" })).toBeVisible();
  await expect(drawer.getByRole("link", { name: "My Horse profile" })).toHaveAttribute("href", "/community/horses/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  await expect(drawer.getByLabel("Collar #")).toBeVisible();
  await drawer.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Reminders" }).click();
  await expect(page.getByText("Remember Mia Rose — 2nd Pre-Foaling Shot [Recip 573 (#22)]")).toBeVisible();
  await expect(page.getByText("Recip: 573 (#22)")).toBeVisible();
  await expect(page.getByRole("button", { name: "View Mare" })).toBeVisible();
  overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("button", { name: "View Mare" })).toBeVisible({ timeout: 20_000 });
  overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

const stayblzStallion = { id: "stallion-dash", name: "Dash Ta Fame", farm: "North Farm" };

async function mockStallionDirectory(page: Page) {
  await page.route("**/api/stallions/mine", (route) =>
    route.fulfill({ json: { stallions: [stayblzStallion], access: { allowed: true }, writer: false } }),
  );
  await page.route("**/api/public/stallions**", (route) => {
    const q = new URL(route.request().url()).searchParams.get("q") ?? "";
    const stallions = !q || stayblzStallion.name.toLowerCase().includes(q.toLowerCase()) ? [stayblzStallion] : [];
    return route.fulfill({ json: { stallions, total: stallions.length, page: 0, more: false } });
  });
}

test("frozen embryo form can pick a Stayblz stallion or type an outside stallion name", async ({ page }) => {
  await mockBarn(page);
  await mockStallionDirectory(page);
  const posted: Record<string, unknown>[] = [];
  let items: Record<string, unknown>[] = [];
  await page.route("**/api/workspace/reproduction/frozen-embryos", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      posted.push(body);
      items = [{
        id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        stableId,
        ownership: "stable",
        billingClientId: null,
        clientName: "",
        donorHorseId: horseId,
        donorMareName: "Silver Mare",
        stallionId: body.stallionId ?? null,
        stallionName: String(body.stallionName ?? ""),
        origin: "icsi",
        grade: "1",
        stage: "blastocyst",
        sex: "unknown",
        freezeDate: "2026-12-26",
        labName: "",
        storageFacility: "",
        tankName: "",
        canister: "",
        caneCode: "",
        strawId: "",
        status: "in_storage",
        embryoTransferId: null,
        acquisitionCostCents: null,
        notes: "",
        createdAt: "2026-12-26T12:00:00.000Z",
        updatedAt: "2026-12-26T12:00:00.000Z",
      }];
      return route.fulfill({ status: 201, json: { item: items[0] } });
    }
    return route.fulfill({ json: { items } });
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/reproduction?tab=frozen");
  await expect(page.getByRole("heading", { name: "ICSI & frozen embryos" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Add embryo" }).click();
  const form = page.getByRole("dialog", { name: "Add frozen embryo" });
  await expect(form.getByLabel("Stayblz stallion")).toHaveCount(0);
  await expect(form.getByText("External stallion")).toHaveCount(0);
  await form.getByLabel("Donor mare").selectOption(horseId);
  await form.getByLabel("Stallion name").click();
  await expect(form.getByRole("option", { name: /Dash Ta Fame/ })).toBeVisible();
  await form.getByRole("option", { name: /Dash Ta Fame/ }).click();
  await expect(form.getByText("Linked to Stayblz Stallion")).toBeVisible();
  await form.getByRole("button", { name: "Save embryo" }).click();
  await expect.poll(() => posted.at(-1)).toMatchObject({ stallionId: "stallion-dash", stallionName: "Dash Ta Fame" });
  await expect(page.getByRole("heading", { name: "Silver Mare × Dash Ta Fame" })).toBeVisible();

  await page.getByRole("button", { name: "Add embryo" }).click();
  const outside = page.getByRole("dialog", { name: "Add frozen embryo" });
  await outside.getByLabel("Donor mare").selectOption(horseId);
  await outside.getByLabel("Stallion name").fill("Flying Cowboy 123");
  await expect(outside.getByText("Linked to Stayblz Stallion")).toHaveCount(0);
  await outside.getByRole("button", { name: "Save embryo" }).click();
  await expect.poll(() => posted.at(-1)).toMatchObject({ stallionId: null, stallionName: "Flying Cowboy 123" });
  await expect(page.getByRole("heading", { name: "Silver Mare × Flying Cowboy 123" })).toBeVisible();
  await expect(page.getByText("External stallion")).toHaveCount(0);
});

test("cycle and pregnancy forms save a typed outside stallion name", async ({ page }) => {
  await mockBarn(page);
  await mockStallionDirectory(page);
  const cycles: Record<string, unknown>[] = [];
  const pregnancies: Record<string, unknown>[] = [];
  await page.route(`**/api/workspace/reproduction/mares/${horseId}`, (route) =>
    route.fulfill({ json: { mare, cycles, checks: [], pregnancy: pregnancies[0] ?? null } }),
  );
  await page.route("**/api/workspace/reproduction/cycles", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      cycles.splice(0, cycles.length, {
        id: "cycle-out",
        memberHorseId: horseId,
        seasonYear: body.seasonYear ?? 2026,
        cycleNumber: 1,
        breedingMethod: body.breedingMethod ?? "cooled_ai",
        stallionId: body.stallionId ?? null,
        stallionName: String(body.stallionName ?? ""),
        stallionFarm: body.stallionFarm ?? "",
        stallionContact: body.stallionContact ?? "",
        breedingDates: body.breedingDates ?? [],
        inductionAgent: "none",
        inductionAt: null,
        ovulationAt: null,
        status: "open",
        notes: "",
        createdAt: "2026-12-26T12:00:00.000Z",
        updatedAt: "2026-12-26T12:00:00.000Z",
      });
      return route.fulfill({ status: 201, json: { cycle: cycles[0] } });
    }
    return route.fulfill({ json: { cycles } });
  });
  await page.route("**/api/workspace/reproduction/pregnancies", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      pregnancies.splice(0, pregnancies.length, {
        id: "preg-out",
        carryingHorseId: horseId,
        donorHorseId: null,
        stallionId: body.stallionId ?? null,
        stallionName: String(body.stallionName ?? ""),
        cycleId: null,
        embryoTransferId: null,
        conceptionDate: body.conceptionDate ?? "2026-12-26",
        expectedFoalingDate: "2027-12-01",
        foalWatchStartDate: "2027-11-11",
        status: "in_foal",
        notes: "",
        createdAt: "2026-12-26T12:00:00.000Z",
        updatedAt: "2026-12-26T12:00:00.000Z",
      });
      return route.fulfill({ status: 201, json: { pregnancy: pregnancies[0] } });
    }
    return route.fulfill({ json: { pregnancies } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/workspace/reproduction/mares/${horseId}`);
  await expect(page.getByRole("heading", { name: "Silver Mare" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "New cycle" }).click();
  const cycleForm = page.getByRole("dialog", { name: "New cycle" });
  await expect(cycleForm.getByLabel("Stayblz stallion")).toHaveCount(0);
  await cycleForm.getByLabel("Stallion name").fill("Favorite Cartel");
  await cycleForm.getByRole("button", { name: "Save cycle" }).click();
  await expect(page.getByText("Favorite Cartel")).toBeVisible();
  await expect.poll(() => cycles.at(-1)).toMatchObject({ stallionId: null, stallionName: "Favorite Cartel" });

  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("heading", { name: "Open a pregnancy" })).toBeVisible({ timeout: 20_000 });
  await page.getByLabel("Carrying mare").selectOption(horseId);
  await page.getByLabel("Stallion name").click();
  await page.getByRole("option", { name: /Dash Ta Fame/ }).click();
  await expect(page.getByText("Linked to Stayblz Stallion")).toBeVisible();
  await page.getByRole("button", { name: "Save pregnancy" }).click();
  await expect.poll(() => pregnancies.at(-1)).toMatchObject({ stallionId: "stallion-dash", stallionName: "Dash Ta Fame" });
  await expect(page.getByText("In foal to Dash Ta Fame")).toBeVisible();
  await expect(page.getByRole("button", { name: "View Details" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open", exact: true })).toHaveCount(0);
});


test.describe("SB-084 ICSI Sessions load states", () => {
  const pending = { error: "Reproduction records are not on this database yet", code: "schema_pending" };

  for (const viewport of [
    { width: 1920, height: 1080 },
    { width: 500, height: 900 },
    { width: 390, height: 844 },
  ]) {
    test(`503 schema_pending shows an error banner with Retry at ${viewport.width}px, and Retry recovers`, async ({ page }) => {
      await mockBarn(page);
      let failing = true;
      let gets = 0;
      await page.route("**/api/workspace/reproduction/icsi-sessions", (route) => {
        if (route.request().method() !== "GET") return route.fulfill({ json: {} });
        gets += 1;
        if (failing) return route.fulfill({ status: 503, json: pending });
        return route.fulfill({ json: { sessions: [] } });
      });
      await page.setViewportSize(viewport);
      await page.goto("/workspace/reproduction?tab=icsi");
      await expect(page.getByRole("heading", { name: "ICSI sessions", exact: true })).toBeVisible({ timeout: 20_000 });
      const banner = page.getByTestId("icsi-load-error");
      await expect(banner).toBeVisible();
      await expect(banner).toHaveAttribute("role", "alert");
      await expect(banner.getByRole("heading", { name: "ICSI sessions aren't available yet" })).toBeVisible();
      await expect(
        banner.getByText(
          "ICSI session tracking isn't enabled for your barn yet. Try again shortly, or contact Stayblz support if you need access.",
          { exact: true },
        ),
      ).toBeVisible();
      await expect(banner.getByText("Reproduction records are not on this database yet")).toHaveCount(0);
      await expect(banner).not.toContainText(/migration|workflow|database|schema_pending|GitHub Actions/i);
      const retry = banner.getByRole("button", { name: "Retry" });
      await expect(retry).toBeVisible();
      await expect(page.getByTestId("icsi-empty")).toHaveCount(0);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      await page.waitForTimeout(1500);
      expect(gets).toBe(1);

      failing = false;
      await retry.click();
      await expect(page.getByTestId("icsi-empty")).toBeVisible();
      await expect(banner).toHaveCount(0);
      expect(gets).toBe(2);
    });

    test(`empty 200 renders the ICSI empty state at ${viewport.width}px with one request`, async ({ page }) => {
      await mockBarn(page);
      let gets = 0;
      await page.route("**/api/workspace/reproduction/icsi-sessions", (route) => {
        if (route.request().method() === "GET") gets += 1;
        return route.fulfill({ json: { sessions: [] } });
      });
      await page.setViewportSize(viewport);
      await page.goto("/workspace/reproduction?tab=icsi");
      await expect(page.getByRole("heading", { name: "ICSI sessions", exact: true })).toBeVisible({ timeout: 20_000 });
      await expect(page.getByTestId("icsi-empty")).toBeVisible();
      await expect(page.getByRole("heading", { name: "No ICSI sessions yet" })).toBeVisible();
      await expect(page.getByTestId("icsi-load-error")).toHaveCount(0);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      await page.waitForTimeout(1500);
      expect(gets).toBe(1);
    });
  }

  test("a non-schema ICSI error shows the banner instead of a blank list", async ({ page }) => {
    await mockBarn(page);
    await page.route("**/api/workspace/reproduction/icsi-sessions", (route) =>
      route.fulfill({ status: 500, json: { error: "ICSI sessions are unavailable right now." } }),
    );
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/workspace/reproduction?tab=icsi");
    const banner = page.getByTestId("icsi-load-error");
    await expect(banner).toBeVisible({ timeout: 20_000 });
    await expect(banner.getByRole("heading", { name: "ICSI sessions couldn't be loaded" })).toBeVisible();
    await expect(banner.getByText("ICSI sessions are unavailable right now.")).toBeVisible();
    await expect(banner.getByRole("button", { name: "Retry" })).toBeVisible();
  });
});

test("carrying mare picker shows client names and unenrolled inventory mares", async ({ page }) => {
  await mockBarn(page);
  const extraId = "abababab-abab-4aba-8aba-abababababab";
  await page.route("**/api/inventory", (route) =>
    route.fulfill({
      json: {
        items: [
          { id: horseId, horseName: "Silver Mare", sex: "Mare", breed: "Quarter Horse", status: "Breeding", ownership: "client", clientName: "Riley Client" },
          { id: extraId, horseName: "Daisy", sex: "Mare", breed: "Thoroughbred", status: "Active", ownership: "client", clientName: "Riley Client", billingClientId: billingClient.id },
        ],
      },
    }),
  );
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("heading", { name: "Open a pregnancy" })).toBeVisible({ timeout: 20_000 });
  const picker = page.getByLabel("Carrying mare");
  await expect(picker.locator("option", { hasText: "Silver Mare · Riley Client" })).toHaveCount(1);
  await expect(picker.locator("option", { hasText: "Daisy · Riley Client" })).toHaveCount(1);
});

test("manager can add a client mare from Open a pregnancy without losing date and stallion", async ({ page }) => {
  await mockBarn(page);
  const newId = "cdcdcdcd-cdcd-4cdc-8cdc-cdcdcdcdcdcd";
  const inventoryPosts: Record<string, unknown>[] = [];
  const enrollPosts: Record<string, unknown>[] = [];
  const pregnancyPosts: Record<string, unknown>[] = [];
  let inventory = [{ id: horseId, horseName: "Silver Mare", sex: "Mare", breed: "Quarter Horse", status: "Breeding", ownership: "client", clientName: "Riley Client" }];
  let maresNow = [mare];
  await page.route("**/api/workspace/billing/clients", (route) => route.fulfill({ json: { clients: [billingClient] } }));
  await page.route("**/api/inventory", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      inventoryPosts.push(body);
      inventory = [...inventory, { id: newId, horseName: String(body.horseName), sex: "Mare", breed: "Thoroughbred", status: "Breeding", ownership: "client", clientName: String(body.clientName ?? "") }];
      return route.fulfill({ status: 201, json: { item: { id: newId, ...body } } });
    }
    return route.fulfill({ json: { items: inventory } });
  });
  await page.route("**/api/workspace/reproduction/mares", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      enrollPosts.push(body);
      maresNow = [...maresNow, { ...mare, id: "mare-new", memberHorseId: newId, horseName: "Daisy", ownership: "client", clientName: "Riley Client", billingClientId: billingClient.id }];
      return route.fulfill({ status: 201, json: { mare: maresNow.at(-1) } });
    }
    return route.fulfill({ json: { mares: maresNow } });
  });
  await page.route("**/api/workspace/reproduction/pregnancies", async (route) => {
    if (route.request().method() === "POST") {
      pregnancyPosts.push(route.request().postDataJSON() as Record<string, unknown>);
      return route.fulfill({ status: 201, json: { pregnancy: { id: "preg-new" } } });
    }
    return route.fulfill({ json: { pregnancies: [] } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("heading", { name: "Open a pregnancy" })).toBeVisible({ timeout: 20_000 });
  await page.getByLabel("Conception date").fill("2026-12-20");
  await page.getByLabel("Stallion name").fill("Favorite Cartel");
  await page.getByRole("button", { name: "Add a client mare" }).click();
  await page.getByLabel("Mare name").fill("Daisy");
  await page.getByLabel("Barn Office client").selectOption(billingClient.id);
  await page.getByRole("button", { name: "Save client mare" }).click();
  await expect(page.getByLabel("Carrying mare")).toHaveValue(newId);
  await expect(page.getByLabel("Conception date")).toHaveValue("2026-12-20");
  await expect(page.getByLabel("Stallion name")).toHaveValue("Favorite Cartel");
  expect(inventoryPosts).toHaveLength(1);
  expect(inventoryPosts[0]).toMatchObject({ horseName: "Daisy", sex: "Mare", ownership: "client", billingClientId: billingClient.id, age: 0, saddlecloth: 0 });
  expect(enrollPosts[0]).toMatchObject({ memberHorseId: newId, ownership: "client", billingClientId: billingClient.id, clientName: "Riley Client" });
  await page.getByRole("button", { name: "Save pregnancy" }).click();
  await expect.poll(() => pregnancyPosts.at(-1)).toMatchObject({ carryingHorseId: newId, conceptionDate: "2026-12-20", stallionName: "Favorite Cartel" });
});

test("retrying a client mare after enrollment fails does not create a second horse", async ({ page }) => {
  await mockBarn(page);
  const newId = "efefefef-efef-4efe-8efe-efefefefefef";
  let inventoryPosts = 0;
  let enrollAttempts = 0;
  await page.route("**/api/workspace/billing/clients", (route) => route.fulfill({ json: { clients: [billingClient] } }));
  let inventory = [{ id: horseId, horseName: "Silver Mare", sex: "Mare", status: "Breeding", ownership: "client", clientName: "Riley Client" }];
  let maresNow = [mare];
  await page.route("**/api/inventory", async (route) => {
    if (route.request().method() === "POST") {
      inventoryPosts += 1;
      const body = route.request().postDataJSON() as Record<string, unknown>;
      inventory = [...inventory, { id: newId, horseName: "Daisy", sex: "Mare", status: "Breeding", ownership: "client", clientName: "Riley Client" }];
      return route.fulfill({ status: 201, json: { item: { id: newId, ...body } } });
    }
    return route.fulfill({ json: { items: inventory } });
  });
  await page.route("**/api/workspace/reproduction/mares", async (route) => {
    if (route.request().method() === "POST") {
      enrollAttempts += 1;
      if (enrollAttempts === 1) return route.fulfill({ status: 500, json: { error: "Enrollment failed." } });
      maresNow = [...maresNow, { ...mare, memberHorseId: newId, horseName: "Daisy", clientName: "Riley Client" }];
      return route.fulfill({ status: 201, json: { mare: maresNow.at(-1) } });
    }
    return route.fulfill({ json: { mares: maresNow } });
  });
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("heading", { name: "Open a pregnancy" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Add a client mare" }).click();
  await page.getByLabel("Mare name").fill("Daisy");
  await page.getByLabel("Barn Office client").selectOption(billingClient.id);
  await page.getByRole("button", { name: "Save client mare" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByText("This mare is already in inventory. Save again to enroll her.")).toBeVisible();
  await page.getByRole("button", { name: "Enroll mare" }).click();
  await expect(page.getByLabel("Carrying mare")).toHaveValue(newId);
  expect(inventoryPosts).toBe(1);
  expect(enrollAttempts).toBe(2);
});

test("saving a pregnancy can enroll an inventory mare that is not in reproduction yet", async ({ page }) => {
  await mockBarn(page);
  const extraId = "abababab-abab-4aba-8aba-abababababab";
  const enrollPosts: Record<string, unknown>[] = [];
  const pregnancyPosts: Record<string, unknown>[] = [];
  let maresNow = [mare];
  await page.route("**/api/inventory", (route) =>
    route.fulfill({
      json: {
        items: [
          { id: horseId, horseName: "Silver Mare", sex: "Mare", status: "Breeding", ownership: "client", clientName: "Riley Client" },
          { id: extraId, horseName: "Daisy", sex: "Mare", status: "Active", ownership: "client", clientName: "Riley Client", billingClientId: billingClient.id },
        ],
      },
    }),
  );
  await page.route("**/api/workspace/reproduction/mares", async (route) => {
    if (route.request().method() === "POST") {
      enrollPosts.push(route.request().postDataJSON() as Record<string, unknown>);
      maresNow = [...maresNow, { ...mare, memberHorseId: extraId, horseName: "Daisy" }];
      return route.fulfill({ status: 201, json: { mare: maresNow.at(-1) } });
    }
    return route.fulfill({ json: { mares: maresNow } });
  });
  await page.route("**/api/workspace/reproduction/pregnancies", async (route) => {
    if (route.request().method() === "POST") {
      pregnancyPosts.push(route.request().postDataJSON() as Record<string, unknown>);
      return route.fulfill({ status: 201, json: { pregnancy: { id: "preg-extra" } } });
    }
    return route.fulfill({ json: { pregnancies: [] } });
  });
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("heading", { name: "Open a pregnancy" })).toBeVisible({ timeout: 20_000 });
  await page.getByLabel("Carrying mare").selectOption(extraId);
  await page.getByRole("button", { name: "Save pregnancy" }).click();
  await expect.poll(() => enrollPosts.at(-1)).toMatchObject({ memberHorseId: extraId, ownership: "client", clientName: "Riley Client", billingClientId: billingClient.id });
  await expect.poll(() => pregnancyPosts.at(-1)).toMatchObject({ carryingHorseId: extraId });
});

test("empty foaling state lets a manager add a client mare in place", async ({ page }) => {
  await mockBarn(page);
  const newId = "cdcdcdcd-cdcd-4cdc-8cdc-cdcdcdcdcdcd";
  let inventory: Record<string, unknown>[] = [];
  let maresNow: Record<string, unknown>[] = [];
  await page.route("**/api/workspace/billing/clients", (route) => route.fulfill({ json: { clients: [billingClient] } }));
  await page.route("**/api/inventory", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      inventory = [{ id: newId, horseName: "Daisy", sex: "Mare", status: "Breeding", ownership: "client", clientName: "Riley Client" }];
      return route.fulfill({ status: 201, json: { item: { id: newId, ...body } } });
    }
    return route.fulfill({ json: { items: inventory } });
  });
  await page.route("**/api/workspace/reproduction/mares", async (route) => {
    if (route.request().method() === "POST") {
      maresNow = [{ ...mare, memberHorseId: newId, horseName: "Daisy", clientName: "Riley Client" }];
      return route.fulfill({ status: 201, json: { mare: maresNow[0] } });
    }
    return route.fulfill({ json: { mares: maresNow } });
  });
  await page.route("**/api/workspace/reproduction/overview", (route) =>
    route.fulfill({
      json: {
        activeMares: 0,
        maresDueForCheckToday: 0,
        openSyncedRecips: 0,
        activeEmbryoTransfers: 0,
        inFoalCount: 0,
        foalWatchCount: 0,
        frozenEmbryosInStorage: 0,
        upcomingReminders: [],
      },
    }),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("heading", { name: "Open a pregnancy" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "Enroll a mare first" })).toHaveCount(0);
  await page.getByRole("button", { name: "Add a client mare" }).click();
  await page.getByLabel("Mare name").fill("Daisy");
  await page.getByLabel("Barn Office client").selectOption(billingClient.id);
  await page.getByRole("button", { name: "Save client mare" }).click();
  await expect(page.getByLabel("Carrying mare")).toHaveValue(newId);
});

test("Mares enroll form can add a client mare", async ({ page }) => {
  await mockBarn(page);
  await page.route("**/api/workspace/billing/clients", (route) => route.fulfill({ json: { clients: [billingClient] } }));
  await page.goto("/workspace/reproduction?tab=mares");
  await expect(page.getByRole("heading", { name: "Enroll a mare" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Add a client mare" })).toBeVisible();
  await page.getByRole("button", { name: "Add a client mare" }).click();
  await expect(page.getByLabel("Mare name")).toBeVisible();
});

test("members cannot add a client mare from Reproduction", async ({ page }) => {
  await mockBarn(page);
  await page.route("**/api/workspaces", (route) =>
    route.fulfill({ json: { stables: [{ id: stableId, name: "Test stable", role: "member" }] } }),
  );
  await page.goto("/workspace/reproduction?tab=mares");
  await expect(page.getByRole("heading", { name: "Enroll a mare" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Add a client mare" })).toHaveCount(0);
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("heading", { name: "Open a pregnancy" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Add a client mare" })).toHaveCount(0);
});

const openPregnancy = {
  id: "99999999-9999-4999-8999-999999999999",
  carryingHorseId: horseId,
  donorHorseId: null,
  stallionId: null,
  stallionName: "Mo town",
  cycleId: null,
  embryoTransferId: null,
  conceptionDate: "2026-02-24",
  expectedFoalingDate: "2027-01-30",
  foalWatchStartDate: "2027-01-10",
  status: "in_foal",
  notes: "",
  createdAt: "2026-02-24T12:00:00.000Z",
  updatedAt: "2026-02-24T12:00:00.000Z",
};

test("saving a pregnancy clears the form, confirms, and ignores a second click", async ({ page }) => {
  await mockBarn(page);
  const posts: Record<string, unknown>[] = [];
  let pregnancies: Record<string, unknown>[] = [];
  await page.route("**/api/workspace/reproduction/pregnancies", async (route) => {
    if (route.request().method() === "POST") {
      posts.push(route.request().postDataJSON() as Record<string, unknown>);
      await new Promise((resolve) => setTimeout(resolve, 400));
      pregnancies = [{ ...openPregnancy, conceptionDate: String(posts.at(-1)?.conceptionDate ?? openPregnancy.conceptionDate) }];
      return route.fulfill({ status: 201, json: { pregnancy: pregnancies[0] } });
    }
    return route.fulfill({ json: { pregnancies } });
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("heading", { name: "Open a pregnancy" })).toBeVisible({ timeout: 20_000 });
  const today = await page.getByLabel("Conception date").inputValue();
  await page.getByLabel("Carrying mare").selectOption(horseId);
  await page.getByLabel("Conception date").fill("2026-02-24");
  await page.getByLabel("Stallion name").fill("Mo town");
  await page.getByRole("button", { name: "Save pregnancy" }).click();
  await page.getByRole("button", { name: "Saving…" }).click({ force: true }).catch(() => undefined);
  await expect(page.getByRole("status").filter({ hasText: "Pregnancy saved for Silver Mare." })).toBeVisible();
  await expect(page.getByLabel("Carrying mare")).toHaveValue("");
  await expect(page.getByLabel("Conception date")).toHaveValue(today);
  await expect(page.getByLabel("Stallion name")).toHaveValue("");
  await expect(page.getByText("In foal to Mo town")).toBeVisible();
  expect(posts).toHaveLength(1);
});

test("choosing a mare that already has an open pregnancy links to it instead of saving another", async ({ page }) => {
  await mockBarn(page);
  const posts: Record<string, unknown>[] = [];
  await page.route("**/api/workspace/reproduction/pregnancies", async (route) => {
    if (route.request().method() === "POST") {
      posts.push(route.request().postDataJSON() as Record<string, unknown>);
      return route.fulfill({ status: 201, json: { pregnancy: openPregnancy } });
    }
    return route.fulfill({ json: { pregnancies: [openPregnancy] } });
  });
  await page.route(`**/api/workspace/reproduction/pregnancies/${openPregnancy.id}`, (route) =>
    route.fulfill({ json: { pregnancy: openPregnancy, watchLogs: [], foaling: null } }),
  );
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("heading", { name: "Open a pregnancy" })).toBeVisible({ timeout: 20_000 });
  await page.getByLabel("Carrying mare").selectOption(horseId);
  await expect(page.getByRole("status").filter({ hasText: "Silver Mare already has an open pregnancy." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save pregnancy" })).toBeDisabled();
  await page.getByRole("button", { name: "View pregnancy" }).click();
  await expect(page.getByRole("heading", { name: "Foal watch · Silver Mare" })).toBeVisible();
  expect(posts).toHaveLength(0);
});

test("a 409 pregnancy_exists response links to the existing pregnancy", async ({ page }) => {
  await mockBarn(page);
  await page.route("**/api/workspace/reproduction/pregnancies", async (route) => {
    if (route.request().method() === "POST") {
      return route.fulfill({
        status: 409,
        json: { error: "This mare already has an open pregnancy.", code: "pregnancy_exists", pregnancyId: openPregnancy.id },
      });
    }
    return route.fulfill({ json: { pregnancies: [] } });
  });
  await page.route(`**/api/workspace/reproduction/pregnancies/${openPregnancy.id}`, (route) =>
    route.fulfill({ json: { pregnancy: openPregnancy, watchLogs: [], foaling: null } }),
  );
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("heading", { name: "Open a pregnancy" })).toBeVisible({ timeout: 20_000 });
  await page.getByLabel("Carrying mare").selectOption(horseId);
  await page.getByRole("button", { name: "Save pregnancy" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Silver Mare already has an open pregnancy." })).toBeVisible();
  await page.getByRole("button", { name: "View pregnancy" }).click();
  await expect(page.getByRole("heading", { name: "Foal watch · Silver Mare" })).toBeVisible();
});

test("owner can remove a mistaken pregnancy after confirming the mare and date", async ({ page }) => {
  await mockBarn(page);
  let pregnancies = [openPregnancy];
  const deleted: string[] = [];
  await page.route("**/api/workspace/reproduction/pregnancies", (route) => route.fulfill({ json: { pregnancies } }));
  await page.route(`**/api/workspace/reproduction/pregnancies/${openPregnancy.id}`, async (route) => {
    if (route.request().method() === "DELETE") {
      deleted.push(openPregnancy.id);
      pregnancies = [];
      return route.fulfill({ json: { removed: true } });
    }
    return route.fulfill({ json: { pregnancy: openPregnancy, watchLogs: [], foaling: null } });
  });
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("heading", { name: "Open a pregnancy" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "View Details", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Foal watch · Silver Mare" })).toBeVisible();
  await page.getByRole("button", { name: "Remove pregnancy" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Remove pregnancy?" });
  await expect(dialog.getByText("Remove the pregnancy for Silver Mare conceived Feb 24, 2026?")).toBeVisible();
  await dialog.getByRole("button", { name: "Remove pregnancy" }).click();
  await expect.poll(() => deleted).toEqual([openPregnancy.id]);
  await expect(page.getByRole("heading", { name: "Foal watch · Silver Mare" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "View Details", exact: true })).toHaveCount(0);
});

test("removing a pregnancy with records shows the backend message", async ({ page }) => {
  await mockBarn(page);
  await page.route("**/api/workspace/reproduction/pregnancies", (route) => route.fulfill({ json: { pregnancies: [openPregnancy] } }));
  await page.route(`**/api/workspace/reproduction/pregnancies/${openPregnancy.id}`, async (route) => {
    if (route.request().method() === "DELETE") {
      return route.fulfill({
        status: 409,
        json: { error: "This pregnancy has foal watch logs and can't be removed.", code: "pregnancy_has_records" },
      });
    }
    return route.fulfill({ json: { pregnancy: openPregnancy, watchLogs: [], foaling: null } });
  });
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("heading", { name: "Open a pregnancy" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "View Details", exact: true }).click();
  await page.getByRole("button", { name: "Remove pregnancy" }).click();
  await page.getByRole("alertdialog", { name: "Remove pregnancy?" }).getByRole("button", { name: "Remove pregnancy" }).click();
  await expect(page.getByRole("alert")).toHaveText("This pregnancy has foal watch logs and can't be removed.");
  await expect(page.getByRole("heading", { name: "Foal watch · Silver Mare" })).toBeVisible();
});

test("members cannot remove a pregnancy", async ({ page }) => {
  await mockBarn(page);
  await page.route("**/api/workspaces", (route) =>
    route.fulfill({ json: { stables: [{ id: stableId, name: "Test stable", role: "member" }] } }),
  );
  await page.route("**/api/workspace/reproduction/pregnancies", (route) => route.fulfill({ json: { pregnancies: [openPregnancy] } }));
  await page.route(`**/api/workspace/reproduction/pregnancies/${openPregnancy.id}`, (route) =>
    route.fulfill({ json: { pregnancy: openPregnancy, watchLogs: [], foaling: null } }),
  );
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("heading", { name: "Open a pregnancy" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "View Details", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Foal watch · Silver Mare" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove pregnancy" })).toHaveCount(0);
});

