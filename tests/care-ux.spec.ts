import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";

const ME = "11111111-1111-4111-8111-111111111111";
const ART = "/opt/cursor/artifacts";
const user = { id: ME, username: "jason", displayName: "Jason Berry", role: "member", email: "jason@example.com" };

async function expandPapers(page: Page, row?: string) {
  const summary = page.getByRole("button", { name: "Registration & papers" });
  if ((await summary.getAttribute("aria-expanded")) !== "true") await summary.click();
  if (!row) return;
  const inner = page.getByRole("button", { name: row, exact: true });
  if ((await inner.getAttribute("aria-expanded")) !== "true") await inner.click();
}

function horse(id: string, extra: Record<string, unknown>) {
  return {
    id,
    ownerId: ME,
    name: "April Foal",
    breed: "",
    sex: "filly",
    foaledYear: 2024,
    color: "Bay",
    sire: "Khozan",
    dam: "Shes Got the Look",
    status: "retired",
    trainer: "",
    location: "Kentucky",
    description: "",
    owned: false,
    registryDocumented: false,
    breedConfirmed: false,
    breedConfirmationNeeded: false,
    mine: true,
    role: "lead",
    visibility: "members",
    coverImageId: null,
    stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
    createdAt: "2026-04-01T00:00:00.000Z",
    updatedAt: "2026-04-01T00:00:00.000Z",
    images: [],
    records: [],
    owner: { id: ME, name: "Jason Berry", headline: "Owner", isFollowing: false, me: true },
    ...extra,
  };
}

