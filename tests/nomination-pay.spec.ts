import { mkdirSync, readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { expect, test, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";

const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DEADLINE = "d-pay";

const member = {
  id: USER,
  username: "owner",
  displayName: "Example Owner",
  role: "member",
  platformRole: "member",
  emailVerified: true,
  profile: { firstName: "Example", lastName: "Owner" },
  preferences: { updatesSeenAt: "2099-01-01T00:00:00.000Z", updatesPopup: false },
};

test("the pay kit stays hidden until FEATURE_NOMINATION_PAY is on", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session") return route.fulfill({ json: { user: member, passSeconds: 3600 } });
    if (path === "/api/features") return route.fulfill({ json: { nominationsCalendar: true, nominationPay: false } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path.startsWith("/api/messages")) return route.fulfill({ json: { personal: 0, alerts: [], alertsUnread: 0 } });
    return route.fulfill({ json: {} });
  });
  await page.goto(`/nominations/races/race-preview/pay?deadlineId=${DEADLINE}`);
  await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible();
});

test("a returning member with one horse reaches the kit in three taps", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true, nominationPay: true, nominationChecks: false });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0 });
    if (path === "/api/nominations/my-schedule") {
      return json({
        schedule: [{
          horseId: "horse-colt",
          horseName: "Preview Yearling",
          raceId: "race-preview",
          raceName: "Preview Cup",
          deadlineId: DEADLINE,
          label: "Sustaining payment",
          dueOn: "2026-12-17",
          amountCents: 25000,
          paymentStatus: "unpaid",
          payeeName: "Example Association",
          paymentUrl: "https://example.com/pay",
        }],
      });
    }
    if (path === "/api/nominations/races/race-preview/documents") {
      return json({ documents: [{ id: "doc-preview", title: "Preview Cup nomination form", kind: "nomination_form" }] });
    }
    if (path === "/api/nominations/races/race-preview/kit") {
      if (route.request().method() === "POST") {
        return json({
          filledForm: { id: "filled-preview", strategy: "overlay", signedAt: "2026-12-16T00:00:00.000Z" },
          cover: {
            payableTo: "Preview Cup Sustaining",
            addressLines: ["100 Example Ave", "Cypress, CA 90630"],
            payeeVerified: true,
            deadlineLabel: "Sustaining payment",
            dueOn: "2026-12-17",
            amountCents: 25000,
            certifiedMail: true,
            email: null,
            fax: null,
          },
          pdfBase64: "aGVsbG8=",
        });
      }
      return json({
        facts: { horseName: "Preview Yearling", ownerName: "Example Owner" },
        strategy: "overlay",
        cover: {
          payableTo: "Preview Cup Sustaining",
          addressLines: ["100 Example Ave", "Cypress, CA 90630"],
          payeeVerified: true,
          deadlineLabel: "Sustaining payment",
          dueOn: "2026-12-17",
          amountCents: 25000,
          certifiedMail: true,
          email: null,
          fax: null,
        },
        blocked: ["cardNumber", "ssn", "taxId", "signature"],
        document: { id: "doc-preview", title: "Preview Cup nomination form" },
      });
    }
    if (path.includes("/payments/")) return json({ ok: true });
    return json({});
  });
  await page.goto("/nominations");
  await page.getByRole("link", { name: "Pay", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Looks right" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Which horse?" })).toHaveCount(0);
  await page.getByRole("button", { name: "Looks right" }).click();
  await expect(page.getByRole("heading", { name: "Sign" })).toBeVisible();
  const pad = page.getByLabel("Draw your signature");
  const box = await pad.boundingBox();
  if (!box) throw new Error("missing pad");
  await page.mouse.move(box.x + 20, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 80);
  await page.mouse.up();
  await page.getByRole("button", { name: "Use this signature" }).click();
  await expect(page.getByRole("heading", { name: "Get my kit" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Preview Yearling" })).toBeVisible();
  await expect(page.getByText("Send this by certified mail.")).toBeVisible();
  await expect(page.getByText("Pay digitally")).toHaveCount(0);
  await expectKitRowsApart(page);
});

test("a real not-found stays an error instead of the example kit", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ nominationsCalendar: true, nominationPay: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0 });
    if (path === "/api/nominations/races/missing/documents") return json({ documents: [{ id: "doc-missing", kind: "nomination_form", title: "Form" }] });
    if (path === "/api/nominations/races/missing/kit") return json({ error: "That race was not found.", code: "not_found" }, 404);
    return json({});
  });
  await page.goto("/nominations/races/missing/pay?deadlineId=d-pay&horseId=horse-colt");
  await expect(page.getByRole("alert")).toContainText("That race was not found.");
  await expect(page.getByText("Preview Yearling")).toHaveCount(0);
});

