import type { Page, Route } from "@playwright/test";

export const MEMBER = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member",
  displayName: "Racing Member",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Racing", lastName: "Member", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

export const STABLE = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Supreme Q Racing", role: "owner" };
export const HORSE_SHARE = "gallops|Chiringo";
export const TRACKED = "virtual-chiringo";
export const PAY_TOKEN = "c".repeat(64);
export const PAY_DUE = 143250;
export const PAY_FEE = 4489;

const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const RUNNER_NAMES = [
  "Pastelist",
  "Runyon Canyon",
  "Ou La La",
  "Night Train",
  "Red Canyon",
  "Golden Gate",
  "Desert Wind",
  "Fedra",
  "XS NME",
  "Cyber Courage",
  "Chiringo",
  "Last Runner",
];

function meetingsBody(url: URL) {
  const from = url.searchParams.get("from")!;
  const to = url.searchParams.get("to") ?? from;
  const races = [1, 2, 3].map((number) => ({
    number,
    name: number === 1 ? "Santa Anita Maiden" : `Santa Anita Race ${number}`,
    distance: "6f",
    raceClass: "MSW",
    abandoned: false,
    startTime: `${today()}T2${number}:00:00Z`,
    timezone: "America/Los_Angeles",
    runners: RUNNER_NAMES.length,
  }));
  const meetings = [];
  for (let date = from; date <= to; date = new Date(Date.parse(date + "T12:00:00Z") + 86400000).toISOString().slice(0, 10)) {
    meetings.push({
      date,
      raceCode: "gallops",
      timezone: "America/Los_Angeles",
      track: "Santa Anita Park",
      slug: "santa-anita",
      country: "us",
      abandoned: false,
      races,
    });
  }
  return { from, to, partial: false, meetings };
}

function raceBody() {
  return {
    form: {
      date: today(),
      track: "Santa Anita Park",
      raceNumber: 1,
      raceName: "Santa Anita Maiden",
      distance: "6f",
      surface: "Dirt",
      condition: "Fast",
      weather: "Clear",
      raceClass: "MAIDEN SPECIAL WEIGHT",
      abandoned: false,
      startTime: `${today()}T20:00:00Z`,
      timezone: "America/Los_Angeles",
      prizeMoney: "76000",
      numberOfRunners: RUNNER_NAMES.length,
      runners: RUNNER_NAMES.map((name, i) => ({
        number: i + 1,
        name,
        jockey: "Kazushi Kimura",
        trainer: "Philip D'Amato",
        weight: 122,
        barrier: i + 1,
        age: 3,
        sex: "Filly",
        sire: null,
        dam: null,
        careerPrizeMoney: null,
        form: "1",
        last20Starts: null,
        scratched: false,
        stats: null,
        speedMap: null,
        classProfile: null,
        badges: [],
      })),
    },
    predictions: {
      confidence: "medium",
      modelVersion: "x",
      predictedAt: `${today()}T00:00:00Z`,
      runners: RUNNER_NAMES.map((name, i) => ({ number: i + 1, name, winProb: 0.08, placeProb: 0.2, rank: i + 1 })),
    },
    results: null,
  };
}

const invoices = [
  { id: "inv-paid", number: "SQR-0005", status: "paid", clientId: "c-jason", billTo: { name: "Jason Berry" }, total: 1000, paid: 1000, due: 0, dueOn: "2026-12-26", issuedAt: "2026-12-26T12:00:00Z", paidAt: "2026-12-26T18:00:00Z", createdAt: "2026-12-26T12:00:00Z", inFlight: false },
  { id: "inv-late", number: "SQR-0001", status: "open", clientId: "c-chris", billTo: { name: "Chris Mitchel" }, total: 150000, paid: 0, due: 150000, dueOn: "2026-12-03", issuedAt: "2026-11-18T12:00:00Z", createdAt: "2026-11-18T12:00:00Z", inFlight: false },
];

const clients = [
  { id: "c-jason", name: "Jason Berry", email: "jason@example.test", phone: "", company: "", notes: "", archived: false },
  { id: "c-chris", name: "Chris Mitchel", email: "", phone: "", company: "", notes: "", archived: false, owed: 150000, overdue: 150000 },
];

async function json(route: Route, body: unknown, status = 200) {
  return route.fulfill({ status, json: body });
}

export async function signedIn(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
  });
}

export async function mockRacing(page: Page) {
  await signedIn(page);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json(route, { user: MEMBER });
    if (path === "/api/workspaces") return json(route, { stables: [] });
    if (path === "/api/features") return json(route, {});
    if (path === "/api/updates") return json(route, { updates: [], pinned: [] });
    if (path === "/api/messages/unread") return json(route, { personal: 0, requests: 0, team: 0, alerts: [] });
    if (path === "/api/tv/status") return json(route, { state: "off_air" });
    if (path.endsWith("/status") && path.includes("formfav")) return json(route, { enabled: true });
    if (path.endsWith("/meetings")) return json(route, meetingsBody(url));
    if (path.endsWith("/race")) return json(route, raceBody());
    return json(route, {});
  });
}

