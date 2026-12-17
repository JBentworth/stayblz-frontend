import { expect, test } from "@playwright/test";
import { breedBadges, matchesBreed, sortForHorse } from "../src/nominations/breeds";

const member = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  username: "owner",
  displayName: "Example Owner",
  role: "member",
  platformRole: "member",
  emailVerified: true,
  profile: { firstName: "Example", lastName: "Owner" },
  preferences: { updatesSeenAt: "2099-01-01T00:00:00.000Z", updatesPopup: false },
};

const tracks = [
  { id: "keeneland", name: "Keeneland", city: "Lexington", state: "KY", breeds: ["thoroughbred"], surfaces: ["dirt"] },
  { id: "ruidoso-downs", name: "Ruidoso Downs", city: "Ruidoso", state: "NM", breeds: ["quarter_horse"], surfaces: ["dirt"] },
  { id: "los-alamitos", name: "Los Alamitos", city: "Cypress", state: "CA", breeds: ["thoroughbred", "quarter_horse"], surfaces: ["dirt"] },
  { id: "will-rogers-downs", name: "Will Rogers Downs", city: "Claremore", state: "OK", breeds: ["thoroughbred", "quarter_horse", "paint", "appaloosa"], surfaces: ["dirt"] },
];

test("breed badges and the filter keep mixed tracks with each single breed", () => {
  expect(breedBadges(["thoroughbred"]).map((badge) => badge.label)).toEqual(["TB"]);
  expect(breedBadges(["quarter_horse"]).map((badge) => badge.label)).toEqual(["QH"]);
  expect(breedBadges(["thoroughbred", "quarter_horse", "paint"]).map((badge) => badge.label)).toEqual(["TB + QH", "Paint"]);
  expect(matchesBreed(["thoroughbred", "quarter_horse"], "thoroughbred")).toBe(true);
  expect(matchesBreed(["thoroughbred", "quarter_horse"], "quarter_horse")).toBe(true);
  expect(matchesBreed(["thoroughbred", "quarter_horse"], "both")).toBe(true);
  expect(matchesBreed(["thoroughbred"], "both")).toBe(false);
  expect(matchesBreed(["quarter_horse"], "thoroughbred")).toBe(false);
  const sorted = sortForHorse(
    [
      { id: "a", breeds: ["thoroughbred"] },
      { id: "b", breeds: ["quarter_horse"] },
      { id: "c", breeds: ["thoroughbred", "quarter_horse"] },
    ],
    "quarter_horse",
  );
  expect(sorted.map((track) => track.id)).toEqual(["b", "c", "a"]);
});

test("the tracks tab filters to a breed and keeps mixed tracks", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true, nominationsHub: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0 });
    if (path === "/api/nominations/my-schedule") return json({ schedule: [] });
    if (path === "/api/nominations/tracks") return json({ tracks });
    return json({});
  });
  await page.goto("/nominations?tab=tracks&horse=02cb2eb3-4d08-4667-829e-3e1d594ca5c7&breed=quarter_horse");
  await expect(page.getByText("TB + QH").first()).toBeVisible();
  await expect(page.getByText("QH", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Paint").first()).toBeVisible();
  await page.getByRole("button", { name: "QH", exact: true }).click();
  await expect(page.getByRole("link", { name: /Keeneland/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Ruidoso Downs/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Los Alamitos/ })).toBeVisible();
  await page.getByRole("button", { name: "TB + QH", exact: true }).click();
  await expect(page.getByRole("link", { name: /Ruidoso Downs/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Los Alamitos/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Will Rogers Downs/ })).toBeVisible();
});
