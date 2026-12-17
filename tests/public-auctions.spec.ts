import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";

const sales = [
  { id: "keeneland-sep", name: "September Yearling Sale", houseName: "Keeneland", breed: "TB", year: 2027, startDate: "2027-09-13", endDate: "2027-09-25", location: "Lexington, Kentucky", country: "US", catalogUrl: "https://www.keeneland.com/sales/2027/18/september-yearling-sale/about/", when: "upcoming" },
  { id: "heritage-winter", name: "Winter Mixed Sale", houseName: "Heritage Place", breed: "QH", year: 2027, startDate: "2027-01-14", endDate: "2027-01-16", location: "Oklahoma City, Oklahoma", country: "US", catalogUrl: "https://heritageplace.com/services/49th-annual-winter-mixed-sale/", listedHips: 1063, when: "upcoming" },
  { id: "tqha", name: "TQHA Annual Yearling Sale", houseName: "Texas Quarter Horse Association", breed: "QH", year: 2027, startDate: "2027-07-30", endDate: "2027-07-31", location: "San Antonio, Texas", country: "US", catalogUrl: "https://www.tqha.com/events/annual-yearling-sale/", when: "upcoming" },
  { id: "los-al", name: "Los Alamitos Equine Sale", houseName: "Los Alamitos Equine Sale", breed: "QH", year: 2026, startDate: "2026-10-03", endDate: "2026-10-04", location: "", country: "US", catalogUrl: "https://www.losalamitosequinesale.com/", when: "past", house: { name: "Los Alamitos Equine Sale", websiteUrl: "https://www.losalamitosequinesale.com", phone: "714-236-1755", email: "office@pcqhra.com", address: "Los Alamitos Race Course, Cypress, California", mailingAddress: "P.O. Box 919, Los Alamitos, CA 90720" } },
  { id: "heritage-fall", name: "Fall Mixed Sale", houseName: "Heritage Place", breed: "QH", year: 2026, startDate: "2026-11-05", endDate: "2026-11-07", location: "Oklahoma City, Oklahoma", country: "US", catalogUrl: "https://heritageplace.com/", resultsUrl: "https://heritageplace.com/", hipCount: 420, when: "past" },
];

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2026-11-11T00:00:00Z", updatesPopup: false },
};

test("public auctions show thoroughbred and quarter horse sales", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/auth/me") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/auction/sales") return route.fulfill({ json: { sales, page: 0, pageSize: 100, more: false } });
    if (path.startsWith("/api/messages")) return route.fulfill({ json: { personal: 0, alerts: [], alertsUnread: 0 } });
    return route.fulfill({ json: {} });
  });
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/auctions");
  await expect(page.getByText("Example preview")).toBeVisible();
  await page.getByRole("tab", { name: "By Session" }).click();
  await expect(page.getByRole("cell", { name: "Book 2" })).toBeVisible();
  await page.getByRole("tab", { name: "Ring Notes" }).click();
  await expect(page.getByRole("cell", { name: "Watch the walk. Your cap goes here." })).toBeVisible();
  await page.getByRole("tab", { name: "Shortlist" }).click();
  await expect(page.getByRole("cell", { name: "Example Dam" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Book 1" })).toHaveCount(0);
  await expect(page.getByRole("cell", { name: "Example Star" })).toHaveCount(1);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: "/opt/cursor/artifacts/auctions-shortlist-demo-1280.png" });
  await page.getByRole("switch", { name: "Dark mode" }).click();
  await page.screenshot({ path: "/opt/cursor/artifacts/auctions-shortlist-demo-dark-1280.png" });
  await page.getByRole("switch", { name: "Dark mode" }).click();
  await page.getByRole("button", { name: "Build Sale-Day Shortlist · $49" }).click();
  await expect(page.getByRole("dialog", { name: "Sale-Day Shortlist" })).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("heading", { name: "Next up" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Past auctions & results" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "September Yearling Sale" })).toBeVisible();
  await expect(page.getByText("Sep 13–25, 2027")).toBeVisible();
  await expect(page.getByText("Consignments TBD").first()).toBeVisible();
  await expect(page.locator('a[href*="keeneland.com"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: /September Yearling Sale/ })).toHaveAttribute("href", "/auctions/keeneland-sep");
  await expect(page.getByText("No results")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Los Alamitos Equine Sale" })).toHaveCount(0);
  await page.getByRole("tab", { name: /Quarter Horse/ }).click();
  await expect(page.getByRole("heading", { name: "Winter Mixed Sale" })).toBeVisible();
  await expect(page.getByText("Jan 14–16, 2027")).toBeVisible();
  await expect(page.getByText("1,063 horses consigned")).toBeVisible();
  await expect(page.getByRole("heading", { name: "September Yearling Sale" })).toHaveCount(0);
  await page.getByRole("button", { name: "Past", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Fall Mixed Sale" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Official results" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Fall Mixed Sale/ })).toHaveAttribute("href", "/auctions/heritage-fall");
  await expect(page.getByRole("heading", { name: "Los Alamitos Equine Sale" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Winter Mixed Sale" })).toHaveCount(0);
  await page.goto("/auctions/los-al");
  await expect(page.getByRole("heading", { name: "Los Alamitos Equine Sale", level: 1 })).toBeVisible();
  await expect(page.getByText("No catalog horses or sale results are on file yet.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Official website" })).toHaveAttribute("href", "https://www.losalamitosequinesale.com/");
  await expect(page.getByRole("link", { name: "714-236-1755" })).toHaveAttribute("href", "tel:7142361755");
  await expect(page.getByRole("link", { name: "office@pcqhra.com" })).toHaveAttribute("href", "mailto:office@pcqhra.com");
  await expect(page.getByText("P.O. Box 919, Los Alamitos, CA 90720")).toBeVisible();
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: "/opt/cursor/artifacts/auctions-contact-1280.png" });
  await page.getByRole("switch", { name: "Dark mode" }).click();
  await page.screenshot({ path: "/opt/cursor/artifacts/auctions-contact-dark-1280.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "/opt/cursor/artifacts/auctions-contact-390.png" });
  await page.getByRole("switch", { name: "Dark mode" }).click();
  await page.goto("/auctions?breed=quarter_horse");
  await page.getByRole("button", { name: "Any date", exact: true }).click();
  await page.getByLabel("Find a sale").fill("San Antonio");
  await expect(page.getByRole("heading", { name: "TQHA Annual Yearling Sale" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Winter Mixed Sale" })).toHaveCount(0);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
  await page.getByLabel("Find a sale").fill("");
  await page.getByRole("tab", { name: "All", exact: true }).click();
  await expect(page.getByRole("heading", { name: "September Yearling Sale" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "TQHA Annual Yearling Sale" })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: "/opt/cursor/artifacts/auctions-1280.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "/opt/cursor/artifacts/auctions-390.png" });
});
