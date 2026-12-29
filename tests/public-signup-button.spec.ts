import { test, expect, type Page } from "@playwright/test";

// SB-120: the public header "Sign up" button was white text on no fill in the light theme.
// A direct visit to a public page does not load layout-glass.css, so the --gx-* tokens are missing
// and the button's gradient was dropped.

test.beforeEach(async ({ page }) => {
  await page.route("**/api/auth/**", (route) =>
    route.fulfill({ status: 401, json: { error: "Not signed in." } }),
  );
});

async function openPublic(page: Page, path: string, width: number, theme: "light" | "dark") {
  await page.addInitScript((t) => {
    try {
      localStorage.setItem("stayblz.theme", t);
    } catch {
      /* storage unavailable */
    }
  }, theme);
  await page.setViewportSize({ width, height: 900 });
  await page.goto(path);
  await expect(page.locator(".pg-header").getByRole("button", { name: "Sign up" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
}

function parseColor(c: string): [number, number, number, number] {
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (!m) return c === "transparent" ? [0, 0, 0, 0] : [0, 0, 0, 1];
  const parts = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
  return [parts[0], parts[1], parts[2], parts.length > 3 ? parts[3] : 1];
}

function luminance([r, g, b]: [number, number, number, number]) {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(a: [number, number, number, number], b: [number, number, number, number]) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

async function signupPaint(page: Page) {
  return page.locator(".pg-header").getByRole("button", { name: "Sign up" }).evaluate((el) => {
    const s = getComputedStyle(el);
    return {
      color: s.color,
      backgroundColor: s.backgroundColor,
      backgroundImage: s.backgroundImage,
    };
  });
}

for (const path of ["/faq", "/messages"]) {
  for (const width of [1920, 500]) {
    for (const theme of ["light", "dark"] as const) {
      test(`SB-120: ${path} header "Sign up" has a visible fill and readable label at ${width}px (${theme})`, async ({
        page,
      }) => {
        await openPublic(page, path, width, theme);
        const paint = await signupPaint(page);
        const bg = parseColor(paint.backgroundColor);
        const fg = parseColor(paint.color);
        const gradientColors = [...paint.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].map((m) => parseColor(m[0]));
        const fillVisible = bg[3] > 0.5 || (paint.backgroundImage !== "none" && gradientColors.some((c) => c[3] > 0.5));
        expect(fillVisible, JSON.stringify(paint)).toBe(true);

        const fills = [
          ...(bg[3] > 0.5 ? [bg] : []),
          ...gradientColors.filter((c) => c[3] > 0.5),
        ];
        expect(fills.length, JSON.stringify(paint)).toBeGreaterThan(0);
        for (const fill of fills) {
          const ratio = contrast(fg, fill);
          expect(ratio, `contrast ${ratio.toFixed(2)} ${JSON.stringify(paint)}`).toBeGreaterThanOrEqual(3);
        }

        // Sibling header links stay readable against the page behind them.
        const login = page.locator(".pg-header").getByRole("button", { name: "Log in" });
        await expect(login).toBeVisible();
        const siblings = await page.evaluate(() => {
          const loginEl = [...document.querySelectorAll(".pg-header button")].find((el) => el.textContent?.trim() === "Log in")!;
          const pageBg = getComputedStyle(document.body).backgroundColor;
          const rootBg = getComputedStyle(document.querySelector(".gx-public")!).backgroundColor;
          return {
            login: getComputedStyle(loginEl).color,
            pageBg,
            rootBg,
          };
        });
        const loginColor = parseColor(siblings.login);
        const behind = parseColor(siblings.rootBg)[3] > 0.5 ? parseColor(siblings.rootBg) : parseColor(siblings.pageBg);
        if (behind[3] > 0.5) {
          const ratio = contrast(loginColor, behind);
          expect(ratio, `Log in contrast ${ratio.toFixed(2)} ${JSON.stringify(siblings)}`).toBeGreaterThanOrEqual(3);
        }
      });
    }
  }
}