const SHOTS = "/opt/cursor/artifacts/nomination-multi-horse";
const HORSES = [
  { id: "horse-colt", name: "Preview Yearling", amountCents: 25000 },
  { id: "horse-mare", name: "Example Mare", amountCents: 15000 },
];

test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
});

type StoredHorse = {
  id: string;
  name: string;
  breed: string;
  sex: string;
  foaledYear: number | null;
  sire: string;
  dam: string;
  color: string;
  status: string;
  trainer: string;
  location: string;
  description: string;
  visibility: string;
};

type PrintedForm = {
  horseId: string;
  horseName: string;
  sire: string;
  dam: string;
  sex: string;
  foalYear: string;
  ownerName: string;
};

function pdfText(bytes: Buffer) {
  const raw = bytes.toString("latin1");
  const parts: string[] = [];
  for (const match of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    const body = Buffer.from(match[1], "latin1");
    try {
      parts.push(inflateSync(body).toString("latin1"));
    } catch {
      parts.push(match[1]);
    }
  }
  return parts.join("\n").replace(/<([0-9A-Fa-f\s]+)>/g, (token, hex: string) => {
    const clean = hex.replace(/\s+/g, "");
    if (!clean || clean.length % 2) return token;
    return Buffer.from(clean, "hex").toString("latin1");
  });
}

async function formPdf(lines: string[]) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  lines.forEach((line, index) => page.drawText(line, { x: 48, y: 740 - index * 16, size: 11, font }));
  return Buffer.from(await doc.save()).toString("base64");
}

function cover(amountCents: number | null) {
  return {
    payableTo: "Preview Cup Sustaining",
    addressLines: ["100 Example Ave", "Cypress, CA 90630"],
    payeeVerified: true,
    deadlineLabel: "Sustaining payment",
    dueOn: "2026-12-17",
    amountCents,
    certifiedMail: true,
    email: null,
    fax: null,
  };
}

