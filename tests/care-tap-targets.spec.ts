import { expect, test } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "badf9f51-f27f-4b6b-8fd1-b719c5d1aabe";
const LOCAL = `reg-${"a".repeat(36)}`;
const ADDRESS = `${LOCAL}@stayblz-app.com`;

const horse = {
  id: HORSE,
  ownerId: ME,
  name: "Truge",
  breed: "Thoroughbred",
  sex: "mare",
  foaledYear: 2021,
  color: "Bay",
  sire: "Dialed In",
  dam: "Reggae Queen",
  status: "breeding",
  trainer: "",
  location: "Kentucky",
  description: "",
  owned: false,
  registryDocumented: false,
  breedConfirmed: false,
  breedConfirmationNeeded: true,
  breedConfirmStatus: null,
  mine: true,
  role: "lead",
  visibility: "members",
  coverImageId: null,
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
  createdAt: "2026-04-01T00:00:00.000Z",
  updatedAt: "2026-04-01T00:00:00.000Z",
  images: [],
  records: [],
  owner: { id: ME, name: "Demo Owner", headline: "Owner", isFollowing: false, me: true },
  disclaimer: "Stayblz does not establish legal ownership.",
};

const form = {
  key: "jc_transfer",
  title: "Transfer of Ownership Form",
  category: "transfer",
  fillable: true,
  whoSigns: "The owner signs.",
  fees: [],
  feeNote: null,
  rush: null,
  prefill: { total: 4, filled: 0, missing: [] },
  filing: null,
  submission: { methods: [{ type: "mail", address: "The Jockey Club" }], methodTypes: ["mail"], mailAddress: "The Jockey Club" },
};

async function tall(locator: import("@playwright/test").Locator) {
  const box = await locator.boundingBox();
  expect(Math.round(box?.height ?? 0)).toBeGreaterThanOrEqual(44);
}

