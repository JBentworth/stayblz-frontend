import { expect, test } from "@playwright/test";

const STALLION = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const mares = [
  { id: "m1", name: "April Rain", breed: "Thoroughbred", foaled: 2018, photo: null, sire: "Khozan", dam: "Quiet Harbor", damSire: "Storm Cat", pedigree: { s: "Khozan", d: "Quiet Harbor", ds: "Storm Cat" }, tests: null },
  { id: "m2", name: "Bay Ribbon", breed: "Thoroughbred", foaled: 2015, photo: null, sire: "Into Mischief", dam: "Quiet Line", damSire: "Storm Cat", pedigree: { s: "Into Mischief", d: "Quiet Line", ds: "Storm Cat" }, tests: null },
  { id: "m1", name: "April Rain", breed: "Thoroughbred", foaled: 2018, photo: null, sire: "Khozan", dam: "Quiet Harbor", damSire: "Storm Cat", pedigree: { s: "Khozan", d: "Quiet Harbor", ds: "Storm Cat" }, tests: null },
  { id: "long", name: "Aintnoloveinoaklahoma", breed: "Thoroughbred", foaled: 2014, photo: null, sire: "Oak Sire", dam: "Love Dam", damSire: "Harbor", pedigree: { s: "Oak Sire", d: "Love Dam", ds: "Harbor" }, tests: null },
  { id: "m3", name: "Perfect Practice", breed: "Quarter Horse", foaled: 2016, photo: null, sire: "Dash For Cash", dam: "Penny Lane", damSire: "Easy Jet", pedigree: { s: "Dash For Cash", d: "Penny Lane", ds: "Easy Jet" }, tests: null },
  { id: "m4", name: "Dusty Lane", breed: "Quarter Horse", foaled: 2019, photo: null, sire: "Gold", dam: "Lane", damSire: "", pedigree: { s: "Gold", d: "Lane" }, tests: null },
];

const stallion = {
  id: STALLION,
  name: "Ledger Line",
  breed: "thoroughbred",
  foaled: 2017,
  color: "Bay",
  fee: 750000,
  feeCurrency: "USD",
  feeTerms: "live_foal",
  bookingFee: null,
  region: "US-KY",
  availability: "open",
  methods: ["live_cover"],
  inquiriesOpen: true,
  status: "published",
  description: "A sound horse.",
  pedigree: { s: "Northern Ledger", d: "Quiet Line" },
  raceRecord: { starts: 4, wins: 2, places: 1, shows: 0, earnings: 100000, currency: "USD" },
  media: [],
  genetics: {},
  highlights: [],
  documents: [],
  offspring: null,
  fertilityRate: null,
  saves: 3,
  saved: false,
  mine: false,
  ownerName: "Olive Owner",
};

const report = {
  stallion: { id: STALLION, name: "Ledger Line", breed: "thoroughbred" },
  mare: { name: "April Rain", breed: "thoroughbred", pedigree: { s: "Khozan", d: "Quiet Harbor", ds: "Storm Cat" } },
  foal: { s: "Ledger Line", d: "April Rain", ds: "Storm Cat" },
  shared: [],
  inbreeding: { percent: 0, named: 0, possible: 30 },
  genetics: [],
  crosses: { exact: null, sireLine: null, sireLineName: "", asDamSire: null, mareSire: "Khozan" },
  notes: [],
};

test("the mating picker dedupes, fills pedigree, and the stallion page leads with a clear button", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "member", username: "jason", displayName: "Jason", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { matingMareInventory: true } });
    if (path === "/api/my-horses/mares") return route.fulfill({ json: { mares } });
    if (path === "/api/stallions/mares") {
      return route.fulfill({
        json: {
          mares: [{ id: "saved-pp", name: "Perfect Practice", breed: "quarter_horse", foaled: 2016, pedigree: {}, genetics: {} }],
        },
      });
    }
    if (path === `/api/public/stallions/${STALLION}`) {
      return route.fulfill({
        json: {
          stallion,
        },
      });
    }
    if (path === `/api/public/stallions/${STALLION}/mating`) return route.fulfill({ json: { report } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });

  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("404")) problems.push(message.text());
  });

  const settle = async () => {
    await page.addStyleTag({ content: "*, *::before, *::after { animation: none !important; transition: none !important; }" });
  };
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/stallions/${STALLION}`);
  await page.waitForTimeout(500);
  if (await page.getByRole("heading", { name: "Something went wrong" }).count()) {
    throw new Error(`page crashed\n${problems.join("\n") || "(no console error)"}`);
  }
  const entry = page.getByRole("link", { name: "Check a mating with your mare" });
  await expect(entry).toBeVisible();
  await entry.evaluate((node) => node.scrollIntoView({ block: "center" }));
  await settle();
  await page.screenshot({ path: "/opt/cursor/artifacts/mating-entry-1440.png" });
  expect(await overflow()).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 390, height: 844 });
  await entry.evaluate((node) => node.scrollIntoView({ block: "center" }));
  await settle();
  await page.screenshot({ path: "/opt/cursor/artifacts/mating-entry-390.png" });
  expect(await overflow()).toBeLessThanOrEqual(1);
  expect(await entry.evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);

  const sizes = [
    { width: 1440, height: 900, tag: "1440" },
    { width: 1280, height: 800, tag: "1280" },
    { width: 768, height: 1024, tag: "768" },
    { width: 390, height: 844, tag: "390" },
  ];
  for (const size of sizes) {
    await page.setViewportSize(size);
    await page.goto(`/stallions/mating?stallion=${STALLION}`);
    await expect(page.getByText("5 mares")).toBeVisible();
    await page.getByRole("button", { name: "Choose a mare" }).click();
    await expect(page.getByText("Thoroughbred mares")).toBeVisible();
    await expect(page.getByRole("option", { name: /Aintnoloveinoaklahoma/ })).toBeVisible();
    const panel = page.locator(".st-mare-panel");
    if (size.width <= 900) {
      await expect(panel).toHaveCSS("position", "fixed");
      await expect(page.getByRole("heading", { name: "Choose your mare" })).toBeVisible();
      expect(await page.getByRole("button", { name: "Close", exact: true }).evaluate((node) => node.getBoundingClientRect().width)).toBeGreaterThanOrEqual(44);
    }
    else await expect(panel).toHaveCSS("max-height", "360px");
    const option = page.getByRole("option", { name: /April Rain/ });
    expect(await option.evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    expect(await overflow()).toBeLessThanOrEqual(1);
    await settle();
    await page.screenshot({ path: `/opt/cursor/artifacts/mating-picker-${size.tag}.png` });
  }

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("option", { name: /April Rain/ }).click();
  await expect(page.getByRole("textbox", { name: "Her sire", exact: true })).toHaveValue("Khozan");
  await expect(page.getByRole("textbox", { name: "Her dam", exact: true })).toHaveValue("Quiet Harbor");
  await expect(page.getByRole("textbox", { name: "Her dam's sire", exact: true })).toHaveValue("Storm Cat");
  await page.getByRole("button", { name: "Change" }).click();
  await expect(page.getByLabel("Search mares")).toBeFocused();
  await expect(page.getByRole("option", { name: /Perfect Practice/ })).toHaveCount(1);
  await page.getByRole("option", { name: /April Rain/ }).click();
  await page.getByRole("button", { name: "Check this mating" }).click();
  await expect(page.getByText("Inbreeding (Wright's coefficient)")).toBeVisible();
  expect(problems).toEqual([]);
});
