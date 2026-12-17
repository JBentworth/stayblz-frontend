import { test, expect } from "@playwright/test";

const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const horse = "c1465e6a-65d7-4775-bd0e-501e24b42ff9";

const item = {
  id: horse,
  horseName: "Ada",
  breed: "Quarter Horse",
  age: 4,
  sex: "filly",
  status: "Active",
  stable: "Barn 2",
  valueUsd: 0,
  acquiredAt: "2026-03-01",
  ownership: "client",
  clientName: "Ada Owens",
  clientUserId: null,
  photoVersion: null,
  saddlecloth: 0,
  silksColor: "#365b43",
  coatColor: "#704a32",
  maneColor: "#2f261e",
  blaze: false,
  sire: "Dash For Cash",
  dam: "Easy Date",
  trainer: {
    barnName: "Ada",
    status: "In training",
    stall: "B4",
    phone: "505-555-0100",
    email: "ada@example.test",
    feedAm: "2 lb grain",
    cogginsExpires: "2027-03-01",
    trainerNotes: "Private. Do not send.",
  },
};

test("inventory horse shows trainer identity, care, and health", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") {
      return route.fulfill({ json: { user: { id: "m", username: "m", displayName: "Racing Member", role: "member", email: "m@example.test" } } });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: stable, name: "Bishop Racing", role: "manager" }] } });
    if (path === `/api/inventory/${horse}`) {
      return route.fulfill({
        json: {
          item,
          linked: { name: "Adashuska", breed: "Quarter Horse", sex: "filly", foalYear: 2022, color: "Sorrel", sire: "Dash For Cash", dam: "Easy Date", damSire: null, registrationNumber: "6123456", registry: "AQHA", papers: "Registry papers on file", location: null, about: null },
          tracking: { status: "In training", lastWorkout: "3f in :36.2", nextRace: "Ruidoso Futurity trial", location: "Ruidoso", trainer: "" },
        },
      });
    }
    return route.fulfill({ status: 200, json: {} });
  });
  await page.goto(`/inventory/${horse}`);
  await expect(page.getByRole("heading", { name: "Adashuska" })).toBeVisible();
  await expect(page.getByText("Registry papers on file")).toBeVisible();
  await expect(page.getByText("Verified owner")).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: "/opt/cursor/artifacts/inventory-trainer-1280.png" });
  await page.getByRole("button", { name: "Care" }).click();
  await expect(page.getByText("2 lb grain")).toBeVisible();
  await page.screenshot({ path: "/opt/cursor/artifacts/inventory-care-1280.png" });
  await page.getByRole("button", { name: "Health" }).click();
  await expect(page.getByText("2027-03-01")).toBeVisible();
  await page.screenshot({ path: "/opt/cursor/artifacts/inventory-health-1280.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Identity" }).click();
  await page.getByRole("heading", { name: "Identity" }).evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.screenshot({ path: "/opt/cursor/artifacts/inventory-trainer-390.png" });
  await page.getByRole("button", { name: "Care" }).click();
  await page.getByRole("heading", { name: "Care" }).evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: "/opt/cursor/artifacts/inventory-care-390.png" });
  await page.getByRole("button", { name: "Health" }).click();
  await page.getByRole("heading", { name: "Health" }).evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect(page.getByText("2027-03-01")).toBeVisible();
  await page.screenshot({ path: "/opt/cursor/artifacts/inventory-health-390.png" });
});
