import { test, expect, type Page } from "@playwright/test";

// SB-117 / SB-118 / SB-119: public /faq heading "questions.", the public footer "Read the race.",
// and the sticky header + phone category row on a scrolled /faq.
// A direct visit to a public page does not load layout-glass.css, so the --gx-* tokens are missing there.

test.beforeEach(async ({ page }) => {
  await page.route("**/api/auth/**", (route) =>
    route.fulfill({ status: 401, json: { error: "Not signed in." } }),
  );
});

async function openFaq(page: Page, width: number, theme: "light" | "dark") {
  await page.addInitScript((t) => {
    try {
      localStorage.setItem("stayblz.theme", t);
    } catch {
      /* storage unavailable */
    }
  }, theme);
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/faq");
  await expect(page.locator(".faq-intro h1")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
}

/** The text paints if its fill colour is visible, or if it is clipped to a painted gradient/background. */
async function paintedText(page: Page, selector: string) {
  return page.locator(selector).evaluate((el) => {
    const s = getComputedStyle(el);
    const alpha = (c: string) => {
      const m = c.match(/rgba?\(([^)]+)\)/);
      if (!m) return c === "transparent" ? 0 : 1;
      const parts = m[1].split(/[,\s/]+/).filter(Boolean);
      return parts.length > 3 ? Number(parts[3]) : 1;
    };
    const fill = s.webkitTextFillColor || s.color;
    const fillVisible = alpha(fill) > 0 && alpha(s.color) > 0;
    const clip = s.backgroundClip || s.webkitBackgroundClip;
    const bgPainted =
      (s.backgroundImage && s.backgroundImage !== "none") || alpha(s.backgroundColor) > 0;
    return {
      visible: fillVisible || (clip === "text" && bgPainted),
      fill,
      color: s.color,
      clip,
      backgroundImage: s.backgroundImage,
    };
  });
}

async function backgroundAlpha(page: Page, selector: string) {
  return page.locator(selector).evaluate((el) => {
    const c = getComputedStyle(el).backgroundColor;
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return { color: c, alpha: c === "transparent" ? 0 : 1 };
    const parts = m[1].split(/[,\s/]+/).filter(Boolean);
    return { color: c, alpha: parts.length > 3 ? Number(parts[3]) : 1 };
  });
}

for (const width of [1920, 500]) {
  for (const theme of ["light", "dark"] as const) {
    test(`SB-117/SB-118: /faq "questions." and footer "Read the race." paint at ${width}px (${theme})`, async ({
      page,
    }) => {
      await openFaq(page, width, theme);
      const heading = page.locator(".faq-intro h1 em");
      await expect(heading).toHaveText("questions.");
      const h = await paintedText(page, ".faq-intro h1 em");
      expect(h.visible, JSON.stringify(h)).toBe(true);

      const footer = page.locator(".ld-public-footer-top em");
      await footer.scrollIntoViewIfNeeded();
      await expect(footer).toHaveText("Read the race.");
      const f = await paintedText(page, ".ld-public-footer-top em");
      expect(f.visible, JSON.stringify(f)).toBe(true);
    });
  }

  test(`SB-118: signed-out /messages footer "Read the race." paints at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/messages");
    const footer = page.locator(".ld-public-footer-top em");
    await expect(footer).toHaveText("Read the race.");
    const f = await paintedText(page, ".ld-public-footer-top em");
    expect(f.visible, JSON.stringify(f)).toBe(true);
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`SB-119: scrolled /faq at 500px has opaque sticky header and category row (${theme})`, async ({
    page,
  }) => {
    await openFaq(page, 500, theme);
    await page.evaluate(() => window.scrollTo(0, 900));
    await page.waitForTimeout(300);

    const header = await backgroundAlpha(page, ".ld-header.pg-header");
    expect(header.alpha, `header background ${header.color}`).toBe(1);
    const index = await backgroundAlpha(page, ".faq-index");
    expect(index.alpha, `category row background ${index.color}`).toBe(1);

    const geometry = await page.evaluate(() => {
      const h = document.querySelector(".ld-header.pg-header")!.getBoundingClientRect();
      const i = document.querySelector(".faq-index")!.getBoundingClientRect();
      const hz = Number(getComputedStyle(document.querySelector(".ld-header.pg-header")!).zIndex);
      const iz = Number(getComputedStyle(document.querySelector(".faq-index")!).zIndex);
      // Sample the middle of the header and of the category row: the topmost element there must be
      // the sticky bar itself (or inside it), never a scrolled question underneath.
      const inHeader = document.elementFromPoint(innerWidth / 2, h.top + h.height / 2);
      const inIndex = document.elementFromPoint(i.left + 4, i.top + i.height / 2);
      return {
        headerTop: h.top,
        headerBottom: h.bottom,
        indexTop: i.top,
        hz,
        iz,
        headerHit: !!inHeader?.closest(".ld-header.pg-header"),
        indexHit: !!inIndex?.closest(".faq-index"),
      };
    });
    expect(geometry.headerTop).toBe(0);
    expect(geometry.hz).toBeGreaterThan(geometry.iz);
    // No strip between the header and the pinned category row where questions could show.
    expect(geometry.indexTop).toBeLessThanOrEqual(geometry.headerBottom);
    expect(geometry.headerHit).toBe(true);
    expect(geometry.indexHit).toBe(true);
  });
}
