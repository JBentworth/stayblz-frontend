import { expect, test } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const QH = "22222222-2222-4222-8222-222222222222";
const TB = "33333333-3333-4333-8333-333333333333";

const baseHorse = {
  ownerId: ME,
  status: "breeding",
  trainer: "",
  location: "",
  description: "",
  mine: true,
  role: "lead",
  visibility: "members",
  coverImageId: null,
  owned: false,
  registryDocumented: false,
  registrationNumber: "",
  ownershipStatus: "unverified",
  disclaimer: "Stayblz does not establish legal ownership. Ownership is recorded by The Jockey Club (Thoroughbreds) and AQHA (Quarter Horses).",
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
  images: [],
  records: [],
  owner: { id: ME, name: "Jason", headline: "Owner", isFollowing: false, me: true },
};

const jes = {
  ...baseHorse,
  id: QH,
  name: "Jes Golden",
  breed: "Quarter Horse",
  sex: "filly",
  color: "Black",
  foaledYear: 2025,
  sire: "Golden Boi",
  dam: "Jess Mas",
};
const harbor = {
  ...baseHorse,
  id: TB,
  name: "Harbor Light",
  breed: "Thoroughbred",
  sex: "filly",
  color: "Bay",
  foaledYear: 2024,
  sire: "North Ledger",
  dam: "Quiet Ribbon",
};

const mail = { steps: ["Mail to AQHA, P.O. Box 200, Amarillo, TX 79168"], methods: ["mail"] };
const fee = (label: string, amountUsd: number, memberOrNot = "member") => ({ label, amountUsd, memberOrNot, sourceUrl: "https://www.aqha.com/forms-and-resources", verifiedOn: "2026-12-12" });
const form = (key: string, title: string, total: number, filled: number, fees: ReturnType<typeof fee>[], extra: Record<string, unknown> = {}) => ({
  key,
  title,
  fillable: true,
  whoSigns: "The recorded owner signs.",
  notarizationRequired: false,
  submission: mail,
  fees,
  feeNote: null,
  prefill: { total, filled, missing: [] },
  filing: null,
  ...extra,
});

const aqhaList = {
  breed: "Quarter Horse",
  registry: "AQHA",
  groups: [
    {
      category: "registration",
      documents: [form("aqha_registration_application", "REGISTRATION APPLICATION", 29, 6, [fee("Registration: Foaling date to 7 month birthdate", 50), fee("Registration: Foaling date to 7 month birthdate", 120, "non-member")])],
    },
    {
      category: "transfer",
      documents: [form("aqha_transfer_report", "TRANSFER REPORT", 27, 5, [fee("Transfer fee", 40), fee("Transfer fee (non-member: $40 transfer + $70 12-month membership)", 110, "non-member")], {
        whoSigns: "Seller = recorded owner (or authorized agent).",
        rush: { amountUsd: 100, label: "$100 RUSH FEE for expedited service (in addition to transfer fee; does not include overnight delivery)" },
        submission: { steps: ["Mail to AQHA, P.O. Box 200, Amarillo, TX 79168", "Include the original Certificate of Registration."], methods: ["mail"] },
        filing: { status: "submitted", method: "mail", submittedOn: "2026-12-12", trackingNumber: "9400111899223344556677" },
      })],
    },
    {
      category: "name",
      documents: [form("aqha_horse_name_change", "HORSE NAME CHANGE FORM", 12, 3, [fee("Horse name change fee", 100)])],
    },
    {
      category: "correction",
      documents: [
        form("aqha_duplicate_certificate", "DUPLICATE CERTIFICATE FORM", 28, 4, [fee("Duplicate fee", 50)]),
        form("aqha_corrected_certificate", "CORRECTED CERTIFICATE FORM", 25, 4, [fee("Correction fee", 30, "all")]),
      ],
    },
    {
      category: "lease",
      documents: [form("aqha_registration_lease_form", "REGISTRATION LEASE FORM", 15, 2, [fee("Lease fee", 100, "all")])],
    },
    {
      category: "breeding",
      documents: [
        form("aqha_stallion_breeding_report", "STALLION BREEDING REPORT", 15, 1, [fee("Stallion filing fee (per stallion)", 75)]),
        form("aqha_embryo_transfer_enrollment", "EMBRYO TRANSFER ENROLLMENT", 12, 2, [fee("Lifetime enrollment", 1500)]),
      ],
    },
  ],
};

const jcList = {
  breed: "Thoroughbred",
  registry: "Jockey Club",
  groups: [
    {
      category: "registration",
      documents: [
        {
          key: "jc_registration",
          title: "Registration Application",
          onlineUrl: "https://registry.jockeyclub.com",
          fillable: false,
          whoSigns: "The owner signs online.",
          notarizationRequired: false,
          submission: { steps: ["File online at https://registry.jockeyclub.com"] },
          fees: [{ label: "Foal registration - all requirements within one year, foals of 2025", amountUsd: 265, memberOrNot: "all", sourceUrl: "https://www.jockeyclub.com", verifiedOn: "2026-12-12" }],
          feeNote: null,
          prefill: { total: 16, filled: 7, missing: ["Markings description", "Microchip number"] },
          filing: { status: "draft" },
        },
      ],
    },
  ],
};

