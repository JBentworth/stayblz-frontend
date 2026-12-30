import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "member",
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

const liveQuote40 = {
  role: "stallion",
  maresBred: 40,
  bookSize: "mid",
  bookMultiplier: 1,
  slotNumber: 1,
  waveTier: "founding_1",
  isFoundingSlot: true,
  waveBaseFee: 500,
  annualFee: 500,
  lockedRenewalFee: 500,
  foundingSlotsRemaining: 50,
  foundingWaveSlots: 50,
  currentWave: "founding_1",
  uncapped: true,
  feeSchedule: {
    founding1Fee: 500,
    founding2Fee: 1500,
    founding3Fee: 2500,
    growthWaveFee: 4000,
    openWaveFee: 5000,
    smallBookMultiplier: 0.6,
    midBookMultiplier: 1,
    commercialBookMultiplier: 1.4,
  },
};

function quoteForMares(maresBred: number) {
  const bookSize = maresBred <= 24 ? "small" : maresBred <= 59 ? "mid" : "commercial";
  const bookMultiplier = bookSize === "small" ? 0.6 : bookSize === "mid" ? 1 : 1.4;
  const annualFee = Math.round(500 * bookMultiplier);
  return { ...liveQuote40, maresBred, bookSize, bookMultiplier, annualFee, lockedRenewalFee: annualFee };
}

async function signInLiveChallenge(page: Page, quoteBody: unknown | "missing-price" = liveQuote40) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: false } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: false } });
    if (path === "/api/challenge/config") {
      return route.fulfill({
        json: {
          founding1Fee: 500,
          founding2Fee: 1500,
          founding3Fee: 2500,
          growthWaveFee: 4000,
          openWaveFee: 5000,
          smallBookMultiplier: 0.6,
          midBookMultiplier: 1,
          commercialBookMultiplier: 1.4,
          foundingWaveSlots: 50,
          weanlingFee: 700,
          yearlingFee: 700,
          twoYoEntryFee: 1000,
          quarterlySustainingFee: 500,
          activeQuarter: "2026-Q4",
          activeRulesVersion: "2026-v1",
        },
      });
    }
    if (path === "/api/challenge/slots") {
      return route.fulfill({ json: { filled: 0, foundingWaveSlots: 50, foundingFilled: 0, uncapped: true, currentWave: "founding_1" } });
    }
    if (path === "/api/challenge/nomination-catalog") {
      return route.fulfill({ json: { quarter: "2026-Q4", horses: [], slots: [] } });
    }
    if (path === "/api/challenge/signatures/me") return route.fulfill({ json: { signatures: [] } });
    if (path === "/api/challenge/pricing-quote") {
      if (quoteBody === "missing-price") {
        return route.fulfill({ json: { role: "stallion", maresBred: 40, waveTier: "founding_1", slotNumber: 1 } });
      }
      const maresBred = Number(url.searchParams.get("maresBred") ?? "40");
      return route.fulfill({ json: typeof quoteBody === "object" && quoteBody && "annualFee" in quoteBody && maresBred === 40 ? quoteBody : quoteForMares(maresBred) });
    }
    if (path === "/api/workspaces" || path === "/api/inventory" || path === "/api/community/me") {
      return route.fulfill({ json: {} });
    }
    return route.fulfill({ status: 404, json: { error: "Not mocked" } });
  });
}

test("live stallion quote reads backend annualFee for 1-24 / 25-59 / 60+ mare books", async ({ page }) => {
  test.skip(!process.env.VITE_CHALLENGE_API || process.env.VITE_CHALLENGE_API !== "live", "Needs VITE_CHALLENGE_API=live");
  await signInLiveChallenge(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/challenge/nominate?role=stallion");
  await expect(page.getByRole("heading", { name: "Stallion slot application" })).toBeVisible();
  const summary = page.getByLabel("Nomination summary");
  await expect(summary.getByRole("heading", { name: "Live fee summary" })).toBeVisible();
  await expect(summary.getByText("Early Founding transferable stallion program slot $500")).toBeVisible();
  await expect(summary.getByText("Due now $500")).toBeVisible();
  await expect(page.getByText("Live quote $500")).toBeVisible();
  await expect(page.getByText("$0")).toHaveCount(0);

  const calc = page.getByLabel("Mares-bred book-size fee calculator");
  await calc.getByRole("button", { name: /Small Book/ }).click();
  await expect(summary.getByText("Due now $300")).toBeVisible();
  await calc.getByLabel("Mares bred per year").fill("24");
  await expect(summary.getByText("Due now $300")).toBeVisible();
  await calc.getByLabel("Mares bred per year").fill("25");
  await expect(summary.getByText("Due now $500")).toBeVisible();
  await calc.getByLabel("Mares bred per year").fill("59");
  await expect(summary.getByText("Due now $500")).toBeVisible();
  await calc.getByRole("button", { name: /Commercial Book/ }).click();
  await expect(summary.getByText("Due now $700")).toBeVisible();
  await calc.getByLabel("Mares bred per year").fill("60");
  await expect(summary.getByText("Due now $700")).toBeVisible();
});

test("missing stallion price shows retry and blocks checkout", async ({ page }) => {
  test.skip(!process.env.VITE_CHALLENGE_API || process.env.VITE_CHALLENGE_API !== "live", "Needs VITE_CHALLENGE_API=live");
  await signInLiveChallenge(page, "missing-price");
  await page.goto("/challenge/nominate?role=stallion");
  await expect(page.getByRole("heading", { name: "Stallion slot application" })).toBeVisible();
  await expect(page.getByText("Couldn't load price, try again").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" }).first()).toBeVisible();
  await expect(page.getByText("Due now $0")).toHaveCount(0);
  await page.getByLabel("Stallion name").fill("Open Me a Corona");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Participant state").selectOption("UT");
  await page.getByLabel("I accept the official Stayblz Racing Challenge rules (2026-v1)").check();
  await expect(page.getByRole("button", { name: "Continue to e-sign" })).toBeDisabled();
});
