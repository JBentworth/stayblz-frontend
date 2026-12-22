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
  hip_count: 1,
};

const hips = [
  {
    id: "hip-1",
    hip: "12",
    horse_name: "Daybreak",
    foaling_year: 2025,
    sex: "colt",
    color: "bay",
    sire: "Sire Name",
    dam: "BH INXS",
    damsire: "Damsire",
    consignor: "Example Creek Farm",
  },
];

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

async function mock(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
  });
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { auctionCatalogReadable: true, hipAnalysisGemini: true, alertSettings: true } });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: true, complimentary: true, subscribed: true, hasConsent: true, configured: true } });
    if (path === "/api/auction/sales") return route.fulfill({ json: { sales: [sale], page: 0, pageSize: 100, more: false } });
    if (path === `/api/auction/sales/${sale.id}`) return route.fulfill({ json: { sale } });
    if (path === `/api/auction/sales/${sale.id}/hips`) return route.fulfill({ json: { hips, total: hips.length, page: 0, pageSize: 200 } });
    if (path === "/api/ai/hip-analysis") {
      return route.fulfill({
        json: {
          source: "gemini",
          pedigreePageRundown: "Daybreak is a 2025 bay colt by Sire Name out of BH INXS. The catalog page lists the family in black type and notes the consignor as Example Creek Farm. This rundown is long enough to fill the pedigree card on a phone.",
          raceRecord: "Unraced (2026 foal).",
          sireAndFee: "Sire Name stands for $25,000.",
          dams: "1st dam: 1st dam BH INXS SI 108. 2nd dam Sample Second.",
          estimatedValue: "$18,000-$24,000",
          estimatedValueWhy: ["Family sales support the range."],
          familySalesHistory: [{ horse: "BH INXS", relation: "dam", sale: "Keeneland", year: "2024", price: "$40,000", sourced: true }],
          jobStatus: "done",
          pendingSections: [],
        },
      });
    }
    if (path === "/api/auction/hips/hip-1/catalog-page.pdf") {
      return route.fulfill({ status: 200, contentType: "application/pdf", headers: { "X-Catalog-Page": "5" }, body: tallCatalogPdf() });
    }
    if (path.startsWith("/api/auction/hips/")) return route.fulfill({ status: 404, json: { error: "missing" } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({ json: { settings: { enabled: true, promptedAt: "2099-01-01T00:00:00Z", devices: 0 }, categories: [], push: { available: false, publicKey: null } } });
    }
    if (path === "/api/notifications/alerts") return route.fulfill({ json: { items: [], unread: 0 } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 } });
    if (path === "/api/alerts/events") return route.fulfill({ status: 404, json: { error: "Route not found." } });
    return route.fulfill({ json: {} });
  });
}

test("phone hip analysis keeps the Hip Detail bar off the rundown and shows one 1st dam label", async ({ page }) => {
  await mock(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/auctions/${sale.id}`);
  await page.getByRole("button", { name: /Daybreak/ }).click();
  await expect(page.locator(".lc-hip-page")).toBeVisible();
  await page.getByRole("button", { name: "Analyze Hip with AI" }).click();
  await expect(page.getByRole("heading", { name: "Hip analysis" })).toBeVisible();
  await expect(page.getByText("1st dam BH INXS SI 108. 2nd dam Sample Second.")).toBeVisible();
  await expect(page.getByText("1st dam: 1st dam")).toHaveCount(0);

  const rundown = page.locator(".lc-hip-ai-card").filter({ hasText: "Pedigree Page Rundown" });
  await rundown.scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    const card = [...document.querySelectorAll(".lc-hip-ai-card")].find((node) => /Pedigree Page Rundown/i.test(node.textContent || ""));
    if (!card) return;
    const box = card.getBoundingClientRect();
    window.scrollBy(0, box.top - window.innerHeight / 2 + 24);
  });

  const layout = await page.evaluate(() => {
    const head = document.querySelector(".lc-hip-head")?.getBoundingClientRect();
    const header = document.querySelector(".gx-header")?.getBoundingClientRect();
    const card = [...document.querySelectorAll(".lc-hip-ai-card")].find((node) => /Pedigree Page Rundown/i.test(node.textContent || ""));
    const copy = card?.querySelector(".ai-copy, .lc-hip-ai-points, .lc-hip-ai-missing");
    const copyBox = copy?.getBoundingClientRect();
    const mid = document.elementFromPoint(195, Math.round(window.innerHeight / 2));
    const bodyHeight = document.body.getBoundingClientRect().height;
    return {
      bodyHeight,
      scrollHeight: document.documentElement.scrollHeight,
      headTop: head?.top ?? -1,
      headBottom: head?.bottom ?? -1,
      headerBottom: header?.bottom ?? -1,
      copyTop: copyBox?.top ?? -1,
      midText: (mid?.textContent || "").slice(0, 80),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });

  expect(layout.bodyHeight).toBeGreaterThan(layout.scrollHeight - 2);
  expect(layout.headTop).toBeGreaterThanOrEqual(layout.headerBottom - 1);
  expect(layout.headBottom).toBeLessThan(220);
  expect(layout.copyTop).toBeGreaterThan(layout.headBottom - 1);
  expect(layout.midText).not.toMatch(/Hip Detail/i);
  expect(layout.overflow).toBeLessThanOrEqual(1);
  await expect(page.getByRole("button", { name: "Close" })).toBeVisible();
});
