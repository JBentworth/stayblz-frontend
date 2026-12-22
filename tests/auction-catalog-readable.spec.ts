import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

const sale = {
  id: "sale-readable",
  name: "September Yearling Sale",
  house: "Example House",
  breed: "thoroughbred",
  year: 2026,
  start_date: "2026-09-12",
  end_date: "2026-09-14",
  hip_count: 2,
};

const hips = [
  {
    id: "hip-1",
    hip: "12",
    horse_name: "Daybreak",
    foaling_year: 2016,
    sex: "mare",
    color: "bay",
    sire: "A Very Long Sire Name That Should Truncate",
    dam: "A Very Long Dam Name That Should Truncate",
    damsire: "Example Damsire",
    consignor: "Example Creek Farm",
  },
  {
    id: "hip-2",
    hip: "13",
    horse_name: "Night Watch",
    foaling_year: 2018,
    sex: "colt",
    color: "chestnut",
    sire: "Second Sire",
    dam: "Second Dam",
    consignor: "North Farm",
  },
];

async function mock(page: Page, detail: boolean, list = false) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
  });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/auth/session") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { auctionCatalogReadable: detail, auctionListReadable: list, alertSettings: true } });
    if (path === "/api/auction/sales") return route.fulfill({ json: { sales: [sale], page: 0, pageSize: 100, more: false } });
    if (path === `/api/auction/sales/${sale.id}`) return route.fulfill({ json: { sale } });
    if (path === `/api/auction/sales/${sale.id}/hips`) return route.fulfill({ json: { hips, total: hips.length, page: 0, pageSize: 200 } });
    if (path === "/api/alerts/events") return route.fulfill({ status: 404, json: { error: "Route not found.", code: "route_not_found" } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({
        json: {
          settings: { enabled: true, chatMessages: true, chatRequests: true, paddockCalls: true, previews: true, sound: false, promptedAt: "2099-01-01T00:00:00Z", devices: 0 },
          categories: [],
          push: { available: false, publicKey: null },
        },
      });
    }
    if (path === "/api/notifications/alerts") return route.fulfill({ json: { items: [], unread: 0 } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 } });
    if (path === "/api/auction/hips/hip-1/catalog-page.pdf") {
      return route.fulfill({ status: 200, contentType: "application/pdf", headers: { "X-Catalog-Page": "5" }, body: tallCatalogPdf() });
    }
    if (path.startsWith("/api/auction/hips/")) return route.fulfill({ status: 404, json: { error: "missing" } });
    return route.fulfill({ json: {} });
  });
}

/** One tall catalog page, so a capped viewer would have to scroll inside the hip detail. */
function tallCatalogPdf() {
  const stream = "BT /F1 28 Tf 48 1520 Td (Hip 12) Tj ET\nBT /F1 18 Tf 48 1480 Td (Daybreak) Tj ET\nBT /F1 18 Tf 48 80 Td (Catalog page foot) Tj ET";
  const objects = [
    "1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n",
    "2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n",
    "3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 1600] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>endobj\n",
    `4 0 obj<< /Length ${stream.length} >>stream\n${stream}\nendstream\nendobj\n`,
    "5 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj\n",
  ];
  let body = "%PDF-1.1\n";
  const offsets = [0];
  for (const object of objects) {
    offsets.push(body.length);
    body += object;
  }
  const xref = body.length;
  body += `xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}`;
  body += `trailer<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body);
}

async function innerVerticalScrollers(page: Page) {
  return page.evaluate(() => {
    const detail = document.querySelector(".lc-hip-page, .lc-hip-sheet");
    const root = detail ?? document.body;
    const sheet = (node: Element) => node.classList.contains("sl-dialog-body") || (node.classList.contains("sl-dialog") && Boolean(node.closest(".lc-hip-sheet")));
    return [...root.querySelectorAll("*")].flatMap((node) => {
      if (sheet(node)) return [];
      const style = getComputedStyle(node);
      const scrolls = /(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1;
      return scrolls ? [String(node.className || node.tagName)] : [];
    });
  });
}

test("the sale list stays on the previous hip cards while hip detail keeps the catalog layout", async ({ page }) => {
  await mock(page, true, false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/auctions/${sale.id}?ref=alert:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`);
  await expect(page.getByRole("heading", { name: "September Yearling Sale" })).toBeVisible();
  await expect(page.locator(".lc.is-list-readable")).toHaveCount(0);
  await expect(page.getByText("Cataloged horses")).toBeVisible();
  await expect(page.getByText("Sire", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Daybreak")).toBeVisible();
  await expect(page.getByText("A Very Long Sire Name That Should Truncate × A Very Long Dam Name That Should Truncate")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, 280));
  const before = await page.evaluate(() => window.scrollY);
  await page.getByRole("button", { name: /Daybreak/ }).click();
  await expect(page.getByRole("button", { name: "Close" })).toBeVisible();
  await expect(page.locator(".lc-hip-page")).toBeVisible();
  await expect(page.locator(".lc-pdf-canvas canvas")).toBeVisible();
  expect(await innerVerticalScrollers(page)).toEqual([]);
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
});

