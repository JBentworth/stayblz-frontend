import { expect, test } from "@playwright/test";

function channel(value: number) {
  const scaled = value / 255;
  return scaled <= 0.04045 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

function luminance(color: string) {
  const [r, g, b] = (color.match(/[\d.]+/g) ?? []).map(Number);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(foreground: string, background: string) {
  const lighter = Math.max(luminance(foreground), luminance(background));
  const darker = Math.min(luminance(foreground), luminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}

async function pairContrast(page: import("@playwright/test").Page, selector: string) {
  return page.locator(selector).first().evaluate((element) => {
    const style = getComputedStyle(element);
    let node: HTMLElement | null = element;
    let background = style.backgroundColor;
    while (node && (background === "rgba(0, 0, 0, 0)" || background === "transparent")) {
      node = node.parentElement;
      background = node ? getComputedStyle(node).backgroundColor : "rgb(255, 255, 255)";
    }
    return { color: style.color, background, fontSize: style.fontSize, lineHeight: style.lineHeight };
  });
}

test("a running hip analysis keeps the shield spinner at 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tests/hip-analysis-panel.html?theme=dark&running=1");
  await expect(page.getByRole("status").filter({ hasText: "Filling in the researched sections…" })).toBeVisible();
  await expect(page.locator(".ai-brief-crest").first()).toBeVisible();
  await expect(page.getByText("Hip 6 by Jackie's Warrior out of Heavenly Tap.")).toBeVisible();
  await page.screenshot({ path: "/opt/cursor/artifacts/hip-analysis-phone-390.png", fullPage: true });
});

for (const width of [390, 768, 1440]) {
  for (const theme of ["dark", "light"] as const) {
    test(`hip analysis panel stays compact and readable at ${width}px in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/tests/hip-analysis-panel.html?theme=${theme}`);
      await expect(page.getByRole("heading", { name: "Hip analysis" })).toBeVisible();
      await expect(page.getByText("Unraced (2026 foal).")).toBeVisible();
      await expect(page.getByText("$25,000")).toBeVisible();
      await expect(page.locator(".lc-hip-ai-horse-name", { hasText: "Heavenly Tap" })).toBeVisible();
      await expect(page.getByText("Sale horse 1")).toBeVisible();
      await expect(page.getByText("Sale horse 6")).toHaveCount(0);
      if (width === 390) {
        const horse = page.locator("td.lc-hip-ai-horse", { hasText: "Treaty Obligation" });
        await expect(horse).toBeVisible();
        const wrap = await horse.evaluate((element) => {
          const style = getComputedStyle(element);
          const name = element.querySelector(".lc-hip-ai-horse-name");
          return {
            wordBreak: style.wordBreak,
            overflowWrap: style.overflowWrap,
            width: element.getBoundingClientRect().width,
            name: name?.textContent ?? "",
          };
        });
        expect(wrap.wordBreak).toBe("normal");
        expect(wrap.overflowWrap).toBe("normal");
        expect(wrap.width).toBeGreaterThanOrEqual(120);
        expect(wrap.name).toBe("Treaty Obligation");
      }
      await page.getByRole("button", { name: "Show all" }).click();
      await expect(page.getByText("Sale horse 6")).toBeVisible();
      await expect(page.getByText("Fifth stays off.")).toHaveCount(0);
      if (width < 768) {
        await expect(page.locator(".lc-hip-ai-relation").first()).toBeHidden();
      } else {
        await expect(page.locator(".lc-hip-ai-relation").first()).toBeVisible();
      }

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(1);

      for (const selector of [
        ".lc-hip-ai .ai-copy",
        ".lc-hip-ai .ai-micro",
        ".lc-hip-ai-head h3",
        ".lc-hip-ai-confidence",
        ".lc-hip-ai-table th",
        ".lc-hip-ai-table td",
        ".lc-hip-ai-sources a",
      ]) {
        const sample = await pairContrast(page, selector);
        expect(contrast(sample.color, sample.background), `${selector} ${sample.color} on ${sample.background}`).toBeGreaterThanOrEqual(4.5);
      }

      if (width < 768) {
        const body = await pairContrast(page, ".lc-hip-ai .ai-copy");
        expect(Number.parseFloat(body.fontSize)).toBeGreaterThanOrEqual(15);
        const line = Number.parseFloat(body.lineHeight) / Number.parseFloat(body.fontSize);
        expect(line).toBeGreaterThanOrEqual(1.45);
      }
    });
  }
}
