import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "570e7e6c-1294-4844-b2bd-0ebba3988eb3";
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<< /Type /Catalog >>endobj\ntrailer<< /Root 1 0 R >>\n%%EOF\n");

const horse = {
  id: HORSE,
  ownerId: ME,
  name: "Harbor Light",
  breed: "Thoroughbred",
  sex: "filly",
  foaledYear: 2024,
  color: "Bay",
  sire: "North Ledger",
  dam: "Quiet Ribbon",
  status: "breeding",
  trainer: "",
  location: "Kentucky",
  description: "",
  mine: true,
  role: "lead",
  visibility: "members",
  coverImageId: null,
  owned: false,
  registryDocumented: false,
  registrationNumber: "",
  ownershipStatus: "unverified",
  breedConfirmed: true,
  breedConfirmationNeeded: false,
  breedConfirmStatus: "confirmed",
  disclaimer: "Stayblz does not establish legal ownership.",
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
  images: [],
  records: [],
  owner: { id: ME, name: "Jason", headline: "Owner", isFollowing: false, me: true },
};

type Saved = {
  id: string;
  horseId: string;
  providerId: null;
  authorId: string;
  kind: string;
  recordOn: string;
  notes: string;
  expiresOn: null;
  shoeType: null;
  front: null;
  hind: null;
  nextDue: null;
  createdAt: string;
  files: { id: string; name: string; type: string; size: number }[];
};

async function mock(page: Page, options: { flag?: boolean; holdUpload?: boolean } = {}) {
  const saved: Saved[] = [];
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") {
      return route.fulfill({
        json: {
          horsePapersCard1230: options.flag !== false,
          registryDocumentCenter: true,
          registryFilings: true,
          breedConfirmation: true,
        },
      });
    }
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/horses/${HORSE}/records` && request.method() === "GET") {
      return route.fulfill({ json: { records: saved } });
    }
    if (path === `/api/horses/${HORSE}/records` && request.method() === "POST") {
      const body = request.postDataJSON() as { kind: string; notes: string; recordOn: string };
      const paper: Saved = {
        id: `paper-${saved.length + 1}`,
        horseId: HORSE,
        providerId: null,
        authorId: ME,
        kind: body.kind,
        recordOn: body.recordOn,
        notes: body.notes,
        expiresOn: null,
        shoeType: null,
        front: null,
        hind: null,
        nextDue: null,
        createdAt: "2026-12-30T19:00:00.000Z",
        files: [],
      };
      saved.push(paper);
      return route.fulfill({ json: { record: paper } });
    }
    const fileMatch = path.match(new RegExp(`^/api/horses/${HORSE}/records/([^/]+)/files$`));
    if (fileMatch && request.method() === "POST") {
      if (options.holdUpload) await new Promise((resolve) => setTimeout(resolve, 2500));
      const paper = saved.find((row) => row.id === fileMatch[1]);
      if (!paper) return route.fulfill({ status: 404, json: { error: "missing" } });
      paper.files = [{ id: "file-1", name: "registration.pdf", type: "application/pdf", size: PDF.length }];
      return route.fulfill({ json: { file: paper.files[0] } });
    }
    const openMatch = path.match(new RegExp(`^/api/horses/${HORSE}/records/([^/]+)/files/([^/]+)$`));
    if (openMatch && request.method() === "GET") {
      return route.fulfill({ contentType: "application/pdf", body: PDF });
    }
    if (path.endsWith("/registry-documents")) return route.fulfill({ json: { breed: "Thoroughbred", registry: "Jockey Club", groups: [] } });
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path.endsWith("/filings") || path.endsWith("/filings/documents")) return route.fulfill({ json: { documents: [], filings: [] } });
    if (request.method() === "GET") return route.fulfill({ json: {} });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
}

async function shot(page: Page, name: string) {
  await mkdir("/opt/cursor/artifacts", { recursive: true });
  await page.locator("#horse-papers").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `/opt/cursor/artifacts/${name}` });
}

for (const width of [390, 768, 1440]) {
  test(`owner papers card at ${width}`, async ({ page }) => {
    await mock(page, { holdUpload: width !== 768 });
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto(`/community/horses/${HORSE}`);
    const card = page.locator("#horse-papers");
    await expect(card.getByRole("heading", { name: "Papers" })).toBeVisible();
    await expect(card.getByText("No papers saved yet. Upload a photo or PDF.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Registration & papers" })).toBeVisible();
    if (width !== 768) await shot(page, `horse-papers-empty-${width}.png`);

    const upload = card.getByRole("button", { name: "Upload papers" });
    await expect(upload).toBeVisible();
    const chooser = page.waitForEvent("filechooser");
    await upload.click();
    const fileChooser = await chooser;
    await fileChooser.setFiles({ name: "registration.pdf", mimeType: "application/pdf", buffer: PDF });
    if (width !== 768) {
      await expect(card.getByText("Saving papers")).toBeVisible();
      await shot(page, `horse-papers-uploading-${width}.png`);
    }
    await expect(card.getByRole("button", { name: "Registration papers" }).first()).toBeVisible();
    await expect(card.getByText("Dec 30, 2026")).toBeVisible();
    await expect(card.getByRole("button", { name: "View", exact: true })).toBeVisible();
    await expect(card.getByRole("button", { name: "Download" })).toBeVisible();
    await expect(card.getByRole("button", { name: "Delete" })).toBeVisible();
    if (width !== 768) await shot(page, `horse-papers-saved-${width}.png`);

    await page.getByRole("button", { name: "Registration & papers" }).click();
    await expect(page.getByRole("link", { name: "Upload and store papers" })).toBeVisible();
    const overflow = await card.evaluate((node) => node.scrollWidth - node.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
}

test("papers card stays hidden when the flag is off, and a visitor does not see it", async ({ page }) => {
  await mock(page, { flag: false });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByRole("heading", { name: "Harbor Light" })).toBeVisible();
  await expect(page.locator("#horse-papers")).toHaveCount(0);
});