async function installHorses(
  page: Page,
  options: { multi?: boolean | "omit"; horses?: typeof HORSES; failSave?: boolean },
) {
  const horses = options.horses ?? HORSES;
  const posts: { horseId: string; signaturePng: string }[] = [];
  const kits: string[] = [];
  const mailed: string[] = [];
  const created: { name: string; breed: string; sex: string; foaledYear: number | null; sire: string; dam: string }[] = [];
  const patches: Record<string, unknown>[] = [];
  const printed: PrintedForm[] = [];
  const calls: string[] = [];
  const inventory = new Map<string, StoredHorse>();
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") {
      const features: Record<string, unknown> = { nominationsCalendar: true, nominationPay: true, nominationChecks: false };
      if (options.multi !== "omit") features.nominationMultiHorse = options.multi ?? true;
      return json(features);
    }
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0 });
    if (path === "/api/nominations/my-schedule") {
      return json({
        schedule: [{
          raceId: "race-preview",
          raceName: "Preview Cup",
          deadlineId: DEADLINE,
          label: "Sustaining payment",
          dueOn: "2026-12-17",
          eligibleHorses: [
            ...horses.map((horse) => ({ id: horse.id, name: horse.name, status: "eligible" })),
            { id: "horse-paid", name: "Paid Colt", status: "paid" },
            { id: "horse-dam", name: "Royal Mare 2027 foal", status: "eligible", expectedFoal: true, foalYear: 2027, damName: "Royal Mare" },
          ],
        }],
      });
    }
    if (path === "/api/community/horses" && route.request().method() === "POST") {
      const body = route.request().postDataJSON() as {
        name?: string;
        breed?: string;
        sex?: string;
        foaledYear?: number | null;
        sire?: string;
        dam?: string;
      };
      if (options.failSave) return json({ error: "The horse couldn't be saved." }, 500);
      const stored: StoredHorse = {
        id: "horse-new",
        name: String(body.name ?? ""),
        breed: String(body.breed ?? ""),
        sex: String(body.sex ?? ""),
        foaledYear: typeof body.foaledYear === "number" ? body.foaledYear : null,
        sire: String(body.sire ?? ""),
        dam: String(body.dam ?? ""),
        color: "",
        status: "racing",
        trainer: "",
        location: "",
        description: "",
        visibility: "inherit",
      };
      inventory.set(stored.id, stored);
      created.push({
        name: stored.name,
        breed: stored.breed,
        sex: stored.sex,
        foaledYear: stored.foaledYear,
        sire: stored.sire,
        dam: stored.dam,
      });
      return json({ horse: { ...stored, ownerId: USER } });
    }
    const horsePath = path.match(/^\/api\/community\/horses\/([^/]+)$/);
    if (horsePath && route.request().method() === "GET") {
      calls.push(`get:${horsePath[1]}`);
      const stored = inventory.get(horsePath[1]);
      if (!stored) return json({ error: "That horse" }, 404);
      return json({ horse: stored });
    }
    if (horsePath && route.request().method() === "PATCH") {
      calls.push(`patch:${horsePath[1]}`);
      const stored = inventory.get(horsePath[1]);
      if (!stored) return json({ error: "That horse" }, 404);
      const body = route.request().postDataJSON() as Record<string, unknown>;
      patches.push(body);
      const next: StoredHorse = {
        ...stored,
        name: String(body.name ?? stored.name),
        breed: String(body.breed ?? stored.breed),
        sex: String(body.sex ?? stored.sex),
        foaledYear: typeof body.foaledYear === "number" ? body.foaledYear : body.foaledYear === null ? null : stored.foaledYear,
        sire: String(body.sire ?? ""),
        dam: String(body.dam ?? ""),
        color: String(body.color ?? ""),
      };
      inventory.set(stored.id, next);
      return json({ horse: next });
    }
    if (path === "/api/nominations/races/race-preview/documents") {
      return json({ documents: [{ id: "doc-preview", title: "Preview Cup nomination form", kind: "nomination_form" }] });
    }
    if (path === "/api/nominations/races/race-preview/kit") {
      const horseId = route.request().method() === "POST"
        ? String((route.request().postDataJSON() as { horseId?: string }).horseId ?? "")
        : new URL(route.request().url()).searchParams.get("horseId") ?? "";
      const known = horses.find((item) => item.id === horseId);
      const stored = inventory.get(horseId);
      const horse = known ?? { id: horseId, name: stored?.name || "Horse", amountCents: 25000 };
      const form: PrintedForm = {
        horseId,
        horseName: stored?.name ?? horse.name,
        sire: stored?.sire ?? "Example Sire",
        dam: stored?.dam ?? "Example Dam",
        sex: stored ? stored.sex : ("sex" in horse && horse.sex ? String(horse.sex) : "colt"),
        foalYear: stored ? (stored.foaledYear == null ? "" : String(stored.foaledYear)) : ("foalYear" in horse && horse.foalYear ? String(horse.foalYear) : "2024"),
        ownerName: "Example Owner",
      };
      if (route.request().method() === "POST") {
        const body = route.request().postDataJSON() as { horseId: string; signaturePng: string };
        posts.push({ horseId: body.horseId, signaturePng: body.signaturePng });
        calls.push(`kit:${body.horseId}`);
        printed.push(form);
        return json({
          filledForm: { id: `filled-${body.horseId}`, strategy: "overlay" },
          cover: cover(horse.amountCents),
          pdfBase64: await formPdf([
            `Horse: ${form.horseName}`,
            `Sire: ${form.sire}`,
            `Dam: ${form.dam}`,
            `Sex: ${form.sex}`,
            `Foal year: ${form.foalYear}`,
            `Owner: ${form.ownerName}`,
          ]),
        });
      }
      kits.push(horseId);
      return json({
        facts: {
          horseName: form.horseName,
          sire: form.sire,
          dam: form.dam,
          sex: form.sex,
          foalYear: form.foalYear,
          ownerName: form.ownerName,
        },
        strategy: "overlay",
        cover: cover(horse.amountCents),
        document: { id: "doc-preview", title: "Preview Cup nomination form" },
      });
    }
    const paid = path.match(/^\/api\/nominations\/horses\/([^/]+)\/payments\//);
    if (paid && route.request().method() === "PUT") {
      mailed.push(paid[1]);
      return json({ ok: true });
    }
    return json({});
  });
  return { posts, kits, mailed, created, patches, printed, calls };
}