export async function mockHorseFollow(page: Page) {
  const state = { added: false, id: null as string | null };
  await signedIn(page);
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json(route, { user: MEMBER });
    if (path === "/api/workspaces") return json(route, { stables: [] });
    if (path === "/api/updates") return json(route, { updates: [], pinned: [] });
    if (path === "/api/messages/unread") return json(route, { personal: 0, requests: 0, team: 0, alerts: [] });
    if (path === "/api/tv/status") return json(route, { state: "off_air" });
    if (path === "/api/features") return json(route, {});
    if (path === `/api/public/horses/${encodeURIComponent(HORSE_SHARE)}/share` || path === `/api/public/horses/${HORSE_SHARE}/share`) {
      return json(route, { id: HORSE_SHARE, name: "Chiringo", source: "race_data", breed: "", trainer: "", starts: null, wins: null, code: "gallops" });
    }
    if (path === "/api/public/racing-horses/share") {
      return json(route, { id: HORSE_SHARE, name: "Chiringo", source: "race_data", breed: "", trainer: "", starts: 0, wins: 0, code: "gallops" });
    }
    if (path === "/api/search/catalog") return json(route, { results: [] });
    if (path === "/api/my-racing/virtual/state") return json(route, { added: state.added, id: state.id });
    if (path === "/api/my-racing/virtual" && method === "POST") {
      state.added = true;
      state.id = TRACKED;
      return json(route, { horse: { id: TRACKED, name: "Chiringo", source: "formfav" } });
    }
    return json(route, {});
  });
  return state;
}

export async function mockBarnOffice(page: Page) {
  await signedIn(page);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json(route, { user: MEMBER });
    if (path === "/api/features") return json(route, { bankLink: true });
    if (path === "/api/workspaces") return json(route, { stables: [STABLE] });
    if (path === "/api/updates") return json(route, { updates: [], pinned: [] });
    if (path === "/api/messages/unread") return json(route, { personal: 0, requests: 0, team: 0, alerts: [] });
    if (path === "/api/tv/status") return json(route, { state: "off_air" });
    if (path === "/api/pay/processor") {
      return json(route, { processor: { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true } });
    }
    if (path === "/api/workspace/billing/overview") {
      return json(route, {
        role: "owner",
        stableName: STABLE.name,
        settings: { mode: "live", payoutDelayDays: 2, fees: { card: { bps: 299, fixed: 0, cap: 0 }, bank: { bps: 100, fixed: 0, cap: 0 }, keyed: { bps: 350, fixed: 0, cap: 0 }, reader: { bps: 250, fixed: 0, cap: 0 } } },
        merchant: { status: "active", charges_enabled: true },
        balance: { available: 960, pending: 0, gross: 0, fees: 0, refunds: 0, paidOut: 0 },
        invoices: { drafts: 0, open: 1, openTotal: 150000, overdue: 1, overdueTotal: 150000, paid30: 1000 },
        charges: { unbilled: 0, unbilledTotal: 0 },
        clients: 2,
        recentPayments: [],
      });
    }
    if (path === "/api/workspace/billing/invoices") return json(route, { invoices, hasMore: false });
    if (path === "/api/workspace/billing/clients") return json(route, { clients });
    if (path === "/api/workspace/billing/horses") return json(route, { horses: [{ id: "h1", name: "Golden Gate", owners: [], billedBps: 0 }] });
    if (path === "/api/workspace/billing/payments") return json(route, { payments: [] });
    if (path === "/api/workspace/billing/setup") return json(route, { merchant: { status: "active" }, suggested: { legalName: STABLE.name, statementName: "BARN", invoicePrefix: "BR" } });
    return json(route, {});
  });
}

export async function mockPayPage(page: Page) {
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === `/api/pay/${PAY_TOKEN}`) {
      return route.fulfill({
        json: {
          invoice: {
            id: "i1111111-1111-4111-8111-111111111111",
            number: "BR-0007",
            issuer: "stable",
            kind: "stable",
            status: "open",
            stableId: STABLE.id,
            stableName: "Bishop Racing",
            from: { name: "Bishop Racing LLC", email: "office@bishop.test", phone: "" },
            billTo: { name: "Joe Jones", email: "joe@example.test" },
            subtotal: PAY_DUE,
            discount: 0,
            couponCode: null,
            taxRateBps: 0,
            tax: 0,
            total: PAY_DUE,
            paid: 0,
            refunded: 0,
            due: PAY_DUE,
            allowCard: true,
            allowBank: true,
            memo: "",
            dueOn: "2099-12-15",
            issuedAt: "2026-12-10T12:00:00Z",
            paidAt: null,
            voidedAt: null,
            periodStart: null,
            periodEnd: null,
            inFlight: false,
            createdAt: "2026-12-10T12:00:00Z",
            lines: [{ id: "l1", category: "training", description: "Day rate, December", quantity: 30, unit: 4775, shareBps: 10000, taxable: false, amount: PAY_DUE, horseId: null, horseName: null, serviceOn: "2026-12-01", chargeId: null }],
            payments: [],
          },
          signedIn: false,
          canPayOnline: true,
          processor: { provider: "test", live: false, label: "Stayblz test processor", publishableKey: null, payoutBankInStayblz: true },
          cardFee: { label: "Card processing fee", percentBps: 290, fixedCents: 30, maxBps: 300, blockedStates: ["CT", "MA"], creditCardsOnly: true },
        },
      });
    }
    if (path === `/api/pay/${PAY_TOKEN}/quote`) {
      const body = req.postDataJSON() as { paymentMethod?: string };
      const credit = body.paymentMethod === "tok_visa";
      const fee = credit ? PAY_FEE : 0;
      return route.fulfill({
        json: {
          label: "Card processing fee",
          invoiceCents: PAY_DUE,
          cardFeeCents: fee,
          totalCents: PAY_DUE + fee,
          surchargeApplied: fee > 0,
          funding: credit ? "credit" : null,
          collecting: true,
        },
      });
    }
    return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
  });
}
