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
  await expect(page.getByRole("heading", { name: "Test stable" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Reproduction" })).toHaveCount(0);
});

test("workspace and reproduction overview load from the staff API", async ({ page }) => {
  await mockBarn(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace");
  await expect(page.getByRole("link", { name: "Reproduction" }).first()).toBeVisible();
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
  await expect(page.getByRole("heading", { name: "Reproduction records are not ready yet" })).toBeVisible();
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
  await expect(page.getByRole("heading", { name: "Silver Mare pregnancy report" })).toBeVisible();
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
  await expect(page.getByRole("heading", { name: "Reproduction & foaling" })).toBeVisible();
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
  await expect(page.getByRole("button", { name: "Log Mare Check" })).toBeVisible();
  await expect(page.locator(".rp-kpi").filter({ hasText: "Active mares" }).locator("strong")).toHaveText("0");
  await page.getByRole("button", { name: "Log Mare Check" }).click();
  await expect(page).toHaveURL(/tab=mares/);
  await expect(page.getByRole("status").filter({ hasText: "Enroll a mare first to log a mare check." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Enroll a mare" })).toBeVisible();
  await expect(page.locator("#rp-enroll-horse")).toBeFocused();
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.getByText("Enroll a mare first to log a mare check.")).toHaveCount(0);
  await page.getByRole("button", { name: "Overview" }).click();
  await page.getByRole("button", { name: "Share Client Update" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Enroll a mare first to share a client pregnancy report." })).toBeVisible();
  await page.locator("#rp-enroll-horse").selectOption(horseId);
  await page.getByRole("button", { name: "Enroll in reproduction" }).click();
  await expect(page.getByRole("link", { name: /Silver Mare/ })).toBeVisible();
  await expect(page.getByText("Enroll a mare first to share a client pregnancy report.")).toHaveCount(0);
});

test("live ultrasound walkthrough keeps the header and composer padded", async ({ page }) => {
  await mockBarn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction");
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
  await expect(page.getByRole("heading", { name: "Enroll a mare" })).toBeVisible();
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
  await expect(page.getByRole("heading", { name: "ICSI sessions" })).toBeVisible();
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

test("Barn Office client picker links client mares and frozen embryos", async ({ page }) => {
  await mockHybrid(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=mares");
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

