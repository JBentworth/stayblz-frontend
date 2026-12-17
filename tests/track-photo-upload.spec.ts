import { existsSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { photoSrc } from "../src/nominations/HubPhoto";

const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function track(credit: string | null) {
  return {
    id: "churchill-downs",
    name: "Churchill Downs",
    city: "Louisville",
    state: "KY",
    surfaces: ["dirt"],
    photo: {
      type: "file" as const,
      url: "/nominations/tracks/churchill-downs.webp",
      credit,
      creditUrl: credit ? "https://www.churchilldowns.com/" : null,
      licence: null,
      takedown: false,
    },
    photoOverride: !!credit,
    nextRaceDays: [],
    website: "https://www.churchilldowns.com/",
    racingOffice: null,
    horsemen: null,
    conditionBook: null,
    stallApplication: null,
    stakes: null,
    association: null,
    bookkeeper: null,
    phone: null,
    sources: { city: null, state: null, surfaces: null },
    upcomingStakes: [],
    lastVerified: null,
    contacts: [],
  };
}

async function install(page: Page, options: { admin: boolean; flag: boolean; credit: string | null }) {
  const row = track(options.credit);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") {
      return json({
        user: {
          id: USER,
          username: "owner",
          displayName: options.admin ? "Jason" : "Example Owner",
          role: options.admin ? "admin" : "member",
          emailVerified: true,
          profile: { firstName: "Example" },
          preferences: { updatesSeenAt: "2099-01-01T00:00:00.000Z", updatesPopup: false },
        },
        passSeconds: 3600,
      });
    }
    if (path === "/api/features") {
      return json({ nominationsCalendar: true, nominationsHub: true, trackPhotoUpload: options.flag });
    }
    if (path === "/api/nominations/tracks/churchill-downs") return json({ track: row });
    if (path === "/api/nominations/my-schedule") return json({ items: [] });
    if (path === "/api/nominations/reminders") return json({ prefs: { enabled: true, daysBefore: [14, 7, 1] } });
    if (path.startsWith("/api/messages/unread")) return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/workspaces") return json({ stables: [] });
    return json({});
  });
}

test("an override photo stays on this site, where img-src already allows it", () => {
  expect(photoSrc("/api/nominations/tracks/churchill-downs/photo")).toBe("/api/nominations/tracks/churchill-downs/photo");
});

test("members and a flag that is off never see Change photo", async ({ page }) => {
  await install(page, { admin: false, flag: true, credit: "Jason Berry" });
  await page.goto("/nominations/tracks/churchill-downs");
  await expect(page.getByRole("heading", { name: "Churchill Downs" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Change photo" })).toHaveCount(0);

  await page.unroute("**/api/**");
  await install(page, { admin: true, flag: false, credit: "Jason Berry" });
  await page.goto("/nominations/tracks/churchill-downs");
  await expect(page.getByRole("heading", { name: "Churchill Downs" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Change photo" })).toHaveCount(0);
});

test("the info mark shows only when a credit is set", async ({ page }) => {
  await install(page, { admin: true, flag: true, credit: null });
  await page.goto("/nominations/tracks/churchill-downs");
  await expect(page.getByRole("heading", { name: "Churchill Downs" })).toBeVisible();
  await expect(page.locator(".nom-credit-btn")).toHaveCount(0);

  await page.unroute("**/api/**");
  await install(page, { admin: true, flag: true, credit: "Jason Berry" });
  await page.goto("/nominations/tracks/churchill-downs");
  await expect(page.getByRole("button", { name: "Jason Berry" })).toBeVisible();
});

test("an admin opens the change photo sheet", async ({ page }) => {
  await install(page, { admin: true, flag: true, credit: "Jason Berry" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations/tracks/churchill-downs");
  await page.getByRole("button", { name: "Change photo" }).click();
  const sheet = page.getByRole("dialog", { name: "Change photo" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText("Choose image")).toBeVisible();
  await expect(sheet.getByLabel("Credit")).toBeVisible();
  await expect(sheet.getByLabel("Source link")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Remove override" })).toBeVisible();
  const save = sheet.getByRole("button", { name: "Save photo" });
  await expect(save).toBeDisabled();
  const box = await save.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  const choose = await sheet.locator(".nom-photo-file").boundingBox();
  expect(choose?.height ?? 0).toBeGreaterThanOrEqual(44);
  if (existsSync("/opt/cursor/artifacts")) {
    await page.screenshot({ path: "/opt/cursor/artifacts/track-photo-upload-390.png" });
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(sheet).toBeVisible();
    await page.screenshot({ path: "/opt/cursor/artifacts/track-photo-upload-1280.png" });
  }
});
