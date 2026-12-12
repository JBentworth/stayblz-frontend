import { expect, test } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const QH = "22222222-2222-4222-8222-222222222222";
const TB = "33333333-3333-4333-8333-333333333333";

const baseHorse = {
  ownerId: ME,
  sex: "mare",
  foaledYear: 2018,
  color: "Sorrel",
  sire: "Khozan",
  dam: "Quiet Harbor",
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
  ownershipStatus: "unverified",
  disclaimer: "Stayblz does not establish legal ownership. Ownership is recorded by The Jockey Club (Thoroughbreds) and AQHA (Quarter Horses).",
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
  images: [],
  records: [],
  owner: { id: ME, name: "Jason", headline: "Owner", isFollowing: false, me: true },
};

const jes = { ...baseHorse, id: QH, name: "Jes Golden", breed: "Quarter Horse" };
const harbor = { ...baseHorse, id: TB, name: "Harbor Light", breed: "Thoroughbred" };

const aqhaList = {
  breed: "Quarter Horse",
  registry: "AQHA",
  groups: [
    {
      category: "transfer of ownership",
      documents: [
        {
          key: "aqha_transfer_report",
          title: "TRANSFER REPORT",
          officialPageUrl: "https://www.aqha.com/transfer",
          fillable: true,
          whoSigns: "The recorded owner signs.",
          notarizationRequired: false,
          submission: {
            steps: ["Mail to AQHA, P.O. Box 200, Amarillo, TX 79168", "Include the original Certificate of Registration."],
            methods: ["mail"],
          },
          fees: [{ label: "Transfer", amountUsd: 40, memberOrNot: "member", sourceUrl: "https://www.aqha.com/aqha-fees", verifiedOn: "2026-12-12" }],
          feeNote: null,
          rush: { amountUsd: 100, label: "$100 RUSH FEE" },
          prefill: { total: 29, filled: 6, missing: ["Buyer address", "Buyer ZIP code"] },
          filing: { status: "submitted", method: "mail", submittedOn: "2026-12-12", trackingNumber: "9400111899223344556677" },
        },
      ],
    },
    {
      category: "registration",
      documents: [
        {
          key: "aqha_registration",
          title: "REGISTRATION APPLICATION",
          whoSigns: "The owner signs.",
          notarizationRequired: false,
          submission: { steps: ["Check the current fee on AQHA's site before you mail it."] },
          fees: null,
          feeNote: "Check current fee",
          prefill: { total: 12, filled: 2, missing: ["Markings"] },
          filing: null,
        },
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
          title: "FOAL REGISTRATION",
          onlineUrl: "https://registry.jockeyclub.com",
          fillable: false,
          whoSigns: "The owner signs online.",
          notarizationRequired: false,
          submission: { steps: ["File online at https://registry.jockeyclub.com"] },
          fees: null,
          feeNote: "Check current fee",
          prefill: { total: 8, filled: 3, missing: ["Buyer address"] },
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
      return route.fulfill({ json: { registryDocumentCenter: true, registryFilings: false, breedConfirmation: false } });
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
          values: [{ label: "Horse name", value: "Harbor Light", source: "horse.name" }],
          missing: ["Buyer address"],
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
    const forms = page.getByRole("heading", { name: "AQHA forms" });
    await forms.scrollIntoViewIfNeeded();
    await expect(page.getByText("6 of 29 filled from Stayblz")).toBeVisible();
    await expect(page.getByText("Check current fee")).toBeVisible();
    await expect(page.getByText("Private to you and people you share the horse with")).toBeVisible();
    await settle();
    await page.screenshot({ path: `/opt/cursor/artifacts/dc-forms-${size.tag}.png` });

    await page.getByRole("button", { name: /TRANSFER REPORT/ }).click();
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
    await expect(page.getByRole("heading", { name: "Jockey Club forms" })).toBeVisible();
    await page.getByRole("button", { name: /FOAL REGISTRATION/ }).click();
    await expect(page.getByRole("link", { name: "Open on Jockey Club" })).toHaveAttribute("href", "https://registry.jockeyclub.com");
    await expect(page.locator(".dc-values").getByText("Harbor Light")).toBeVisible();
    await page.getByRole("heading", { name: "Copy onto the official form" }).scrollIntoViewIfNeeded();
    await settle();
    await page.screenshot({ path: `/opt/cursor/artifacts/dc-jc-values-${size.tag}.png` });
  }
});
