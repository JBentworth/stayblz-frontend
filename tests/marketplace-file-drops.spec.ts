import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const DROPS = ["Drop PPE / vet report", "Drop X-rays", "Drop scope report"] as const;
const ARTIFACTS = "/opt/cursor/artifacts";

async function mockSeller(page: Page, theme: "light" | "dark" = "light") {
  const files = new Map<string, { name: string; size: number }>();
  let next = 0;
  await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") {
      return route.fulfill({
        json: { user: { id: ME, username: "demo", displayName: "Demo Owner", role: "member" }, passSeconds: 3600 },
      });
    }
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/ai/status") {
      return route.fulfill({
        json: {
          available: true,
          configured: true,
          subscribed: true,
          complimentary: true,
          hasConsent: true,
          hasPaymentMethod: true,
          usage: { used: 1, included: 100, remaining: 99, overage: 0, byFeature: [] },
        },
      });
    }
    if (path === "/api/marketplace/listings" && method === "GET") return route.fulfill({ json: { listings: [], more: false } });
    if (path === "/api/marketplace/limits") {
      return route.fulfill({ json: { videoBytes: 100 * 1024 * 1024, videoSeconds: 180, photos: 8, videos: 3, documents: 5 } });
    }
    if (path === "/api/marketplace/uploads" && method === "POST") {
      const id = `up-${++next}`;
      const name = url.searchParams.get("name") ?? "document.pdf";
      const body = route.request().postDataBuffer() ?? Buffer.alloc(0);
      files.set(id, { name, size: body.length });
      return route.fulfill({
        status: 201,
        json: { file: { id, kind: "document", width: null, height: null, name, size: body.length } },
      });
    }
    const drop = path.match(/^\/api\/marketplace\/uploads\/([^/]+)\/remove$/);
    if (drop) return route.fulfill({ json: { ok: true } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/community/me") {
      return route.fulfill({
        json: {
          settings: { headline: "", inventoryVisibility: "members", showEarnings: true, listed: true },
          person: {
            id: ME,
            name: "Demo Owner",
            headline: "",
            me: true,
            horses: 0,
            starts: 0,
            wins: 0,
            earningsCents: 0,
            followers: 0,
            followingCount: 0,
            posts: 0,
            isFollowing: false,
            followsYou: false,
            inventoryOpen: true,
          },
        },
      });
    }
    return route.fulfill({ json: {} });
  });
  return files;
}

async function openListDialog(page: Page) {
  await page.goto("/marketplace");
  await page.getByRole("button", { name: "List a horse" }).first().click();
  const dialog = page.getByRole("dialog", { name: "List a horse" });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
}

test("repository file rows hide the native picker and keep PDF browse, drop, name, and remove", async ({ page }) => {
  await mockSeller(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  const dialog = await openListDialog(page);

  for (const label of DROPS) {
    const input = dialog.getByLabel(label);
    await expect(input).toHaveAttribute("accept", "application/pdf");
    await expect(input).toHaveJSProperty("type", "file");
    const row = dialog.locator(".mc-file").filter({ has: page.getByLabel(label) });
    await expect(row).toBeVisible();
    await expect(row).toContainText(label);
    await expect(row.locator(".mc-file-hint-drag")).toHaveText("PDF · click to browse or drop a file");
    const look = await input.evaluate((node) => {
      const style = getComputedStyle(node);
      return { opacity: style.opacity, native: (node as HTMLInputElement).files?.length ?? 0 };
    });
    expect(look.opacity).toBe("0");
    const box = await row.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    const chrome = await row.evaluate((node) => {
      const style = getComputedStyle(node);
      return { border: style.borderTopStyle, width: style.borderTopWidth, bg: style.backgroundColor };
    });
    expect(chrome.border).toBe("dashed");
    expect(chrome.width).not.toBe("0px");
    expect(chrome.bg).not.toBe("rgba(0, 0, 0, 0)");
  }

  await expect(dialog.getByText("Choose File")).toHaveCount(0);
  await expect(dialog.getByText("No file chosen")).toHaveCount(0);

  await dialog.getByLabel("Drop PPE / vet report").setInputFiles({ name: "ppe-report.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(dialog.locator(".mc-file").filter({ hasText: "Drop PPE / vet report" })).toContainText("ppe-report.pdf");
  mkdirSync(ARTIFACTS, { recursive: true });
  await dialog.locator(".mc-file-stack").screenshot({ path: `${ARTIFACTS}/marketplace-file-drops-picked-1280-light.png` });
  await expect(dialog.getByRole("button", { name: "PPE / Vet", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.locator(".mc-file-clear")).toHaveAttribute("aria-label", "Remove ppe-report.pdf");

  const xray = dialog.locator(".mc-file").filter({ has: page.getByLabel("Drop X-rays") });
  const dropped = await page.evaluateHandle((bytes) => {
    const data = new DataTransfer();
    data.items.add(new File([Uint8Array.from(bytes)], "xrays.pdf", { type: "application/pdf" }));
    return data;
  }, [...PDF]);
  await xray.dispatchEvent("dragover", { dataTransfer: dropped });
  await expect(xray).toHaveClass(/is-drag/);
  await xray.dispatchEvent("drop", { dataTransfer: dropped });
  await expect(xray).toContainText("xrays.pdf");
  await expect(dialog.getByRole("button", { name: "X-rays", exact: true })).toHaveAttribute("aria-pressed", "true");

  await dialog.getByLabel("Drop scope report").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not a pdf") });
  await expect(dialog.getByRole("alert")).toContainText("isn't a PDF");

  await dialog.locator(".mc-file").filter({ hasText: "Drop PPE / vet report" }).locator(".mc-file-clear").click();
  await expect(dialog.locator(".mc-file").filter({ hasText: "Drop PPE / vet report" })).not.toContainText("ppe-report.pdf");
  await expect(dialog.locator(".mc-file").filter({ hasText: "Drop PPE / vet report" }).locator(".mc-file-clear")).toHaveCount(0);
});

for (const theme of ["light", "dark"] as const) {
  for (const width of [390, 1280] as const) {
    test(`repository file rows fit ${width}px ${theme}`, async ({ page }) => {
      mkdirSync(ARTIFACTS, { recursive: true });
      await mockSeller(page, theme);
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      const dialog = await openListDialog(page);
      const stack = dialog.locator(".mc-file-stack");
      await stack.scrollIntoViewIfNeeded();
      await expect(stack).toBeVisible();
      for (const label of DROPS) {
        const row = dialog.locator(".mc-file").filter({ has: page.getByLabel(label) });
        await expect(row).toBeVisible();
        const box = await row.boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
        expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width + 1);
      }
      await expect(dialog.getByText("Choose File")).toHaveCount(0);
      await expect(dialog.getByText("No file chosen")).toHaveCount(0);
      await noOverflow(page);
      await stack.screenshot({ path: `${ARTIFACTS}/marketplace-file-drops-${width}-${theme}.png` });
      await dialog.screenshot({ path: `${ARTIFACTS}/marketplace-list-dialog-${width}-${theme}.png` });
    });
  }
}