test("care screenshots at phone width", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
    const style = document.createElement("style");
    style.textContent = ".ws-page > * > *, .sb-stagger > *, .gx-page, .care-card, .modal, .modal-overlay, .breed-nudge { animation: none !important; opacity: 1 !important; }";
    document.documentElement.appendChild(style);
  });
  const blank = "32323232-3232-4232-8232-323232323232";
  const listed = "42424242-4242-4242-8242-424242424242";
  const tb = "52525252-5252-4252-8252-525252525252";
  const review = "62626262-6262-4262-8262-626262626262";
  const horses: Record<string, ReturnType<typeof horse>> = {
    [blank]: horse(blank, { name: "Unset Filly" }),
    [listed]: horse(listed, { name: "April Foal", breed: "Quarter Horse", breedConfirmationNeeded: true }),
    [tb]: horse(tb, { name: "Bay Lady", breed: "Thoroughbred", foaledYear: 2023 }),
    [review]: horse(review, { name: "Held Breed", breed: "Thoroughbred", breedConfirmStatus: "in_review", breedConfirmationNeeded: true }),
  };
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/auth/session" || path === "/api/auth/me") return route.fulfill({ json: { user } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [] } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/notifications") return route.fulfill({ json: { alerts: [], unread: 0 } });
    if (path === "/api/features") return route.fulfill({ json: { ownershipStates: true, transfers: true, breedConfirmation: true, registryMemberships: true, registryFilings: true } });
    if (path === "/api/registry-memberships") return route.fulfill({ json: { memberships: [] } });
    const id = path.split("/")[4];
    if (method === "PATCH" && path === `/api/community/horses/${blank}`) {
      horses[blank] = { ...horses[blank], breed: "Quarter Horse", breedConfirmationNeeded: true };
      return route.fulfill({ json: { horse: horses[blank] } });
    }
    if (path === `/api/community/horses/${id}` && horses[id]) return route.fulfill({ json: { horse: horses[id] } });
    if (path.startsWith("/api/community/horses/") && path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path.endsWith("/registry-documents") && path.includes(listed)) {
      return route.fulfill({ json: { breed: "Quarter Horse", registry: "AQHA", groups: [{ category: "registration", documents: [{ key: "aqha_registration_application", title: "REGISTRATION APPLICATION", category: "registration", fillable: true, whoSigns: "The dam owner signs.", fees: [], feeNote: null, rush: { amountUsd: 100, label: "$100 rush" }, prefill: { total: 8, filled: 0, missing: [] }, filing: { status: "draft" }, submission: { methods: [{ type: "mail", address: "AQHA, Amarillo, TX" }], methodTypes: ["mail"], mailAddress: "AQHA, Amarillo, TX" } }] }] } });
    }
    if (path.endsWith("/registry-documents") && path.includes(tb)) {
      return route.fulfill({ json: { breed: "Thoroughbred", registry: "Jockey Club", groups: [{ category: "registration", documents: [{ key: "jc_registration", title: "Registration Application", category: "registration", fillable: false, whoSigns: "The owner signs.", fees: [], feeNote: null, rush: null, prefill: { total: 8, filled: 0, missing: [] }, filing: { status: "draft" }, submission: { methods: [], methodTypes: [] }, onlineUrl: "https://www.registry.jockeyclub.com" }] }] } });
    }
    if (path === `/api/my-horses/${listed}/filings/documents`) {
      return route.fulfill({
        json: {
          documents: [{
            id: "aqha-registration-application", registry: "AQHA", breed: "quarter_horse", document: "Registration Application",
            category: "foal registration", officialLink: "https://www.aqha.com/registration", whoSigns: "The dam owner signs.",
            attachments: ["Photos"], fees: "Member fees step up with age.", deadlines: "Age on the day AQHA receives it.",
            destination: { portal: "myAQHA", mail: "AQHA, Amarillo, TX", email: null }, confidence: "confirmed",
            rush: { usd: 100, shipping: [{ id: "overnight-us", label: "Overnight, US", usd: 35 }] },
          }],
        },
      });
    }
    if (path === `/api/my-horses/${tb}/filings/documents`) {
      return route.fulfill({
        json: {
          documents: [{
            id: "jc-foal-registration", registry: "JC", breed: "thoroughbred", document: "Foal Registration",
            category: "foal registration", officialLink: "https://registry.jockeyclub.com", whoSigns: "The owner signs.",
            attachments: [], fees: null, rush: null, deadlines: "Within one year of foaling.",
            destination: { portal: "Interactive Registration", mail: null, email: null }, confidence: "unconfirmed",
          }],
        },
      });
    }
    if (path.includes("/filings/documents")) return route.fulfill({ status: 404, json: {} });
    if (path.includes("/registry-inbox")) return route.fulfill({ json: { address: `reg-${"ab".repeat(16)}@stayblz-app.com` } });
    if (path.includes("/transfers")) return route.fulfill({ status: 404, json: {} });
    return route.fulfill({ json: {} });
  });

  const shot = async (name: string) => {
    await page.addStyleTag({
      content: ".ws-page > * > *, .sb-stagger > *, .gx-page, .care-card, .modal, .modal-overlay, .breed-nudge { animation: none !important; opacity: 1 !important; }",
    });
    if (!existsSync(ART)) return;
    mkdirSync(ART, { recursive: true });
    await page.screenshot({ path: `${ART}/${name}.png` });
  };

  await page.goto(`/account/horses/${blank}/care?panel=claim`);
  await expect(page.getByRole("heading", { name: "Claim ownership" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Quarter Horse" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Thoroughbred" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Other" })).toBeVisible();
  await expect(page.getByText("Registry: choose a breed")).toBeVisible();
  await expect(page.getByRole("button", { name: "Submit claim" })).toBeDisabled();
  await page.locator(".breed-picker").scrollIntoViewIfNeeded();

  await page.getByRole("button", { name: "Quarter Horse" }).click();
  await expect(page.getByRole("button", { name: "Breed not yet confirmed by registry" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm the breed with a certificate, or forward the registry email." })).toBeVisible();
  await page.locator(".breed-picker").scrollIntoViewIfNeeded();

  await page.getByRole("button", { name: "Confirm the breed with a certificate, or forward the registry email." }).click();
  await expect(page.getByRole("heading", { name: "Confirm the breed" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Upload certificate" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Copy/ })).toBeVisible();
  await shot("breed-confirm-sheet-ux");
  await page.getByRole("button", { name: "Close" }).click();

  await page.goto(`/community/horses/${listed}`);
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toHaveCount(0);
  await expandPapers(page, "Registry forms");
  await expect(page.getByRole("heading", { name: "AQHA forms" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Registration Application/i })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Register" })).toHaveCount(0);
  await expect(page.getByText("Verified owner")).toHaveCount(0);
  await page.locator("#horse-documents").scrollIntoViewIfNeeded();

  await page.goto(`/community/horses/${tb}`);
  await expandPapers(page, "Registry forms");
  await expect(page.getByRole("heading", { name: "Jockey Club forms" })).toBeVisible();
  await expect(page.getByRole("button", { name: /embryo/i })).toHaveCount(0);
  await page.getByRole("button", { name: /Registration Application/i }).click();
  const tbDialog = page.getByRole("dialog");
  await expect(tbDialog.getByRole("heading", { name: "Four photos" })).toBeVisible();
  await expect(tbDialog.getByRole("button", { name: "Regular" })).toHaveCount(0);
  await expect(tbDialog.getByRole("radio", { name: "Regular" })).toHaveCount(0);
  await expect(tbDialog.getByRole("button", { name: "Mark submitted" })).toHaveCount(0);
  await shot("tb-filing-draft");

  await page.goto(`/community/horses/${review}`);
  await expandPapers(page, "Breed confirmation");
  await expect(page.getByRole("button", { name: /In review/ }).first()).toBeVisible();
});
