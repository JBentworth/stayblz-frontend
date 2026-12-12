import { expect, test } from "@playwright/test";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
const STALLION = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const mares = [
  { id: "m1", name: "April Rain", breed: "Quarter Horse", foaled: 2018, photo: "/api/community/media/horse/april", sire: "Khozan", dam: "", damSire: "", pedigree: { s: "Khozan" }, tests: { WFFS: 1 } },
  { id: "m2", name: "Bay Ribbon", breed: "Thoroughbred", foaled: 2015, photo: null, sire: "Into Mischief", dam: "Quiet Harbor", damSire: "Storm Cat", pedigree: { s: "Into Mischief", d: "Quiet Harbor", ds: "Storm Cat" }, tests: null },
  { id: "m3", name: "Dusty Lane", breed: "Quarter Horse", foaled: 2019, photo: null, sire: "", dam: "", damSire: "", pedigree: null, tests: null },
  { id: "m4", name: "Copper Penny", breed: "Quarter Horse", foaled: 2020, photo: null, sire: "Dash For Cash", dam: "Penny Lane", damSire: "", pedigree: { s: "Dash For Cash", d: "Penny Lane" }, tests: null },
];

test("mating check lists the owner's mares and warns on a cross-breed", async ({ page }) => {
  const writes: string[] = [];
  await page.addInitScript(() => {
    for (const key of Object.keys(localStorage)) {
      if (key.includes("stallions.mating-mare")) localStorage.removeItem(key);
    }
    localStorage.setItem("stayblz.theme", "light");
  });
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== "GET" && request.method() !== "HEAD") writes.push(`${request.method()} ${path}`);
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "member", username: "jason", displayName: "Jason", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { matingMareInventory: true } });
    if (path === "/api/my-horses/mares") return route.fulfill({ json: { mares } });
    if (path === "/api/stallions/mares") return route.fulfill({ json: { mares: [] } });
    if (path === `/api/public/stallions/${STALLION}`) {
      return route.fulfill({
        json: {
          stallion: {
            id: STALLION,
            name: "Ledger Line",
            breed: "thoroughbred",
            foaled: 2017,
            fee: 750000,
            feeCurrency: "USD",
            feeTerms: "live_foal",
            region: "US-KY",
            availability: "open",
            methods: ["live_cover"],
            inquiriesOpen: true,
            status: "published",
          },
        },
      });
    }
    if (path === "/api/community/media/horse/april") return route.fulfill({ status: 200, contentType: "image/png", body: PNG });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });

  const settle = async () => {
    await page.addStyleTag({ content: "*, *::before, *::after { animation: none !important; transition: none !important; opacity: 1 !important; }" });
  };

  for (const size of [
    { width: 1280, height: 800, tag: "desktop" },
    { width: 390, height: 844, tag: "mobile" },
  ]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto(`/stallions/mating?stallion=${STALLION}`);
    await expect(page.getByRole("heading", { name: "2. Your mare" })).toBeVisible();
    await expect(page.getByText("4 mares")).toBeVisible();
    await page.getByRole("button", { name: "Choose a mare" }).click();
    await expect(page.getByRole("button", { name: "QH", exact: true })).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("button", { name: "TB", exact: true })).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("button", { name: "All", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("option", { name: /April Rain/ })).toBeVisible();
    await expect(page.getByRole("option", { name: /Bay Ribbon/ })).toBeVisible();
    await page.getByRole("button", { name: "QH", exact: true }).click();
    await expect(page.getByRole("option", { name: /Bay Ribbon/ })).toHaveCount(0);
    await expect(page.getByRole("option", { name: /April Rain/ })).toBeVisible();
    await page.getByRole("button", { name: "All", exact: true }).click();
    await expect(page.getByRole("option", { name: /Bay Ribbon/ })).toBeVisible();
    await expect(page.getByRole("option", { name: /Type in another mare/ })).toBeVisible();
    await page.locator(".st-mare-picker").evaluate((node) => node.scrollIntoView({ block: "start" }));
    await settle();
    await page.screenshot({ path: `/opt/cursor/artifacts/mating-mares-open-${size.tag}.png` });

    await page.getByRole("option", { name: /April Rain/ }).click();
    await expect(page.getByLabel("Mare's name")).toHaveValue("April Rain");
    await expect(page.getByLabel("Her sire")).toHaveValue("Khozan");
    await expect(page.getByRole("button", { name: "Fill in from Stayblz" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Check another mare" })).toBeVisible();
    const note = page.getByRole("status").filter({ hasText: "The Jockey Club won't register this foal" });
    await expect(note).toBeVisible();
    await expect(note.getByRole("link", { name: "Appendix rules" })).toHaveAttribute("href", "https://www.aqha.com");
    await page.getByRole("heading", { name: "2. Your mare" }).evaluate((node) => node.scrollIntoView({ block: "start" }));
    await settle();
    await page.screenshot({ path: `/opt/cursor/artifacts/mating-mares-selected-${size.tag}.png` });
  }

  expect(writes.filter((line) => line.includes("/api/community/horses") || line.includes("/api/my-horses"))).toEqual([]);
});
