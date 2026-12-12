import { expect, test } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const QH = "22222222-2222-4222-8222-222222222222";
const NOAI = "33333333-3333-4333-8333-333333333333";
const STALLION = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

const horse = (id: string, name: string) => ({
  id,
  ownerId: ME,
  name,
  breed: "Quarter Horse",
  sex: "filly",
  color: "Black",
  foaledYear: 2025,
  sire: "Golden Boi",
  dam: "Jess Mas",
  status: "breeding",
  trainer: "",
  location: "",
  description: "",
  mine: true,
  role: "lead",
  visibility: "members",
  coverImageId: null,
  owned: false,
  registryDocumented: false,
  registrationNumber: "",
  ownershipStatus: "unverified",
  disclaimer: "Stayblz does not establish legal ownership.",
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
  images: [],
  records: [],
  owner: { id: ME, name: "Jason", headline: "Owner", isFollowing: false, me: true },
});

const docs = {
  breed: "Quarter Horse",
  registry: "AQHA",
  groups: [
    {
      category: "registration",
      documents: [
        {
          key: "aqha_registration_application",
          title: "REGISTRATION APPLICATION",
          whoSigns: "The recorded owner signs.",
          notarizationRequired: false,
          submission: { methods: ["mail"], methodTypes: ["mail"], mailAddress: "AQHA, P.O. Box 200, Amarillo, TX 79168" },
          fees: [],
          feeNote: null,
          prefill: { total: 29, filled: 6, missing: ["Microchip"] },
          filing: null,
        },
      ],
    },
  ],
};

