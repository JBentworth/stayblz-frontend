import { expect, type Page, type Response } from "@playwright/test";
import { isAllowedConsoleError } from "./console-allowlist";

export const ERROR_BOUNDARY = [
  "Something went wrong",
  "This page hit a problem on our side",
  "Stayblz page error",
];

export type PageGuard = {
  pageErrors: string[];
  consoleErrors: string[];
  api5xx: string[];
};

export function attachGuards(page: Page): PageGuard {
  const guard: PageGuard = { pageErrors: [], consoleErrors: [], api5xx: [] };
  page.on("pageerror", (error) => {
    guard.pageErrors.push(error.message);
  });
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (!isAllowedConsoleError(text)) guard.consoleErrors.push(text);
  });
  page.on("response", (response) => {
    const url = response.url();
    let api = false;
    try {
      const parsed = new URL(url);
      api = parsed.hostname === "api.stayblz-app.com" || parsed.pathname === "/api" || parsed.pathname.startsWith("/api/");
    } catch {
      api = false;
    }
    if (api && response.status() >= 500) guard.api5xx.push(`${response.status()} ${url}`);
  });
  return guard;
}

export async function assertHealthy(page: Page, guard: PageGuard, response: Response | null, label: string) {
  expect(response, `${label} navigation`).toBeTruthy();
  expect(response!.status(), `${label} status`).toBeGreaterThanOrEqual(200);
  expect(response!.status(), `${label} status`).toBeLessThan(300);
  await expect(page.getByText("Opening Stayblz…")).toHaveCount(0, { timeout: 20_000 });
  for (const text of ERROR_BOUNDARY) {
    await expect(page.getByText(text, { exact: false }), `${label} error boundary`).toHaveCount(0);
  }
  expect(guard.pageErrors, `${label} uncaught page errors`).toEqual([]);
  expect(guard.consoleErrors, `${label} console errors`).toEqual([]);
  expect(guard.api5xx, `${label} API 5xx`).toEqual([]);
}

export async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "horizontal overflow at 390px").toBeLessThanOrEqual(1);
}

export async function visit(page: Page, path: string) {
  const guard = attachGuards(page);
  const response = await page.goto(path, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
  return { guard, response };
}

export async function scrollSheet(page: Page, sheet: ReturnType<Page["locator"]>, phone: boolean) {
  const box = await sheet.boundingBox();
  expect(box, "sheet box").toBeTruthy();
  const x = box!.x + box!.width / 2;
  const y = box!.y + Math.min(box!.height * 0.7, box!.height - 8);
  if (phone) {
    const session = await page.context().newCDPSession(page);
    await session.send("Input.synthesizeScrollGesture", {
      x,
      y,
      yDistance: -900,
      gestureSourceType: "touch",
      speed: 1200,
    });
  } else {
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 900);
  }
}

export function isPhone(page: Page) {
  return (page.viewportSize()?.width ?? 1440) <= 390;
}

export async function waitForSheetFit(page: Page, dialog: ReturnType<Page["getByRole"]>) {
  const viewport = page.viewportSize()!;
  await expect
    .poll(async () => {
      const box = await dialog.boundingBox();
      if (!box) return false;
      return box.x >= -1 && box.y >= -1 && box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height + 1;
    }, { timeout: 5_000 })
    .toBe(true);
}
