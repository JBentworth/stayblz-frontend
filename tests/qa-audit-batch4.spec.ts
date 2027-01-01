import { expect, test, type Page } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

async function signedIn(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: member } });
    }
    if (path === "/api/features") return route.fulfill({ json: { nominationsCalendar: true, catalogLookup: true, catalogAnyHorse: true, barnAssistant: true, stakesUpcomingPast: true, pps: true } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/ai/status") {
      return route.fulfill({ json: { available: true, configured: true, complimentary: true, subscribed: true, hasConsent: true } });
    }
    if (path === "/api/ai/assistant/reminders" || path === "/api/ai/assistant/proactive") {
      return route.fulfill({ json: { reminders: [], items: [] } });
    }
    return route.fulfill({ json: {} });
  });
}

test("stallions directory shows Try again when the list is unavailable", async ({ page }) => {
  await signedIn(page);
  await page.route("**/api/public/stallions**", (route) =>
    route.fulfill({ status: 503, json: { error: "Stayblz Stallions is temporarily unavailable. Please try again." } }),
  );
  await page.goto("/stallions/thoroughbreds");
  await expect(page.getByRole("heading", { name: "Thoroughbreds couldn't be loaded." })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByText("Loading Thoroughbreds…")).toHaveCount(0);
});

test("bare /ai opens the Stayblz AI panel", async ({ page }) => {
  await signedIn(page);
  await page.goto("/ai");
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("dialog", { name: "Stayblz AI" })).toBeVisible();
});

test("Claim Game picks stop waiting and offer Retry", async ({ page }) => {
  await signedIn(page);
  await page.route("**/api/claim-game/status", (route) =>
    route.fulfill({ json: { available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true } }),
  );
  await page.route("**/api/claim-game/picks**", (route) =>
    route.fulfill({ status: 503, json: { error: "Claim Game picks are temporarily unavailable." } }),
  );
  await page.route("**/api/claim-game/board**", (route) =>
    route.fulfill({ status: 503, json: { error: "Claim Game picks are temporarily unavailable." } }),
  );
  await page.goto("/claim-game");
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Loading this week's picks…")).toHaveCount(0);
});

test("catalog hip page formats sale copy and keeps one back control", async ({ page }) => {
  await signedIn(page);
  await page.route("**/api/features", (route) => route.fulfill({ json: { catalogLookup: true, catalogAnyHorse: true } }));
  await page.route("**/api/catalog-hips/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/page")) {
      return route.fulfill({
        json: {
          state: "page",
          page: {
            identity: "exact",
            title: "Starship Nautilus",
            saleCompany: "Keeneland",
            officialCatalogUrl: "https://secure.keeneland.com/sales/k326/pdfs/2338.pdf",
            header: {
              name: "Starship Nautilus",
              sex: "mare",
              color: "Bay",
              foaled: "2022",
              printed: ["Consigned by Taylor Made Sales Agency, Agent for the Dispersal of Starship Stables"],
              source: { sourceUrl: "https://secure.keeneland.com/sales/k326/pdfs/2338.pdf" },
            },
            bracket: [{ role: "sire", name: "Liam's Map" }, { role: "dam", name: "Olorda (GER)" }],
            sections: [{ id: "sire", label: "Sire", text: "By Liam's Map.", source: {} }],
            sales: [
              { sale: "Keeneland November 2026 Breeding Stock Sale", hip: "2338", date: "2026-11-02", price: "", buyer: "", consignor: "Taylor Made Sales Agency, Agent for", sourceUrl: "https://secure.keeneland.com/sales/k326/pdfs/2338.pdf", fetchedAt: "" },
              { sale: "OBS 2024 apr", hip: "429", date: "April 2024", price: "", buyer: "", consignor: "", sourceUrl: "https://obscatalog.com/2024/aproverl/429.pdf", fetchedAt: "" },
            ],
          },
        },
      });
    }
    return route.fulfill({
      json: {
        id: "hip-1",
        hip: "2338",
        saleName: "Keeneland November 2026 Breeding Stock Sale",
        officialCatalogUrl: "https://secure.keeneland.com/sales/k326/pdfs/2338.pdf",
        purchased: true,
      },
    });
  });
  await page.goto("/auction/catalog/hip/hip-1");
  await expect(page.getByText("Taylor Made Sales Agency, Agent for the Dispersal of Starship Stables")).toBeVisible();
  await expect(page.getByText("OBS April 2024")).toBeVisible();
  await expect(page.getByText(/Source: Keeneland/)).toBeVisible();
  await expect(page.getByRole("link", { name: "All auctions" })).toHaveCount(0);
});

test("nominations shop lists clickable horse races and recomputes weekdays", async ({ page }) => {
  await signedIn(page);
  await page.route("**/api/nominations/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/nominations/races") {
      return route.fulfill({
        json: {
          races: [
            {
              id: "wy-derby",
              name: "Rod Galloway Thoroughbred Derby",
              year: 2027,
              breed: "thoroughbred",
              state: "WY",
              track: { id: "wyd", name: "Wyoming Downs", slug: "wyoming-downs", state: "WY" },
              trialsText: "Sunday July 18, 2027",
              finalsText: "Sunday August 2, 2027",
              raceOn: "2027-08-02",
              statusBucket: "upcoming",
              payable: true,
              deadlines: [
                { id: "p1", label: "Payment", dueOn: "2026-04-01", amountCents: 35000 },
                { id: "p1b", label: "Payment", dueOn: "2026-04-01", amountCents: 35000 },
              ],
            },
          ],
          total: 1,
        },
      });
    }
    if (url.pathname === "/api/nominations/my-schedule") return route.fulfill({ json: { items: [] } });
    return route.fulfill({ json: {} });
  });
  await page.route("**/api/community/me", (route) => route.fulfill({ json: { person: { id: "person-1" } } }));
  await page.route("**/api/community/people/person-1/horses", (route) =>
    route.fulfill({ json: { horses: [{ id: "horse-1", name: "Aintnoloveinoaklahoma", breed: "thoroughbred" }], restricted: false } }),
  );
  await page.goto("/nominations?tab=shop&horse=horse-1&breed=thoroughbred");
  await expect(page.getByRole("link", { name: "View details" })).toBeVisible();
  await expect(page.getByText("Sunday, July 18, 2027")).toBeVisible();
  await expect(page.getByText("Sunday July 18, 2027")).toHaveCount(0);
});

test("past performances by-track uses one heading", async ({ page }) => {
  await signedIn(page);
  await page.route("**/api/public/racing-overview", (route) =>
    route.fulfill({
      json: {
        sections: { racecards: [{ id: "r1", name: "Race", track: "Belmont Park", date: "2026-12-31" }], results: [], workouts: [], horses: [], jockeys: [], trainers: [], stakes: [], notes: [] },
        fetchedAt: "2026-12-31T00:00:00Z",
      },
    }),
  );
  await page.goto("/pps/by-track");
  await expect(page.getByRole("heading", { name: "Shop by track" })).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Belmont Park" })).toBeVisible();
});
