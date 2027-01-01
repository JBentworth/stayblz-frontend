import { expect, test, type Page } from "@playwright/test";

const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "owner",
  displayName: "Owner User",
  role: "member",
  profile: { firstName: "Owner", lastName: "User" },
};

async function mock(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/horses") {
      return json({
        horses: [
          {
            id: "bugs",
            name: "Bugs Money",
            breed: "Thoroughbred",
            age: 4,
            location: "",
            trainer: "",
            jockey: "",
            form: "",
            lastWorkout: "",
            nextRace: null,
            status: "Resting",
            condition: 0,
            saddlecloth: 1,
            silksColor: "#365b43",
            sire: "Favorite Cartel",
            dam: "Santa Monica MV",
            damSire: "Quarter Horse Sire Name",
          },
          {
            id: "rag",
            name: "Rag Time Lady",
            breed: "Thoroughbred",
            age: 4,
            location: "",
            trainer: "",
            jockey: "",
            form: "",
            lastWorkout: "",
            nextRace: null,
            status: "Resting",
            condition: 0,
            saddlecloth: 2,
            silksColor: "#365b43",
            sire: "Hes Relentless",
            dam: "A Snowy Cartel",
            damSire: "Favorite Cartel",
          },
        ],
      });
    }
    if (path === "/api/inventory") return json({ items: [] });
    if (path === "/api/my-racing/race-watch") return json({ horses: [], building: false, updatedAt: null });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    return json({});
  });
}

test("tracker stays inside a 390px phone with no sideways scroll", async ({ page }) => {
  await mock(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tracker");
  await expect(page.getByRole("heading", { name: "Horse Tracker" })).toBeVisible();
  await expect(page.getByText("Rag Time Lady", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Update Rag Time Lady" })).toBeVisible();
  const size = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(size.scrollWidth).toBeLessThanOrEqual(size.clientWidth);
});