async function drawSignature(page: Page) {
  const pad = page.getByLabel("Draw your signature");
  await pad.scrollIntoViewIfNeeded();
  const box = await pad.boundingBox();
  if (!box) throw new Error("missing pad");
  await page.mouse.move(box.x + 20, box.y + 36);
  await page.mouse.down();
  await page.mouse.move(box.x + Math.min(140, box.width - 12), box.y + 72);
  await page.mouse.up();
}

async function expectKitRowsApart(page: Page) {
  const rows = await page.locator(".nom-payflow .nom-kit div").evaluateAll((nodes) =>
    nodes.map((row) => {
      const dt = row.querySelector("dt");
      const dd = row.querySelector("dd");
      if (!dt || !dd) return null;
      const label = dt.getBoundingClientRect();
      const value = dd.getBoundingClientRect();
      return {
        name: dt.textContent ?? "",
        label: { top: label.top, bottom: label.bottom, left: label.left, right: label.right },
        value: { top: value.top, bottom: value.bottom, left: value.left, right: value.right },
      };
    }),
  );
  const boxes = rows.filter((row): row is NonNullable<typeof row> => !!row);
  expect(boxes.length).toBeGreaterThan(1);
  for (const row of boxes) {
    const stacked = row.value.top >= row.label.bottom - 1;
    if (stacked) expect(row.value.top - row.label.bottom, `${row.name} label and value`).toBeGreaterThanOrEqual(2);
    else expect(row.value.left - row.label.right, `${row.name} label and value`).toBeGreaterThanOrEqual(12);
  }
  for (let index = 1; index < boxes.length; index += 1) {
    const previous = Math.max(boxes[index - 1].label.bottom, boxes[index - 1].value.bottom);
    const next = Math.min(boxes[index].label.top, boxes[index].value.top);
    expect(next - previous, boxes[index].name).toBeGreaterThanOrEqual(6);
  }
}

async function shoot(page: Page, name: string) {
  await page.waitForFunction(() => {
    const nodes = [...document.querySelectorAll(".nom-horse-step, .nom-add")];
    return nodes.every((el) => Number.parseFloat(getComputedStyle(el).opacity) > 0.95);
  });
  await page.addStyleTag({ content: ".gx-tabbar, .gx-shell.has-tabbar::after { visibility: hidden !important; }" });
  await page.locator(".nom-payflow").screenshot({ path: `${SHOTS}/${name}.png` });
}

async function expectFits(page: Page) {
  const box = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const offenders: string[] = [];
    for (const node of document.querySelectorAll(".nom-payflow, .nom-payflow *")) {
      const el = node as HTMLElement;
      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      if (rect.left < -2 || rect.right > width + 2) offenders.push(`${el.tagName}.${String(el.className)}`.slice(0, 90));
    }
    return {
      overflow: document.documentElement.scrollWidth > width + 2,
      offenders: offenders.slice(0, 8),
    };
  });
  expect(box.overflow, JSON.stringify(box.offenders)).toBe(false);
  expect(box.offenders).toEqual([]);
}

