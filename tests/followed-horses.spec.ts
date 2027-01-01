import { expect, test, type Page } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const OWNED = "22222222-2222-4222-8222-222222222222";
const CHIRINGO = "83f5985a-758d-48ce-87a9-3cf5965f0dea";

function owned() {
  return {
    id: OWNED,
    ownerId: ME,
    name: "Harbor Light",
    breed: "Thoroughbred",
    sex: "mare",
    foaledYear: 2020,
    color: "Bay",
    sire: "North Ledger",
    dam: "Quiet Ribbon",
    status: "racing",
    trainer: "",
    location: "",
    description: "",
    visibility: "members",
    coverImageId: null,
    imageCount: 0,
    stats: { starts: 4, wins: 1, places: 1, shows: 0, earningsCents: 120000, lastRace: null },
    mine: true,
    role: "lead",
    source: "owner",
  };
}

function followed(extra: Record<string, unknown> = {}) {
  return {
    id: CHIRINGO,
    ownerId: ME,
    name: "Chiringo",
    breed: "Thoroughbred",
    sex: "gelding",
    foaledYear: 2018,
    color: "Bay",
    sire: "",
    dam: "",
    status: "racing",
    trainer: "",
    location: "",
    description: "",
    coverImageId: null,
    imageCount: 0,
    stats: { starts: 12, wins: 3, places: 2, shows: 1, earningsCents: 0, lastRace: null },
    mine: true,
    role: "lead",
    source: "formfav",
    virtual: true,
    virtualHorseId: CHIRINGO,
    ...extra,
  };
}

async function mock(page: Page, follow: Record<string, unknown> = {}) {
  const careerCalls: string[] = [];
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return json({ user: { id: ME, username: "jason", displayName: "Jason", role: "member" }, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({ horseCareerSummary: true, horsePapersCard1230: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/community/me") {
      return json({
        settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true },
        person: { id: ME, name: "Jason", headline: "", me: true, horses: 1, starts: 4, wins: 1, earningsCents: 120000, followers: 0, followingCount: 0, posts: 0, isFollowing: false, followsYou: false, inventoryOpen: true },
      });
    }
    if (path === `/api/community/people/${ME}/horses`) {
      return json({ horses: [owned(), followed(follow)], restricted: false });
    }
    if (path.endsWith("/career-summary")) {
      careerCalls.push(path);
      if (path.includes(CHIRINGO)) return json({ error: "Not found" }, 404);
      return json({ careerSummary: { status: "found", starts: 4, wins: 1, seconds: 1, thirds: 0, earningsCents: 120000 } });
    }
    if (path === `/api/community/horses/${CHIRINGO}`) return json({ error: "Not found" }, 404);
    if (path === `/api/public/horses/${CHIRINGO}/share`) {
      return json({ id: CHIRINGO, name: "Chiringo", breed: "Thoroughbred", sex: "gelding" });
    }
    if (path === "/api/horse-handoffs") return json({ handoffs: [] });
    if (path === "/api/community/horse-invites") return json({ invites: [] });
    if (path.startsWith("/api/nominations")) return json({ items: [], deadlines: [] });
    if (route.request().method() === "GET") return json({});
    return json({ error: "Not found" }, 404);
  });
  return careerCalls;
}

test("My horses keeps a followed race-data horse in Following and opens its public page", async ({ page }) => {
  const careerCalls = await mock(page);
  const failures: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") failures.push(message.text());
  });
  await page.goto("/account/horses");
  await expect(page.getByRole("heading", { name: "Harbor Light" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Following" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Chiringo" })).toBeVisible();
  await expect(page.getByText("Following", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit Chiringo" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Upload papers for Chiringo" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit Harbor Light" })).toBeVisible();
  const chiringo = page.getByRole("link", { name: "Open Chiringo's profile" });
  await expect(chiringo).toHaveAttribute("href", `/h/${CHIRINGO}`);
  expect(careerCalls.some((path) => path.includes(CHIRINGO))).toBe(false);
  await chiringo.click();
  await expect(page).toHaveURL(new RegExp(`/h/${CHIRINGO}`));
  await expect(page.getByText("This horse isn't available.")).toHaveCount(0);
  expect(failures.filter((text) => /404|career-summary/i.test(text))).toEqual([]);
});

test("a followed card uses profilePath when the list sends one", async ({ page }) => {
  await mock(page, { following: true, mine: false, role: null, profilePath: "/h/gallops%7CChiringo" });
  await page.goto("/account/horses");
  await expect(page.getByRole("link", { name: "Open Chiringo's profile" })).toHaveAttribute("href", "/h/gallops%7CChiringo");
});
