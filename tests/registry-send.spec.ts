import { expect, test } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const QH = "22222222-2222-4222-8222-222222222222";
const mailto = "mailto:registration@aqha.org?subject=Jes%20Golden%20Registration%20Application";

const horse = {
  id: QH,
  ownerId: ME,
  name: "Jes Golden",
  breed: "Quarter Horse",
  sex: "filly",
  foaledYear: 2025,
  color: "Black",
  sire: "Golden Boi",
  dam: "Jess Mas",
  status: "breeding",
  trainer: "",
  location: "",
  description: "",
  mine: true,
  role: "lead",
  visibility: "members",
  coverImageId: null,
  registrationNumber: "",
  owned: false,
  registryDocumented: false,
  ownershipStatus: "unverified",
  disclaimer: "Stayblz does not establish legal ownership. Ownership is recorded by The Jockey Club (Thoroughbreds) and AQHA (Quarter Horses).",
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
  images: [],
  records: [],
  owner: { id: ME, name: "Jason", headline: "Owner", isFollowing: false, me: true },
};

const docs = {
  breed: "Quarter Horse",
  registry: "AQHA",
  groups: [
    {
      category: "registration",
      documents: [
        {
          key: "aqha_registration_application",
          title: "REGISTRATION APPLICATION",
          whoSigns: "Owner of the dam at foaling.",
          notarizationRequired: false,
          submission: {
            methods: [
              { type: "mail", address: "AQHA, P.O. Box 200, Amarillo, TX 79168", notes: "Mail the signed application if you are not emailing it.", steps: ["Mail to AQHA, P.O. Box 200, Amarillo, TX 79168"] },
              { type: "email", to: "registration@aqha.org", mailto, notes: "Scanned application emailed to registration@aqha.org.", steps: ["Email the signed application to registration@aqha.org"] },
            ],
            methodTypes: ["email", "mail"],
            steps: ["Email the signed application to registration@aqha.org", "Or mail it to AQHA, P.O. Box 200, Amarillo, TX 79168"],
            email: "registration@aqha.org",
            mailAddress: "AQHA, P.O. Box 200, Amarillo, TX 79168",
          },
          fees: [{ label: "Registration: Foaling date to 7 month birthdate", amountUsd: 50, memberOrNot: "member" }],
          feeNote: null,
          prefill: { total: 29, filled: 6, missing: [] },
          filing: { status: "submitted", method: "email", submittedOn: "2026-12-12", trackingNumber: null },
        },
      ],
    },
    {
      category: "transfer",
      documents: [
        {
          key: "aqha_transfer_report",
          title: "TRANSFER REPORT",
          whoSigns: "The recorded owner signs.",
          notarizationRequired: false,
          submission: {
            methods: [
              { type: "mail", address: "AQHA, P.O. Box 200, Amarillo, TX 79168", notes: "The original certificate must be mailed.", steps: ["Mail to AQHA, P.O. Box 200, Amarillo, TX 79168"] },
            ],
            methodTypes: ["mail"],
            steps: ["Mail to AQHA, P.O. Box 200, Amarillo, TX 79168"],
            mailAddress: "AQHA, P.O. Box 200, Amarillo, TX 79168",
            email: null,
          },
          fees: [{ label: "Transfer fee", amountUsd: 40, memberOrNot: "member" }],
          feeNote: null,
          prefill: { total: 27, filled: 5, missing: [] },
          filing: null,
        },
      ],
    },
  ],
};

test("AQHA email and mail-only send options fit and do not overflow", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("404")) problems.push(message.text());
  });
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" } } });
    }
    if (path === "/api/features") return route.fulfill({ json: { registryDocumentCenter: true, registryFilings: false, breedConfirmation: false, filingWizard: false } });
    if (path === `/api/community/horses/${QH}`) return route.fulfill({ json: { horse } });
    if (path.startsWith(`/api/community/horses/${QH}/posts`)) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/my-horses/${QH}/registry-documents`) return route.fulfill({ json: docs });
    if (path === `/api/my-horses/${QH}/documents`) return route.fulfill({ json: { documents: [] } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });

  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const settle = async () => {
    await page.addStyleTag({ content: "*, *::before, *::after { animation: none !important; transition: none !important; }" });
  };

  for (const size of [
    { width: 1440, height: 900 },
    { width: 1280, height: 800 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await page.goto(`/community/horses/${QH}`);
    await page.getByRole("button", { name: /Registration Application/ }).click();
    await expect(page.locator(".dc-send-card")).toHaveCount(2);
    await expect(page.locator(".dc-send-card").nth(0)).toHaveAttribute("aria-label", "Email");
    await expect(page.locator(".dc-send-card").nth(1)).toHaveAttribute("aria-label", "Mail");
    await expect(page.locator(".dc-send-card[aria-pressed='true']")).toHaveCount(0);
    await page.getByRole("button", { name: "Email", exact: true }).click();
    await expect(page.getByRole("link", { name: "Open email" })).toHaveAttribute("href", mailto);
    await expect(page.getByRole("link", { name: "Open email" })).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(page.getByText("Sent by email on 2026-12-12")).toBeVisible();
    await expect(page.getByText("Tracking")).toHaveCount(0);
    expect(await page.getByRole("button", { name: "Email", exact: true }).evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    expect(await overflow()).toBeLessThanOrEqual(1);
    if (size.width === 1280 || size.width === 390) {
      await page.getByRole("heading", { name: "Where to send it" }).evaluate((node) => node.scrollIntoView({ block: "center" }));
      await settle();
      await page.screenshot({ path: `/opt/cursor/artifacts/dc-email-${size.width}.png` });
      await page.getByRole("heading", { name: "Your filing record" }).evaluate((node) => node.scrollIntoView({ block: "center" }));
      await settle();
      await page.screenshot({ path: `/opt/cursor/artifacts/dc-sent-${size.width}.png` });
    }

    await page.getByRole("button", { name: "All forms" }).click();
    await page.getByRole("button", { name: /Transfer Report/ }).click();
    await expect(page.getByRole("button", { name: "Email", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Mail", exact: true })).toHaveCount(0);
    await expect(page.getByText("AQHA, P.O. Box 200, Amarillo, TX 79168")).toBeVisible();
    await expect(page.getByText("The original certificate must be mailed.")).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(1);
    if (size.width === 1280 || size.width === 390) {
      await page.getByRole("heading", { name: "Where to send it" }).evaluate((node) => node.scrollIntoView({ block: "center" }));
      await settle();
      await page.screenshot({ path: `/opt/cursor/artifacts/dc-mail-${size.width}.png` });
    }
  }

  expect(problems).toEqual([]);
});