test("several horses are reviewed together, signed once, and mailed together", async ({ page }) => {
  const flow = await installHorses(page, { multi: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/nominations/races/race-preview/pay?deadlineId=${DEADLINE}`);
  await expect(page.getByRole("heading", { name: "Which horse?" })).toBeVisible();
  const yearling = page.getByRole("button", { name: "Preview Yearling" });
  const mare = page.getByRole("button", { name: "Example Mare" });
  await expect(yearling).toHaveAttribute("aria-pressed", "true");
  await expect(mare).toHaveAttribute("aria-pressed", "true");
  await mare.click();
  await expect(mare).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeEnabled();
  await mare.click();
  await page.getByRole("button", { name: "Continue with 2 horses", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Looks right" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Preview Yearling" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Example Mare" })).toBeVisible();
  const horseFields = page.getByRole("textbox", { name: "Horse" });
  await expect(horseFields.nth(0)).toHaveValue("Preview Yearling");
  await expect(horseFields.nth(1)).toHaveValue("Example Mare");
  await page.getByRole("button", { name: "Looks right" }).click();
  await expect(page.getByRole("heading", { name: "Sign" })).toBeVisible();
  await expect(page.getByText("One signature goes on each form. It isn't saved for later.")).toBeVisible();
  await drawSignature(page);
  await page.getByRole("button", { name: "Use this signature" }).click();
  await expect(page.getByRole("heading", { name: "Get my kit" })).toBeVisible();
  await expect(page.getByText("Payable to")).toBeVisible();
  await expect(page.getByText("Preview Cup Sustaining").first()).toBeVisible();
  await expect(page.getByText("100 Example Ave, Cypress, CA 90630")).toBeVisible();
  await expect(page.getByText("Sustaining payment · 2026-12-17")).toBeVisible();
  await expect(page.locator(".nom-kit")).toContainText("250.00");
  await expect(page.locator(".nom-kit")).toContainText("150.00");
  await expect(page.locator(".is-total")).toContainText("400.00");
  await expect(page.getByText("Send this by certified mail.")).toBeVisible();
  expect(new Set(flow.kits)).toEqual(new Set(["horse-colt", "horse-mare"]));
  expect(flow.posts.map((item) => item.horseId).sort()).toEqual(["horse-colt", "horse-mare"]);
  expect(flow.posts[0].signaturePng.length).toBeGreaterThan(20);
  expect(flow.posts[0].signaturePng).toBe(flow.posts[1].signaturePng);
  await expect(page.getByRole("button", { name: "Print" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Share" })).toBeVisible();
  await page.getByRole("button", { name: "Mark as mailed" }).click();
  await expect(page.getByRole("button", { name: "Marked as mailed" })).toBeVisible();
  expect(flow.mailed.sort()).toEqual(["horse-colt", "horse-mare"]);
});

test("a missing nominationMultiHorse flag keeps one tap from the horse list into review", async ({ page }) => {
  await installHorses(page, { multi: "omit" });
  await page.goto(`/nominations/races/race-preview/pay?deadlineId=${DEADLINE}`);
  await expect(page.getByRole("heading", { name: "Which horse?" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Continue/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Example Mare" }).click();
  await expect(page.getByRole("heading", { name: "Looks right" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Horse" })).toHaveValue("Example Mare");
  await expect(page.getByText("Preview Yearling")).toHaveCount(0);
});

test("a new inventory horse is saved and paid with the horses already selected", async ({ page }) => {
  const flow = await installHorses(page, { multi: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/nominations/races/race-preview/pay?deadlineId=${DEADLINE}`);
  await page.getByRole("button", { name: "Preview Yearling" }).click();
  await page.getByRole("button", { name: "Example Mare" }).click();
  await page.getByRole("button", { name: "Add a horse" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("New Colt");
  await expect(page.getByRole("button", { name: "Save and pay" })).toBeDisabled();
  await page.getByRole("button", { name: "Thoroughbred" }).click();
  await page.getByRole("button", { name: "Colt", exact: true }).click();
  await page.getByRole("textbox", { name: "Foal year" }).fill("2024");
  await page.getByRole("textbox", { name: "Sire" }).fill("Dash For Cash");
  await page.getByRole("textbox", { name: "Dam" }).fill("Royal Mare");
  await page.getByRole("button", { name: "Save and pay" }).click();
  await expect(page.getByRole("heading", { name: "Looks right" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Horse" })).toHaveValue("New Colt");
  await expect(page.getByRole("textbox", { name: "Sex" })).toHaveValue("colt");
  await expect(page.getByRole("textbox", { name: "Foal year" })).toHaveValue("2024");
  await expect(page.getByRole("textbox", { name: "Sire" })).toHaveValue("Dash For Cash");
  await expect(page.getByRole("textbox", { name: "Dam" })).toHaveValue("Royal Mare");
  await page.getByRole("textbox", { name: "Horse" }).fill("New Colt Jr");
  await page.getByRole("textbox", { name: "Sire" }).fill("First Down Dash");
  await page.getByRole("textbox", { name: "Sex" }).fill("filly");
  await page.getByRole("textbox", { name: "Foal year" }).fill("2025");
  await page.getByRole("textbox", { name: "Owner" }).fill("Pat Owner");
  expect(flow.created).toEqual([{
    name: "New Colt",
    breed: "Thoroughbred",
    sex: "colt",
    foaledYear: 2024,
    sire: "Dash For Cash",
    dam: "Royal Mare",
  }]);
  await page.getByRole("button", { name: "Looks right" }).click();
  await drawSignature(page);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Use this signature" }).click(),
  ]);
  await expect(page.getByRole("heading", { name: "Get my kit" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "New Colt Jr" })).toBeVisible();
  const file = await download.path();
  expect(file, "kit download").toBeTruthy();
  const pdf = pdfText(readFileSync(file!));
  expect(pdf).toContain("Horse: New Colt Jr");
  expect(pdf).toContain("Sire: First Down Dash");
  expect(pdf).toContain("Dam: Royal Mare");
  expect(pdf).toContain("Sex: filly");
  expect(pdf).toContain("Foal year: 2025");
  expect(pdf).toContain("Owner: Example Owner");
  expect(pdf).not.toContain("Pat Owner");
  expect(flow.calls).toEqual(["get:horse-new", "patch:horse-new", "kit:horse-new"]);
  expect(flow.patches[0]).toMatchObject({
    name: "New Colt Jr",
    breed: "Thoroughbred",
    sex: "filly",
    foaledYear: 2025,
    sire: "First Down Dash",
    dam: "Royal Mare",
  });
  expect(flow.patches[0]).not.toHaveProperty("ownerName");
  expect(flow.printed).toEqual([{
    horseId: "horse-new",
    horseName: "New Colt Jr",
    sire: "First Down Dash",
    dam: "Royal Mare",
    sex: "filly",
    foalYear: "2025",
    ownerName: "Example Owner",
  }]);
});

test("a new horse with sire and dam left blank prints those lines blank", async ({ page }) => {
  const flow = await installHorses(page, { multi: true });
  await page.goto(`/nominations/races/race-preview/pay?deadlineId=${DEADLINE}`);
  await page.getByRole("button", { name: "Preview Yearling" }).click();
  await page.getByRole("button", { name: "Example Mare" }).click();
  await page.getByRole("button", { name: "Add a horse" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("New Colt");
  await page.getByRole("button", { name: "Quarter Horse" }).click();
  await page.getByRole("button", { name: "Colt", exact: true }).click();
  await page.getByRole("textbox", { name: "Foal year" }).fill("2024");
  await expect(page.getByRole("textbox", { name: "Sire" })).toHaveValue("");
  await expect(page.getByRole("textbox", { name: "Dam" })).toHaveValue("");
  await page.getByRole("button", { name: "Save and pay" }).click();
  await expect(page.getByRole("heading", { name: "Looks right" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Sire" })).toHaveValue("");
  await expect(page.getByRole("textbox", { name: "Dam" })).toHaveValue("");
  expect(flow.created).toEqual([{
    name: "New Colt",
    breed: "Quarter Horse",
    sex: "colt",
    foaledYear: 2024,
    sire: "",
    dam: "",
  }]);
  await page.getByRole("button", { name: "Looks right" }).click();
  await drawSignature(page);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Use this signature" }).click(),
  ]);
  await expect(page.getByRole("heading", { name: "Get my kit" })).toBeVisible();
  const file = await download.path();
  expect(file, "kit download").toBeTruthy();
  const pdf = pdfText(readFileSync(file!));
  expect(pdf).toContain("Horse: New Colt");
  expect(pdf).toMatch(/Sire:\s+Tj/);
  expect(pdf).toMatch(/Dam:\s+Tj/);
  expect(pdf).not.toContain("Example Sire");
  expect(pdf).toContain("Owner: Example Owner");
  expect(flow.calls).toEqual(["kit:horse-new"]);
  expect(flow.patches).toEqual([]);
  expect(flow.printed[0]).toMatchObject({ sire: "", dam: "", horseName: "New Colt", ownerName: "Example Owner" });
});

test("add a horse can be cancelled and a failed save stays on the form", async ({ page }) => {
  const flow = await installHorses(page, { multi: true, failSave: true });
  await page.goto(`/nominations/races/race-preview/pay?deadlineId=${DEADLINE}`);
  await page.getByRole("button", { name: "Add a horse" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Which horse?" })).toBeVisible();
  expect(flow.created).toEqual([]);
  await page.getByRole("button", { name: "Add a horse" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("New Colt");
  await page.getByRole("button", { name: "Quarter Horse" }).click();
  await page.getByRole("button", { name: "Filly" }).click();
  await page.getByRole("textbox", { name: "Foal year" }).fill("24");
  await expect(page.getByRole("alert")).toContainText("Foal year is a 4-digit year.");
  await expect(page.getByRole("button", { name: "Save and pay" })).toBeDisabled();
  await page.getByRole("textbox", { name: "Foal year" }).fill("2023");
  await page.getByRole("button", { name: "Save and pay" }).click();
  await expect(page.getByRole("alert")).toContainText("The horse couldn't be saved.");
  await expect(page.getByRole("heading", { name: "Add a horse" })).toBeVisible();
});

test("one inventory horse skips to review and a direct horse link stays selected", async ({ page }) => {
  await installHorses(page, { multi: true, horses: [{ id: "horse-colt", name: "Preview Yearling", amountCents: 25000 }] });
  await page.goto(`/nominations/races/race-preview/pay?deadlineId=${DEADLINE}`);
  await expect(page.getByRole("heading", { name: "Looks right" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Which horse?" })).toHaveCount(0);
  await installHorses(page, { multi: true });
  await page.goto(`/nominations/races/race-preview/pay?deadlineId=${DEADLINE}&horseId=horse-mare`);
  await expect(page.getByRole("heading", { name: "Which horse?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Example Mare" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Preview Yearling" })).toHaveAttribute("aria-pressed", "true");
});

test("a deadline with no fitting inventory horses still offers add a horse", async ({ page }) => {
  await installHorses(page, { multi: true, horses: [] });
  await page.goto(`/nominations/races/race-preview/pay?deadlineId=${DEADLINE}`);
  await expect(page.getByText("None of your horses fit this payment.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add a horse" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Paid Colt" })).toHaveCount(0);
  await expect(page.getByText("Royal Mare 2027 foal")).toHaveCount(0);
});

test("two horses fit the horse, review, sign, and kit steps at 390, 768, and 1440", async ({ page }) => {
  const widths = [
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ];
  await installHorses(page, { multi: true });
  for (const size of widths) {
    await page.setViewportSize(size);
    await page.goto(`/nominations/races/race-preview/pay?deadlineId=${DEADLINE}`);
    await expect(page.getByRole("heading", { name: "Which horse?" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Paid Colt" })).toHaveCount(0);
    await expect(page.getByText("Royal Mare 2027 foal")).toHaveCount(0);
    await expectFits(page);
    await shoot(page, `horse-${size.width}`);
    await page.getByRole("button", { name: "Add a horse" }).click();
    await expect(page.getByRole("heading", { name: "Add a horse" })).toBeVisible();
    await expectFits(page);
    await shoot(page, `add-${size.width}`);
    await page.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "Continue with 2 horses", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Preview Yearling" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Example Mare" })).toBeVisible();
    await expectFits(page);
    await shoot(page, `review-${size.width}`);
    await page.getByRole("button", { name: "Looks right" }).click();
    await expect(page.getByRole("heading", { name: "Sign" })).toBeVisible();
    await expectFits(page);
    await shoot(page, `sign-${size.width}`);
    await drawSignature(page);
    await page.getByRole("button", { name: "Use this signature" }).click();
    await expect(page.locator(".is-total")).toContainText("400.00");
    await expectFits(page);
    await expectKitRowsApart(page);
    await shoot(page, `kit-${size.width}`);
  }
});