test("phone care targets, the forward address, and tab-bar clearance", async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.removeItem("stayblz.notify.prompt");
    if (typeof Notification !== "undefined") {
      Object.defineProperty(Notification, "permission", { configurable: true, get: () => "default" });
    }
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: { id: ME, username: "demo", displayName: "Demo Owner", role: "member" }, passSeconds: 3600 } });
    }
    if (path === "/api/features") {
      return route.fulfill({ json: { ownershipStates: true, transfers: true, breedConfirmation: true, filingWizard: true, registryDocumentCenter: true, registryFilings: true, workoutVideos: true } });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({ json: { settings: { enabled: false, promptedAt: null, devices: 0, chatMessages: true, chatRequests: true, paddockCalls: true, previews: true, sound: false }, categories: [], push: { available: false, publicKey: null } } });
    }
    if (path === "/api/notifications/alerts") return route.fulfill({ json: { items: [], unread: 0 } });
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/horses/${HORSE}/care`) {
      return route.fulfill({ json: { role: "lead", access: "owner", canWrite: true, canTransfer: false, canSend: false, canClaim: true, horse: { id: HORSE, name: "Truge", breed: "Thoroughbred" } } });
    }
    if (path.includes("/registry-documents")) {
      return route.fulfill({ json: { breed: "Thoroughbred", registry: "JC", groups: [{ category: "transfer", documents: [form] }] } });
    }
    if (path.includes("/registry-inbox")) return route.fulfill({ json: { address: ADDRESS } });
    if (path.endsWith("/documents")) return route.fulfill({ json: { documents: [] } });
    if (path.includes("/workouts")) return route.fulfill({ json: { workouts: [] } });
    if (path.includes("/records")) return route.fulfill({ json: { records: [] } });
    if (path.includes("/papers")) return route.fulfill({ json: { papers: [] } });
    if (path.endsWith("/providers")) {
      return route.fulfill({
        json: {
          providers: [{
            id: "prov-vet",
            providerType: "vet",
            access: "view",
            defaultPayer: "owner",
            status: "active",
            canBill: false,
            billingEnabled: false,
            createdAt: "2026-04-02T00:00:00.000Z",
          }],
        },
      });
    }
    if (path.endsWith("/activity")) return route.fulfill({ json: { activity: [] } });
    return route.fulfill({ json: {} });
  });

  for (const width of [320, 360, 390, 414, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`/community/horses/${HORSE}`);
    const field = page.locator(".jc-address");
    await field.scrollIntoViewIfNeeded();
    await expect(field.locator(".is-head")).toHaveText(LOCAL);
    await expect(field.locator(".is-tail")).toHaveText("@stayblz-app.com");
    const fit = await field.evaluate((node) => {
      const head = node.querySelector(".is-head") as HTMLElement;
      const tail = node.querySelector(".is-tail") as HTMLElement;
      const button = node.querySelector(".jc-copy") as HTMLElement;
      const headBox = head.getBoundingClientRect();
      const tailBox = tail.getBoundingClientRect();
      const buttonBox = button.getBoundingClientRect();
      return {
        headRight: headBox.right,
        tailRight: tailBox.right,
        buttonLeft: buttonBox.left,
        buttonWidth: buttonBox.width,
        buttonHeight: buttonBox.height,
        domainOwnLine: tailBox.top >= headBox.bottom - 1,
        font: parseFloat(getComputedStyle(node.querySelector(".jc-address-text")!).fontSize),
        wrap: getComputedStyle(head).wordBreak,
        overflow: head.scrollWidth - head.clientWidth,
        firstLine: (head.getClientRects()[0]?.width ?? 0) / Math.max(1, head.getBoundingClientRect().width),
        shortest: Math.min(...[...head.getClientRects()].map((rect) => rect.width)),
        char: parseFloat(getComputedStyle(head).fontSize) * 0.6,
      };
    });
    expect(fit.font).toBeGreaterThanOrEqual(width < 360 ? 13 : 14);
    expect(fit.wrap).toBe("break-all");
    if (width <= 414) expect(fit.firstLine).toBeGreaterThan(0.8);
    if (width <= 360) expect(fit.shortest).toBeGreaterThanOrEqual(fit.char * 6 - 2);
    expect(fit.domainOwnLine).toBe(true);
    expect(fit.headRight).toBeLessThanOrEqual(fit.buttonLeft + 1);
    expect(fit.tailRight).toBeLessThanOrEqual(fit.buttonLeft + 1);
    expect(fit.overflow).toBeLessThanOrEqual(1);
    expect(Math.round(fit.buttonWidth)).toBeGreaterThanOrEqual(44);
    expect(Math.round(fit.buttonHeight)).toBeGreaterThanOrEqual(44);
  }

  for (const width of [320, 360, 390, 414, 768, 1280]) {
    await page.setViewportSize({ width, height: width >= 768 ? 900 : 844 });
    await page.goto(`/account/horses/${HORSE}/care?panel=claim`);
    const tabs = page.locator(".care-tabs");
    const tabFit = await tabs.evaluate((node) => {
      const row = node as HTMLElement;
      return {
        scroll: row.scrollWidth - row.clientWidth,
        buttons: [...row.querySelectorAll("button")].map((button) => {
          const el = button as HTMLElement;
          return { text: el.textContent?.trim() ?? "", height: el.getBoundingClientRect().height, clipped: el.scrollWidth - el.clientWidth };
        }),
      };
    });
    expect(tabFit.scroll, `tabs scroll at ${width}`).toBeLessThanOrEqual(1);
    expect(tabFit.buttons.map((button) => button.text)).toEqual(["Claim", "Transfer", "Send", "Records", "Access"]);
    for (const button of tabFit.buttons) {
      expect(Math.round(button.height), button.text).toBeGreaterThanOrEqual(44);
      expect(button.clipped, `${button.text} at ${width}`).toBeLessThanOrEqual(1);
    }
    if (width === 320) {
      await expect(page.locator(".page-note")).toBeVisible({ timeout: 12_000 });
      const noteLines = await page.locator(".page-note p").evaluate((node) => {
        const line = parseFloat(getComputedStyle(node).lineHeight) || 16;
        return Math.round(node.getBoundingClientRect().height / line);
      });
      expect(noteLines).toBeLessThanOrEqual(3);
      const menu = await page.getByRole("button", { name: "Open menu" }).boundingBox();
      expect(Math.round(menu?.width ?? 0)).toBeGreaterThanOrEqual(44);
      expect(Math.round(menu?.height ?? 0)).toBeGreaterThanOrEqual(44);
      const chat = page.getByRole("link", { name: "Stayblz Chat" });
      await expect(chat.locator(".gx-tab-label")).toHaveText("Chat");
      const chatClip = await chat.locator(".gx-tab-label").evaluate((node) => (node as HTMLElement).scrollWidth - node.clientWidth);
      expect(chatClip).toBeLessThanOrEqual(1);
    }
    if (width === 320 || width === 390 || width === 768) {
      await page.locator(".care-tabs").getByRole("button", { name: "Records", exact: true }).click();
      const kinds = await page.locator(".care-kinds").evaluate((node) => {
        const style = getComputedStyle(node);
        const buttons = [...node.querySelectorAll("button")].map((button) => {
          const el = button as HTMLElement;
          return {
            text: el.innerText.trim(),
            height: el.getBoundingClientRect().height,
            lines: el.getClientRects().length > 0 ? Math.round(el.scrollHeight / (parseFloat(getComputedStyle(el).lineHeight) || 16)) : 0,
            clipped: el.scrollWidth - el.clientWidth,
          };
        });
        return { columns: style.gridTemplateColumns, gap: parseFloat(style.columnGap || style.gap), buttons };
      });
      expect(kinds.columns.split(" ").length).toBe(3);
      expect(kinds.gap).toBeGreaterThanOrEqual(6);
      expect(kinds.buttons.length).toBe(7);
      for (const button of kinds.buttons) {
        expect(Math.round(button.height), button.text).toBeGreaterThanOrEqual(44);
        expect(button.clipped, button.text).toBeLessThanOrEqual(1);
      }
      if (width <= 360) expect(kinds.buttons.some((button) => button.text === "Health cert.")).toBe(true);
      else expect(kinds.buttons.some((button) => button.text === "Health certificate")).toBe(true);
    }
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${HORSE}`);
  await page.getByRole("button", { name: /Registration documents/ }).click();
  await tall(page.locator(".jc-copy"));

  const chip = page.getByRole("link", { name: "Stayblz Care · Transfer" });
  const card = page.locator(".jc-mail");
  const edges = await Promise.all([chip.boundingBox(), card.boundingBox()]);
  expect(Math.abs((edges[0]?.x ?? 0) - (edges[1]?.x ?? 99))).toBeLessThanOrEqual(2);

  await tall(page.getByRole("link", { name: "Documents", exact: true }));
  const papers = page.locator("#papers");
  await tall(papers.getByRole("button", { name: "Microchip / ID" }));
  await tall(papers.getByRole("button", { name: "Coggins test" }));
  await tall(papers.getByRole("button", { name: "Health certificate" }));
  await tall(papers.getByRole("button", { name: "Registration papers" }));
  await tall(page.locator(".jc-mail").getByRole("button", { name: "Send" }));
  await tall(page.getByRole("button", { name: "Link to a racing horse" }));
  await tall(page.getByRole("button", { name: /Confirm the breed/ }));
  await tall(page.getByRole("link", { name: /Listed by/ }));
  await tall(page.getByRole("link", { name: "All workouts" }));
  await tall(page.getByRole("link", { name: "Add a race" }));
  await tall(page.locator(".cm-seg").getByRole("tab", { name: "Documents" }));

  const last = page.getByText("No other documents yet.");
  await last.evaluate((node) => node.scrollIntoView({ block: "end" }));
  const profileClear = await page.evaluate(() => {
    const line = [...document.querySelectorAll("p")].find((node) => node.textContent?.includes("No other documents yet."));
    const tab = document.querySelector(".gx-tabbar");
    if (!line || !tab) return null;
    return { line: line.getBoundingClientRect().bottom, tab: tab.getBoundingClientRect().top };
  });
  expect(profileClear).not.toBeNull();
  expect(profileClear!.line).toBeLessThanOrEqual(profileClear!.tab + 1);

  await page.goto(`/account/horses/${HORSE}/care?panel=transfer`);
  await expect(page.getByText("Turn on notifications")).toBeVisible({ timeout: 12_000 });
  await expect(page.getByText("Ownership is recorded by The Jockey Club (Thoroughbreds) and AQHA (Quarter Horses). A Stayblz transfer starts once registry papers are on file.")).toBeVisible();
  const upload = page.getByRole("link", { name: "Upload registry papers" });
  await tall(upload);
  const fold = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll("a, button")].filter((node) => /Upload registry papers|Start ownership claim/.test(node.textContent ?? ""));
    const tab = document.querySelector(".gx-tabbar");
    if (!tab || buttons.length < 2) return null;
    return { bottom: Math.max(...buttons.map((node) => node.getBoundingClientRect().bottom)), tab: tab.getBoundingClientRect().top };
  });
  expect(fold).not.toBeNull();
  expect(fold!.bottom).toBeLessThanOrEqual(fold!.tab + 1);
  const registryLink = page.getByRole("link", { name: /Interactive Registration/ });
  const hit = await registryLink.evaluate((node) => parseFloat(getComputedStyle(node, "::after").height));
  expect(hit).toBeGreaterThanOrEqual(44);
  const sentence = await registryLink.evaluate((node) => node.parentElement?.textContent ?? "");
  expect(sentence.replace(/\s+/g, " ").trim()).toBe("Jockey Club transfers are filed in Interactive Registration.");
  expect(sentence).not.toMatch(/Registration \./);
  const clear = await page.evaluate(() => {
    const link = [...document.querySelectorAll("a")].find((node) => node.textContent?.includes("Upload registry papers"));
    const tab = document.querySelector(".gx-tabbar");
    if (!link || !tab) return null;
    return { link: link.getBoundingClientRect().bottom, tab: tab.getBoundingClientRect().top };
  });
  expect(clear).not.toBeNull();
  expect(clear!.link).toBeLessThanOrEqual(clear!.tab + 1);

  await page.goto(`/account/horses/${HORSE}/care?panel=claim`);
  await tall(page.getByLabel("Name on the document"));
  await tall(page.getByLabel("Registration number"));

  await page.goto(`/account/horses/${HORSE}/care?panel=records`);
  await page.getByRole("button", { name: "Shoeing" }).click();
  await tall(page.getByLabel("Shoe type"));
  await tall(page.getByLabel("Notes"));

  await page.goto(`/account/horses/${HORSE}/care?panel=access`);
  await expect(page.getByRole("button", { name: "View only" })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const accessClear = await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find((node) => node.textContent?.trim() === "View only");
    const tab = document.querySelector(".gx-tabbar");
    if (!button || !tab) return null;
    return { button: button.getBoundingClientRect().bottom, tab: tab.getBoundingClientRect().top };
  });
  expect(accessClear).not.toBeNull();
  expect(accessClear!.button).toBeLessThanOrEqual(accessClear!.tab + 1);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/account/horses/${HORSE}/care?panel=transfer`);
  await tall(page.locator(".gx-pagebar .sb-back"));
  await tall(page.locator(".gx-collapse"));
  const collapse = await page.locator(".gx-collapse").boundingBox();
  expect(Math.round(collapse?.width ?? 0)).toBeGreaterThanOrEqual(44);
  await tall(page.locator(".gx-header .gx-theme"));
  const skip = await page.locator(".gx-skip").evaluate((node) => node.getBoundingClientRect().height);
  expect(Math.round(skip)).toBeGreaterThanOrEqual(44);
});