test("registration photos show 0/4, drawn markings, and the no-AI state", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" } } });
    }
    if (path === "/api/features") return route.fulfill({ json: { registryDocumentCenter: true, registryFilings: false, filingWizard: false } });
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse: horse(QH, "Jes Golden") } });
    if (path === `/api/community/horses/${NOAI}`) return route.fulfill({ json: { horse: horse(NOAI, "Plain Background") } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path.endsWith("/registry-documents")) return route.fulfill({ json: docs });
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (request.method() === "GET" && path.endsWith("/markings")) {
      return route.fulfill({ json: { status: null, markings: null, svg: null } });
    }
    if (request.method() === "POST" && path.endsWith("/markings/draw")) {
      if (path.includes(NOAI)) {
        return route.fulfill({ status: 503, json: { code: "ai_unavailable", error: "Markings drawing needs an AI key on the server. You can still type the markings and confirm them." } });
      }
      return route.fulfill({
        json: {
          status: "needs_owner_confirmation",
          markings: {
            face: ["star", "strip"],
            legs: { leftFore: "sock", rightFore: "none", leftHind: "none", rightHind: "stocking" },
            description: "Star, strip. Left fore sock. Right hind stocking.",
          },
          svg: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 338 120\" width=\"338\" height=\"120\"><rect x=\"8\" y=\"8\" width=\"322\" height=\"104\" fill=\"none\" stroke=\"#c8c2b4\"/><text x=\"16\" y=\"28\" font-size=\"14\" fill=\"#5c5346\">Front</text><ellipse cx=\"80\" cy=\"70\" rx=\"8\" ry=\"6\" fill=\"#f7f4ee\" stroke=\"#2c2416\"/></svg>",
        },
      });
    }
    if (request.method() === "PUT" && path.endsWith("/markings/confirm")) {
      return route.fulfill({
        json: {
          status: "confirmed",
          markings: {
            face: ["star", "strip"],
            legs: { leftFore: "sock", rightFore: "none", leftHind: "none", rightHind: "stocking" },
            description: "Star, strip. Left fore sock. Right hind stocking.",
          },
          svg: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 338 120\" width=\"338\" height=\"120\"><rect x=\"8\" y=\"8\" width=\"322\" height=\"104\" fill=\"none\" stroke=\"#c8c2b4\"/><text x=\"16\" y=\"28\" font-size=\"14\" fill=\"#5c5346\">Front</text><ellipse cx=\"80\" cy=\"70\" rx=\"8\" ry=\"6\" fill=\"#f7f4ee\" stroke=\"#2c2416\"/></svg>",
        },
      });
    }
    if (request.method() === "POST" && path.endsWith("/filing-photos/check")) {
      return route.fulfill({ json: { ok: true, issues: [] } });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });

  const settle = async () => {
    await page.addStyleTag({ content: "*, *::before, *::after { animation: none !important; transition: none !important; }" });
  };
  const shot = async (name: string) => {
    await settle();
    await page.locator(".dc-reg-photos").screenshot({ path: `/opt/cursor/artifacts/${name}.png` });
  };

  for (const width of [1440, 768]) {
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 900 });
    await page.goto(`/community/horses/${QH}`);
    await expect(page.getByText("0/4")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    const add = await page.locator(".dc-reg-tile .cm-btn").first().boundingBox();
    expect(add?.height ?? 0).toBeGreaterThanOrEqual(44);
  }

  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto(`/community/horses/${QH}`);
    await expect(page.getByRole("heading", { name: "Registration photos" })).toBeVisible();
    await expect(page.getByText("0/4")).toBeVisible();
    await expect(page.getByText("Clean horse, plain background, whole body in frame.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Documents" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    await shot(`reg-photos-0-${width}`);

    for (const label of ["Front", "Rear", "Left side", "Right side"]) {
      await page.getByLabel(`${label} registration photo`).setInputFiles({ name: `${label}.png`, mimeType: "image/png", buffer: PNG });
    }
    await expect(page.getByText("4/4")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Markings drawn by AI" })).toBeVisible();
    await expect(page.getByRole("img", { name: "Horse outline with drawn markings" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Star", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("group", { name: "Left fore" }).getByRole("button", { name: "Sock", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("group", { name: "Right hind" }).getByRole("button", { name: "Stocking", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("select")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Confirm", exact: true })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Confirmed" })).toHaveCount(0);
    await shot(`reg-photos-markings-${width}`);
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(page.getByRole("button", { name: "Confirmed" })).toBeVisible();

    await page.goto(`/community/horses/${NOAI}`);
    for (const label of ["Front", "Rear", "Left side", "Right side"]) {
      await page.getByLabel(`${label} registration photo`).setInputFiles({ name: `${label}.png`, mimeType: "image/png", buffer: PNG });
    }
    await expect(page.getByRole("heading", { name: "AI markings coming soon" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Markings drawn by AI" })).toHaveCount(0);
    await page.getByLabel("Markings").fill("Star and a left fore sock.");
    await expect(page.getByRole("button", { name: "Confirm", exact: true })).toBeEnabled();
    await shot(`reg-photos-no-ai-${width}`);
  }
});

test("a slow horse and a slow stallion keep a visible loading state", async ({ page }) => {
  test.setTimeout(60_000);
  const waiting: Array<() => void> = [];
  const hold = () => new Promise<void>((resolve) => waiting.push(resolve));
  const release = () => {
    for (const done of waiting.splice(0)) done();
  };
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" } } });
    }
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === `/api/community/horses/${QH}`) {
      await hold();
      return route.fulfill({ json: { horse: horse(QH, "Jes Golden") } });
    }
    if (path === `/api/public/stallions/${STALLION}`) {
      await hold();
      return route.fulfill({
        json: { stallion: { id: STALLION, name: "Panther Island", breed: "thoroughbred", foaled: 2016, status: "published", fee: null, region: "US", availability: "open", methods: ["live_cover"] } },
      });
    }
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });

  const capture = async (url: string, label: string, file: string, width: number) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 800 });
    await page.goto(url, { waitUntil: "commit" });
    await expect(page.getByText(label)).toBeVisible({ timeout: 30_000 });
    await page.screenshot({ path: `/opt/cursor/artifacts/${file}.png` });
    release();
    await expect(page.getByText(label)).toHaveCount(0, { timeout: 30_000 });
  };

  await capture(`/community/horses/${QH}`, "Loading this horse…", "horse-loading-1280", 1280);
  await capture(`/community/horses/${QH}`, "Loading this horse…", "horse-loading-390", 390);
  await capture(`/stallions/${STALLION}`, "Loading this stallion…", "stallion-loading-1280", 1280);
  await capture(`/stallions/${STALLION}`, "Loading this stallion…", "stallion-loading-390", 390);
});
