import { expect, test, type Page } from "@playwright/test";

const ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PHOTO = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const listing = {
  id: ID,
  name: "Gold Furlong",
  sire: "Into Mischief",
  dam: "Leslie's Lady",
  breed: "thoroughbred",
  discipline: "flat-racing",
  type: "yearling",
  gender: "colt",
  color: "chestnut",
  age: 2,
  foaledYear: 2024,
  heightIn: 62,
  location: "Lexington, Kentucky",
  price: 45000,
  description: "A balanced colt with a quiet mind.",
  photoUrl: `/api/public/marketplace/photos/${PHOTO}`,
  photos: [{ id: PHOTO, url: `/api/public/marketplace/photos/${PHOTO}` }],
  documents: [{ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", name: "Coggins.pdf", size: 12000 }],
  repository: { papersOnFile: true },
  verifiedFacts: ["Papers reviewed"],
  sellerName: "Bluegrass Farm",
  sellerHandle: "bluegrass",
  featured: false,
  createdAt: "2026-12-23T00:00:00.000Z",
  shareUrl: `https://stayblz-app.com/share/marketplace/${ID}`,
};

const SHARE_HTML = `<!doctype html><html><head><title>Gold Furlong</title></head><body>Open Graph preview</body></html>`;

async function mockGuest(page: Page) {
  const requested: string[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    requested.push(path);
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      return route.fulfill({ status: 401, json: { error: "Sign in" } });
    }
    if (path === `/api/share/marketplace/${ID}`) {
      return route.fulfill({ status: 200, contentType: "text/html", body: SHARE_HTML });
    }
    if (path === `/api/public/marketplace/listings/${ID}`) {
      return route.fulfill({ json: { listing } });
    }
    if (path === `/api/public/marketplace/photos/${PHOTO}`) {
      return route.fulfill({
        status: 200,
        contentType: "image/png",
        body: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
          "base64",
        ),
      });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  return requested;
}

test("signed-out visitors can read a marketplace listing without being sent to login", async ({ page }) => {
  const requested = await mockGuest(page);
  await page.goto(`/marketplace/${ID}`);
  await expect(page).toHaveURL(new RegExp(`/marketplace/${ID}$`));
  await expect(page.getByRole("heading", { name: "Gold Furlong" })).toBeVisible();
  expect(requested).toContain(`/api/public/marketplace/listings/${ID}`);
  expect(requested.some((path) => path.startsWith("/api/share/marketplace/"))).toBe(false);
  await expect(page.getByText("Into Mischief × Leslie's Lady")).toBeVisible();
  await expect(page.getByText("Thoroughbred", { exact: true })).toBeVisible();
  await expect(page.getByText("Colt", { exact: true })).toBeVisible();
  await expect(page.getByText("Chestnut", { exact: true })).toBeVisible();
  await expect(page.getByText("Lexington, Kentucky").first()).toBeVisible();
  await expect(page.getByText("A balanced colt with a quiet mind.")).toBeVisible();
  await expect(page.getByText("Registry papers on file")).toBeVisible();
  await expect(page.getByText("Verified owner")).toHaveCount(0);
  await expect(page.getByRole("img", { name: /Gold Furlong photo/ })).toBeVisible();
  expect(requested).toContain(`/api/public/marketplace/listings/${ID}`);
  expect(requested.filter((path) => path.startsWith("/api/share/marketplace/"))).toEqual([]);
});

test("signed-out listing never calls the Open Graph HTML share route", async ({ page }) => {
  const requested = await mockGuest(page);
  await page.goto(`/marketplace/${ID}`);
  await expect(page.getByRole("heading", { name: "Gold Furlong" })).toBeVisible();
  await expect(page.getByText("This listing couldn't be loaded")).toHaveCount(0);
  expect(requested).toContain(`/api/public/marketplace/listings/${ID}`);
  expect(requested.some((path) => path.includes("/api/share/marketplace/"))).toBe(false);
});

test("signed-out listing actions go to login with returnTo", async ({ page }) => {
  await mockGuest(page);
  const login = new RegExp(`/login\\?returnTo=${encodeURIComponent(`/marketplace/${ID}`)}`);
  await page.goto(`/marketplace/${ID}`);
  await page.getByRole("button", { name: "Message seller" }).click();
  await expect(page).toHaveURL(login);

  await page.goto(`/marketplace/${ID}`);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page).toHaveURL(login);

  await page.goto(`/marketplace/${ID}`);
  await page.getByRole("button", { name: "Make offer / Inquire" }).click();
  await expect(page).toHaveURL(login);
});

test("Share to Facebook pack copies group-safe text and offers the photo card", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await mockGuest(page);
  await page.goto(`/marketplace/${ID}`);
  await page.getByRole("button", { name: "Share to Facebook" }).click();
  const pack = page.getByRole("dialog", { name: "Share to Facebook" });
  await expect(pack).toBeVisible();
  const post = pack.getByLabel("Post text");
  await expect(post).toHaveValue(/Gold Furlong/);
  await expect(post).toHaveValue(/Into Mischief × Leslie's Lady/);
  await expect(post).toHaveValue(new RegExp(`https://stayblz-app.com/share/marketplace/${ID}`));
  await expect(post).not.toHaveValue(/for sale/i);
  await expect(post).not.toHaveValue(/\$/);
  await pack.getByRole("button", { name: "Copy post & link" }).click();
  await expect(pack.getByRole("button", { name: "Copied" })).toBeVisible();
  await expect(pack.getByText("Copied", { exact: true })).toHaveCount(1);
  await expect(pack.getByRole("status").filter({ hasText: /^Copied$/ })).toHaveCount(0);
  await expect(pack.locator(".fsp-ok")).toHaveCount(0);
  await expect(pack.getByRole("img", { name: /Stayblz photo card preview/ })).toBeVisible();
  await expect(pack.getByRole("button", { name: "Download graphic (PNG)" })).toBeEnabled();
  await expect(pack.getByRole("link", { name: "Share to Facebook" })).toHaveAttribute(
    "href",
    `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(`https://stayblz-app.com/share/marketplace/${ID}`)}`,
  );
});

test("public listing stays within the viewport at phone and desktop widths", async ({ page }) => {
  await mockGuest(page);
  await page.goto(`/marketplace/${ID}`);
  await expect(page.getByRole("heading", { name: "Gold Furlong" })).toBeVisible();
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  }
});
