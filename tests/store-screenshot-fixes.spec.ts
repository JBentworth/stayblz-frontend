import { test, expect, type Page } from "@playwright/test";

const ID = "39498f7f-32a6-4745-83fc-a484432cda20";

async function signedOut(page: Page) {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session")
      return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
    if (path === "/api/features") return route.fulfill({ json: { googleSignIn: true, passkeys: true } });
    if (path === "/api/auth/google/config") return route.fulfill({ json: { clientId: "test-client" } });
    if (path === "/api/public/stallions" && route.request().method() === "GET")
      return route.fulfill({
        json: {
          stallions: [
            {
              id: ID,
              name: "Avant Glory",
              breed: "thoroughbred",
              foaled: 2019,
              color: "Dark bay or brown",
              heightIn: 65,
              country: "US",
              sire: "Kohzan",
              dam: "She's Got The Look",
              damSire: "",
              farm: "Supreme Q Racing",
              location: "Cedar Fort Utah",
              region: "US",
              seasonYear: 2026,
              fee: 250000,
              feeCurrency: "USD",
              feeTerms: "live_foal",
              availability: "open",
              methods: ["live_cover"],
              firstSeason: 2022,
              ownerName: "Jason Berry",
              raceRecord: {},
              featured: false,
              saves: 0,
              saved: false,
              mine: false,
              status: "published",
              cover: null,
              photoCount: 0,
              videoCount: 0,
              publishedAt: "2026-11-20T12:00:00Z",
              updatedAt: "2026-11-21T12:00:00Z",
              runners: 0,
            },
          ],
          total: 1,
        },
      });
    if (path === `/api/public/stallions/${ID}`)
      return route.fulfill({
        json: {
          stallion: {
            id: ID,
            name: "Avant Glory",
            breed: "thoroughbred",
            foaled: 2019,
            color: "Dark bay or brown",
            heightIn: 65,
            country: "US",
            sire: "Kohzan",
            dam: "She's Got The Look",
            damSire: "",
            farm: "Supreme Q Racing",
            location: "Cedar Fort Utah",
            region: "US",
            seasonYear: 2026,
            fee: 250000,
            feeCurrency: "USD",
            feeTerms: "live_foal",
            availability: "open",
            methods: ["live_cover"],
            firstSeason: 2022,
            ownerName: "Jason Berry",
            raceRecord: {},
            featured: false,
            saves: 0,
            saved: false,
            mine: false,
            status: "published",
            cover: null,
            photoCount: 0,
            videoCount: 0,
            publishedAt: "2026-11-20T12:00:00Z",
            updatedAt: "2026-11-21T12:00:00Z",
            runners: 0,
            registry: "The Jockey Club",
            registration: "",
            feeNote: "",
            bookingFee: null,
            shippingNote: "",
            programs: "",
            pedigree: { s: "Kohzan", d: "She's Got The Look", ss: "", sd: "", ds: "", dd: "" },
            highlights: [],
            genetics: {},
            fertilityRate: null,
            fertilityNote: "",
            description: "",
            inquiriesOpen: true,
            racingHorseId: null,
            racing: null,
            hiddenReason: "",
            media: [],
            documents: [],
            offspring: null,
            owner: null,
            listedBy: "owner",
            farmContact: {
              id: "701523f0-5960-4210-b5f2-d3c4f71c9cb1",
              name: "Supreme Q Racing",
              email: "",
              phone: "",
              website: "",
              location: "Utah",
              region: "US",
              claimed: true,
            },
          },
        },
      });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

function borderWidth(value: string) {
  return Number.parseFloat(value) || 0;
}

test("login, signup, and join show glass field and button outlines on a direct visit", async ({ page }) => {
  await signedOut(page);
  for (const path of ["/login", "/signup", "/join"]) {
    await page.goto(path);
    const email = page.getByRole("textbox", { name: path === "/login" ? "Email" : "Email address" });
    await expect(email).toBeVisible();
    const styles = await email.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { border: cs.borderTopWidth, bg: cs.backgroundColor };
    });
    expect(borderWidth(styles.border)).toBeGreaterThan(0);
    expect(styles.bg).not.toBe("rgba(0, 0, 0, 0)");
    const google = page.getByText("Continue with Google");
    if (await google.count()) {
      const googleBorder = await google.evaluate((el) => getComputedStyle(el.closest("div,button") ?? el).borderTopWidth);
      expect(borderWidth(googleBorder)).toBeGreaterThan(0);
    }
    const submit = page.getByRole("button", { name: path === "/login" ? "Log in" : "Create account" });
    const fill = await submit.evaluate((el) => getComputedStyle(el).backgroundImage);
    expect(fill).not.toBe("none");
  }
});

test("stallion profile does not repeat a bare farm location under the breeding button", async ({ page }) => {
  await signedOut(page);
  await page.goto(`/stallions/${ID}`);
  await expect(page.getByRole("heading", { name: "Avant Glory", exact: true })).toBeVisible();
  await expect(page.getByText("Cedar Fort Utah")).toBeVisible();
  await expect(page.locator(".st-fee-card").getByText("Utah", { exact: true })).toHaveCount(0);
});

test("stallion directory cards keep space between the name and the fee", async ({ page }) => {
  await signedOut(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stallions/thoroughbreds");
  const title = page.locator(".st-card-title").first();
  await expect(title).toBeVisible();
  const gap = await title.evaluate((el) => Number.parseFloat(getComputedStyle(el).gap) || 0);
  expect(gap).toBeGreaterThanOrEqual(14);
  const bodyGap = await page.locator(".st-card-body").first().evaluate((el) => Number.parseFloat(getComputedStyle(el).gap) || 0);
  expect(bodyGap).toBeGreaterThanOrEqual(8);
});
