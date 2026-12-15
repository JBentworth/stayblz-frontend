import { expect, test } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "badf9f51-f27f-4b6b-8fd1-b719c5d1aabe";
const ADDRESS = "reg-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa@stayblz-app.com";

const horse = {
  id: HORSE,
  ownerId: ME,
  name: "Truge",
  breed: "Thoroughbred",
  sex: "mare",
  foaledYear: 2021,
  color: "Bay",
  sire: "Dialed In",
  dam: "Reggae Queen",
  status: "breeding",
  trainer: "",
  location: "Kentucky",
  description: "",
  owned: false,
  registryDocumented: false,
  breedConfirmed: false,
  breedConfirmationNeeded: true,
  breedConfirmStatus: null,
  mine: true,
  role: "lead",
  visibility: "members",
  coverImageId: null,
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
  createdAt: "2026-04-01T00:00:00.000Z",
  updatedAt: "2026-04-01T00:00:00.000Z",
  images: [],
  records: [],
  owner: { id: ME, name: "Demo Owner", headline: "Owner", isFollowing: false, me: true },
  disclaimer: "Stayblz does not establish legal ownership.",
};

const form = {
  key: "jc_transfer",
  title: "Transfer of Ownership Form",
  category: "transfer",
  fillable: true,
  whoSigns: "The owner signs.",
  fees: [],
  feeNote: null,
  rush: null,
  prefill: { total: 4, filled: 0, missing: [] },
  filing: null,
  submission: { methods: [{ type: "mail", address: "The Jockey Club" }], methodTypes: ["mail"], mailAddress: "The Jockey Club" },
};

async function tall(locator: import("@playwright/test").Locator) {
  const box = await locator.boundingBox();
  expect(Math.round(box?.height ?? 0)).toBeGreaterThanOrEqual(44);
}

test("phone care targets, the forward address, and tab-bar clearance", async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: ME, username: "demo", displayName: "Demo Owner", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") {
      return route.fulfill({ json: { ownershipStates: true, transfers: true, breedConfirmation: true, filingWizard: true, registryDocumentCenter: true, registryFilings: true, workoutVideos: true } });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({ json: { settings: { enabled: true, promptedAt: "2026-12-01T00:00:00.000Z", devices: 1 }, categories: [], push: { available: false } } });
    }
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/horses/${HORSE}/care`) {
      return route.fulfill({ json: { role: "lead", access: "owner", canWrite: true, canTransfer: false, canSend: false, canClaim: true, horse: { id: HORSE, name: "Truge", breed: "Thoroughbred" } } });
    }
    if (path.includes("/registry-documents")) {
      return route.fulfill({ json: { breed: "Thoroughbred", registry: "JC", groups: [{ category: "transfer", documents: [form] }] } });
    }
    if (path.includes("/registry-inbox")) return route.fulfill({ json: { address: ADDRESS } });
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path.includes("/workouts")) return route.fulfill({ json: { workouts: [] } });
    if (path.includes("/records")) return route.fulfill({ json: { records: [] } });
    if (path.includes("/papers")) return route.fulfill({ json: { papers: [] } });
    if (path.endsWith("/providers")) return route.fulfill({ json: { providers: [] } });
    if (path.endsWith("/activity")) return route.fulfill({ json: { activity: [] } });
    return route.fulfill({ json: {} });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${HORSE}`);
  const head = page.locator(".jc-address-text .is-head");
  const tail = page.locator(".jc-address-text .is-tail");
  await expect(head).toHaveText("reg-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
  await expect(tail).toHaveText("@stayblz-app.com");
  const lines = await page.locator(".jc-address-text").evaluate((node) => {
    const local = node.querySelector(".is-head")!.getBoundingClientRect();
    const domain = node.querySelector(".is-tail")!.getBoundingClientRect();
    const style = getComputedStyle(node.querySelector(".is-head")!);
    return {
      wrapped: domain.top > local.bottom - 2,
      ellipsis: style.textOverflow,
      clipped: (node.querySelector(".is-head") as HTMLElement).scrollWidth - (node.querySelector(".is-head") as HTMLElement).clientWidth,
    };
  });
  expect(lines.wrapped).toBe(true);
  expect(lines.ellipsis).not.toBe("ellipsis");
  expect(lines.clipped).toBeLessThanOrEqual(1);
  await tall(page.locator(".jc-copy"));

  const chip = page.getByRole("link", { name: "Stayblz Care · Transfer" });
  const card = page.locator(".jc-mail");
  const edges = await Promise.all([chip.boundingBox(), card.boundingBox()]);
  expect(Math.abs((edges[0]?.x ?? 0) - (edges[1]?.x ?? 99))).toBeLessThanOrEqual(2);

  await tall(page.getByRole("link", { name: "Documents", exact: true }));
  const papers = page.locator("#papers");
  await tall(papers.getByRole("button", { name: "Microchip / ID" }));
  await tall(papers.getByRole("button", { name: "Coggins test" }));
  await tall(papers.getByRole("button", { name: "Health certificate" }));
  await tall(papers.getByRole("button", { name: "Registration papers" }));
  await tall(page.locator(".jc-mail").getByRole("button", { name: "Send" }));
  await tall(page.getByRole("button", { name: "Link to a racing horse" }));
  await tall(page.getByRole("button", { name: /Confirm the breed/ }));
  await tall(page.getByRole("link", { name: /Listed by/ }));
  await tall(page.getByRole("link", { name: "All workouts" }));
  await tall(page.getByRole("link", { name: "Add a race" }));
  await tall(page.locator(".cm-seg").getByRole("tab", { name: "Documents" }));

  await page.goto(`/account/horses/${HORSE}/care?panel=transfer`);
  const upload = page.getByRole("link", { name: "Upload registry papers" });
  await upload.scrollIntoViewIfNeeded();
  await tall(upload);
  await tall(page.getByRole("link", { name: "Interactive Registration" }));
  const clear = await page.evaluate(() => {
    const link = [...document.querySelectorAll("a")].find((node) => node.textContent?.includes("Upload registry papers"));
    const tab = document.querySelector(".gx-tabbar");
    if (!link || !tab) return null;
    return { link: link.getBoundingClientRect().bottom, tab: tab.getBoundingClientRect().top };
  });
  expect(clear).not.toBeNull();
  expect(clear!.link).toBeLessThanOrEqual(clear!.tab + 1);

  await page.goto(`/account/horses/${HORSE}/care?panel=claim`);
  await tall(page.getByLabel("Name on the document"));
  await tall(page.getByLabel("Registration number"));

  await page.goto(`/account/horses/${HORSE}/care?panel=records`);
  await page.getByRole("button", { name: "Shoeing" }).click();
  await tall(page.getByLabel("Shoe type"));
  await tall(page.getByLabel("Notes"));
});