test("a loaded catalog page stays fit to width with no inner scroll box", async ({ page }) => {
  await mock(page, true, false);
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto(`/auctions/${sale.id}`);
    await page.getByRole("button", { name: /Daybreak/ }).click();
    const canvas = page.locator(".lc-pdf-canvas canvas");
    await expect(canvas).toBeVisible();
    await expect(page.getByRole("button", { name: "Catalog page zoom Fit. Fit page" })).toBeVisible();
    const fitted = await canvas.evaluate((node) => {
      const reader = node.closest(".lc-pdf-reader");
      const viewport = node.closest(".lc-pdf-viewport");
      const style = viewport ? getComputedStyle(viewport) : null;
      return {
        canvasWidth: node.getBoundingClientRect().width,
        readerWidth: reader?.getBoundingClientRect().width ?? 0,
        canvasHeight: node.getBoundingClientRect().height,
        overflowY: style?.overflowY ?? "",
        maxHeight: style?.maxHeight ?? "",
      };
    });
    expect(fitted.canvasWidth).toBeLessThanOrEqual(fitted.readerWidth + 1);
    expect(fitted.canvasWidth).toBeGreaterThan(fitted.readerWidth - 8);
    expect(fitted.canvasHeight).toBeGreaterThan(700);
    expect(fitted.overflowY).toBe("visible");
    expect(fitted.maxHeight).toBe("none");
    expect(await innerVerticalScrollers(page)).toEqual([]);
    const info = await page.locator(".lc-hip-hero").boundingBox();
    const catalog = await page.locator(".lc-catalog").boundingBox();
    expect(info && catalog).toBeTruthy();
    if (width >= 1024) {
      expect(catalog!.x).toBeGreaterThan(info!.x + info!.width - 4);
      expect(info!.width).toBeGreaterThanOrEqual(340);
      expect(info!.width).toBeLessThanOrEqual(420);
    } else {
      expect(catalog!.y).toBeGreaterThan(info!.y + info!.height - 4);
      await page.getByRole("button", { name: "Zoom in" }).click();
      await expect(page.locator(".lc-pdf-full")).toBeVisible();
      await expect(page.locator(".lc-pdf-full").getByRole("button", { name: "Close" })).toBeVisible();
      await page.locator(".lc-pdf-full").getByRole("button", { name: "Close" }).click();
      await expect(page.locator(".lc-pdf-full")).toHaveCount(0);
    }
    await page.getByRole("button", { name: "Close" }).click();
  }
});

test("the previous hip list stays clear at phone, tablet, and desktop widths", async ({ page }) => {
  await mock(page, true, false);
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto(`/auctions/${sale.id}`);
    await expect(page.getByText("Cataloged horses")).toBeVisible();
    await expect(page.locator(".lc.is-list-readable")).toHaveCount(0);
    const card = page.locator(".lc-hip").first();
    await expect(card).toBeVisible();
    await expect(card.getByRole("button", { name: "Star" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    const clipped = await card.evaluate((node) => {
      const box = node.getBoundingClientRect();
      return box.left < -1 || box.right > window.innerWidth + 1;
    });
    expect(clipped).toBe(false);
  }
});

test("the readable hip list returns when its flag is on", async ({ page }) => {
  await mock(page, true, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/auctions/${sale.id}`);
  await expect(page.locator(".lc.is-list-readable")).toBeVisible();
  await expect(page.getByText("Cataloged horses")).toHaveCount(0);
  await expect(page.getByText("Sire", { exact: true }).first()).toBeVisible();
});

test("the readable catalog stays off when the flag is off", async ({ page }) => {
  await mock(page, false, false);
  await page.goto(`/auctions/${sale.id}`);
  await expect(page.getByText("Daybreak")).toBeVisible();
  await expect(page.locator(".lc.is-list-readable")).toHaveCount(0);
  await expect(page.getByText("Sire", { exact: true })).toHaveCount(0);
});