const vault = {
  documents: [
    {
      id: "44444444-4444-4444-8444-444444444444",
      type: "coggins",
      title: "Coggins 2026",
      expiresOn: "2026-12-20",
      expiring: false,
      expired: false,
      notes: "",
      visibility: "owner",
      file: { name: "Coggins 2026.jpg", type: "image/jpeg", size: 6 },
    },
  ],
};

test("registry document center lists forms, a filing record, copy values, and a private vault", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" } } });
    }
    if (path === "/api/features") {
      return route.fulfill({ json: { registryDocumentCenter: true, registryFilings: false, breedConfirmation: false, filingWizard: false } });
    }
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse: jes } });
    if (path === `/api/community/horses/${TB}`) return route.fulfill({ json: { horse: harbor } });
    if (path.startsWith(`/api/community/horses/${QH}/posts`) || path.startsWith(`/api/community/horses/${TB}/posts`)) {
      return route.fulfill({ json: { posts: [], next: null } });
    }
    if (path === `/api/my-horses/${QH}/registry-documents`) return route.fulfill({ json: aqhaList });
    if (path === `/api/my-horses/${TB}/registry-documents`) return route.fulfill({ json: jcList });
    if (method === "POST" && path === `/api/my-horses/${TB}/registry-documents/jc_registration/prefill`) {
      return route.fulfill({
        json: {
          mode: "values",
          officialUrl: "https://registry.jockeyclub.com",
          pdfUrl: null,
          values: [
            { label: "Foal name claim(s) in order of preference", value: "Harbor Light", source: "proposed_names" },
            { label: "Sex", value: "Filly", source: "horse.sex" },
            { label: "Color", value: "Bay", source: "horse.color" },
            { label: "Foaling date", value: "March 12, 2024", source: "horse.foaling_date" },
            { label: "State/province foaled", value: "Kentucky", source: "horse.foaling_state_country" },
            { label: "Sire", value: "North Ledger", source: "horse.sire_name" },
            { label: "Dam", value: "Quiet Ribbon", source: "horse.dam_name" },
          ],
          missing: ["Markings description", "Microchip number"],
          submission: { steps: ["File online at https://registry.jockeyclub.com"] },
        },
      });
    }
    if (path === `/api/my-horses/${QH}/documents`) return route.fulfill({ json: vault });
    if (path === `/api/my-horses/${TB}/documents`) return route.fulfill({ json: { documents: [] } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });

  const settle = async () => {
    await page.addStyleTag({ content: "*, *::before, *::after { animation: none !important; transition: none !important; }" });
  };

  for (const size of [
    { width: 1280, height: 800, tag: "desktop" },
    { width: 390, height: 844, tag: "mobile" },
  ]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto(`/community/horses/${QH}`);
    await expect(page.getByRole("heading", { name: "Jes Golden", exact: true })).toBeVisible();
    await page.getByRole("button", { name: /Registration documents/ }).click();
    const forms = page.getByRole("heading", { name: "AQHA forms" });
    await forms.scrollIntoViewIfNeeded();
    await expect(page.getByText("6 of 29 filled from Stayblz")).toBeVisible();
    await expect(page.getByText("5 of 27 filled from Stayblz")).toBeVisible();
    await expect(page.getByText("Transfer fee: $40 member")).toBeVisible();
    await expect(page.getByText("Private to you and people you share the horse with")).toBeVisible();
    await settle();
    await page.screenshot({ path: `/opt/cursor/artifacts/dc-forms-${size.tag}.png` });

    await page.getByRole("button", { name: /Transfer Report/ }).click();
    await expect(page.getByRole("button", { name: "Download prefilled PDF" })).toBeVisible();
    await expect(page.getByText("Tracking 9400111899223344556677")).toBeVisible();
    await expect(page.getByText("Stayblz does not show the registry as having verified the form.")).toBeVisible();
    await page.getByRole("heading", { name: "Your filing record" }).scrollIntoViewIfNeeded();
    await settle();
    await page.screenshot({ path: `/opt/cursor/artifacts/dc-aqha-detail-${size.tag}.png` });

    await page.getByRole("link", { name: "Download" }).evaluate((node) => node.scrollIntoView({ block: "center" }));
    await expect(page.getByRole("link", { name: "Download" })).toBeVisible();
    await settle();
    await page.screenshot({ path: `/opt/cursor/artifacts/dc-vault-${size.tag}.png` });

    await page.goto(`/community/horses/${TB}`);
    await page.getByRole("button", { name: /Registration documents/ }).click();
    await expect(page.getByRole("heading", { name: "Jockey Club forms" })).toBeVisible();
    await page.getByRole("button", { name: /Registration Application/ }).click();
    await expect(page.getByRole("link", { name: "Open on Jockey Club" })).toHaveAttribute("href", "https://registry.jockeyclub.com");
    await expect(page.locator(".dc-values").getByText("Harbor Light").first()).toBeVisible();
    await expect(page.getByText("Buyer address")).toHaveCount(0);
    await page.getByRole("heading", { name: "Copy onto the official form" }).scrollIntoViewIfNeeded();
    await settle();
    await page.screenshot({ path: `/opt/cursor/artifacts/dc-jc-values-${size.tag}.png` });
  }
});
