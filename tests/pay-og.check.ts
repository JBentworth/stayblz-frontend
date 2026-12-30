import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { buildPayShareMeta, injectPayShareMeta, isPayToken, payShareHtml, payShareTitle } from "../src/share/payOg.ts";
import { loadPayPreview, resetPayPreviewCache } from "../src/share/payPreviewFetch.ts";
import { parsePayPreview, payStatusLabel, PAY_PREVIEW_MESSAGE_DEFAULT } from "../src/share/payPreview.ts";
import { payShareDescription } from "../src/share/payOg.ts";

type Rewrite = {
  source: string;
  destination: string;
  has?: { type: string; key: string; value: string }[];
};

const SHORT = "k7Qm2nX9pL4vR8wY3tZ1uA";
const LEGACY = "a".repeat(64);
const FACEBOOK = "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";
const WHATSAPP = "WhatsApp/2.23.20.0";
const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const IMESSAGE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

const config = () => JSON.parse(readFileSync("vercel.json", "utf8")) as { rewrites: Rewrite[] };

function compileSource(source: string): RegExp {
  const named = source.replace(/:([A-Za-z_][A-Za-z0-9_]*)\((.*)\)/g, "($2)").replace(/:([A-Za-z_][A-Za-z0-9_]*)/g, "([^/]+?)");
  return new RegExp(`^${named}$`);
}

function headerMatches(rewrite: Rewrite, userAgent: string): boolean {
  if (!rewrite.has?.length) return true;
  return rewrite.has.every((rule) => {
    if (rule.type !== "header" || rule.key.toLowerCase() !== "user-agent") return false;
    return new RegExp(rule.value).test(userAgent);
  });
}

function destinationFor(pathname: string, userAgent: string): string | undefined {
  for (const rewrite of config().rewrites) {
    if (!compileSource(rewrite.source).test(pathname)) continue;
    if (!headerMatches(rewrite, userAgent)) continue;
    const token = pathname.split("/").filter(Boolean).at(-1) ?? "";
    return rewrite.destination.replace(/:token\b/g, token).replace(/:id\b/g, token);
  }
  return undefined;
}

test("pay tokens accept the short form and the legacy 64-character form", () => {
  assert.equal(isPayToken(SHORT), true);
  assert.equal(isPayToken(LEGACY), true);
  assert.equal(isPayToken("sample-token"), false);
  assert.equal(SHORT.length, 22);
  assert.equal(`https://stayblz-app.com/pay/${SHORT}`.length < `https://stayblz-app.com/pay/${LEGACY}`.length, true);
});

test("every pay-token check accepts 22-character base64url tokens and 64-character hex tokens", () => {
  const files = [
    "src/share/payOg.ts",
    "src/authDestination.ts",
    "vercel.json",
    "middleware.ts",
    "api/og/pay/[token].ts",
    "api/og/pay-share/[token].ts",
  ];
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    assert.match(source, /\[A-Za-z0-9_-\]\{22\}|isPayToken/, file);
    if (file !== "middleware.ts" && file !== "api/og/pay/[token].ts" && file !== "api/og/pay-share/[token].ts") {
      assert.match(source, /\[0-9a-f\]\{64\}/, file);
    }
  }
  assert.match(readFileSync("src/share/payOg.ts", "utf8"), /\[0-9a-f\]\{64\}/);
  assert.match(readFileSync("src/share/payOg.ts", "utf8"), /\[A-Za-z0-9_-\]\{22\}/);
});

test("the pay preview title names the barn and keeps the client and lines out", () => {
  assert.equal(payShareTitle("Bishop Racing LLC"), "Invoice from Bishop Racing LLC");
  const preview = parsePayPreview({
    barnName: "Bishop Racing LLC",
    invoiceNumber: "BR-0010",
    amountDueCents: 116000,
    dueOn: "2027-06-01",
    billTo: { name: "Joe Jones" },
    lines: [{ description: "Day rate" }],
  });
  assert.equal(preview.barnName, "Bishop Racing LLC");
  assert.equal(preview.invoiceNumber, "BR-0010");
  assert.equal(preview.amountDueCents, 116000);
  assert.equal("billTo" in preview, false);
  const meta = buildPayShareMeta(SHORT, preview);
  assert.equal(meta.title, "Invoice BR-0010 from Bishop Racing LLC");
  assert.equal(meta.description, "$1,160.00 due Jun 1, 2027.");
  assert.equal(meta.image, `https://stayblz-app.com/api/og/pay/${SHORT}`);
  assert.equal(meta.url, `https://stayblz-app.com/pay/${SHORT}`);
  assert.doesNotMatch(JSON.stringify(meta), /Joe Jones|Day rate|Overdue|overdue/);
});

test("share text and status keep Paid and never say Overdue, even after the due date", () => {
  const overdue = parsePayPreview({
    barnName: "Supreme Q Racing",
    invoiceNumber: "SQR-0003",
    amountDueCents: 116000,
    dueOn: "2026-06-01",
    status: "overdue",
  });
  assert.equal(payStatusLabel(overdue.status), null);
  assert.equal(payShareDescription(overdue), "$1,160.00 due Jun 1, 2026.");
  assert.doesNotMatch(payShareDescription(overdue), /overdue/i);
  const paid = parsePayPreview({
    barnName: "Supreme Q Racing",
    invoiceNumber: "SQR-0003",
    amountDueCents: 0,
    dueOn: "2026-06-01",
    status: "paid",
  });
  assert.equal(payStatusLabel(paid.status), "Paid");
  assert.equal(payShareDescription(paid), "Paid. Invoice was due Jun 1, 2026.");
});

test("missing optional preview fields degrade to the barn name only", () => {
  const preview = parsePayPreview({ barnName: "Supreme Q Racing" });
  const meta = buildPayShareMeta(SHORT, preview);
  assert.equal(meta.title, "Invoice from Supreme Q Racing");
  assert.equal(meta.description, "View this invoice on Stayblz.");
  assert.equal(meta.image, `https://stayblz-app.com/api/og/pay/${SHORT}`);
  assert.equal(preview.message, PAY_PREVIEW_MESSAGE_DEFAULT);
});

test("the preview parser matches the backend card contract", () => {
  const preview = parsePayPreview({
    barnName: "Supreme Q Racing",
    invoiceNumber: "SQR-0003",
    amountDueCents: 116000,
    dueOn: "2026-06-01",
    status: "open",
    message: "",
    billTo: { name: "Saul Mendoza" },
    lines: [{ description: "Board" }],
  });
  assert.deepEqual(preview, {
    barnName: "Supreme Q Racing",
    invoiceNumber: "SQR-0003",
    amountDueCents: 116000,
    dueOn: "2026-06-01",
    status: "open",
    message: null,
  });
  assert.equal(parsePayPreview({ barnName: "Supreme Q Racing", dueOn: null, status: "paid", message: "Thank you for your business." }).dueOn, null);
  assert.equal(parsePayPreview({ barnName: "Supreme Q Racing", status: "void" }).status, "void");
  assert.equal(parsePayPreview({ barnName: "Supreme Q Racing", status: "cancelled" }).status, "cancelled");
});

test("preview message defaults, hides on empty, and clips at 80 characters", () => {
  assert.equal(parsePayPreview({ barnName: "Supreme Q Racing" }).message, "Thank you for your business.");
  assert.equal(parsePayPreview({ barnName: "Supreme Q Racing", message: "" }).message, null);
  assert.equal(parsePayPreview({ barnName: "Supreme Q Racing", message: "   " }).message, null);
  const custom = "Please pay by the due date. Thank you for boarding with us this month.";
  assert.equal(custom.length <= 80, true);
  assert.equal(parsePayPreview({ barnName: "Supreme Q Racing", message: custom }).message, custom);
  const long = `${"A".repeat(90)}`;
  assert.equal(parsePayPreview({ barnName: "Supreme Q Racing", message: long }).message, "A".repeat(80));
  assert.doesNotMatch(JSON.stringify(buildPayShareMeta(SHORT, parsePayPreview({ barnName: "Supreme Q Racing", message: custom }))), /Joe Jones/);
});

test("crawler HTML for a pay link includes Open Graph tags and noindex", () => {
  const html = injectPayShareMeta(readFileSync("index.html", "utf8"), buildPayShareMeta(SHORT, "Bishop Racing LLC"));
  assert.match(html, /<title>Invoice from Bishop Racing LLC<\/title>/);
  assert.match(html, /property="og:title" content="Invoice from Bishop Racing LLC"/);
  assert.match(html, /property="og:image" content="https:\/\/stayblz-app.com\/api\/og\/pay\/k7Qm2nX9pL4vR8wY3tZ1uA"/);
  assert.match(html, /property="og:url" content="https:\/\/stayblz-app.com\/pay\/k7Qm2nX9pL4vR8wY3tZ1uA"/);
  assert.match(html, /property="og:image:width" content="1200"/);
  assert.match(html, /property="og:image:height" content="630"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, /name="robots" content="noindex, nofollow"/);
  assert.doesNotMatch(html, /Joe Jones|Day rate/);
});

test("the frontend crawler rewrite and middleware both point at the personalized card", () => {
  const crawler = config().rewrites.find(
    (rewrite) => rewrite.source.startsWith("/pay/:token") && rewrite.has?.some((rule) => rule.key === "user-agent"),
  );
  assert.ok(crawler, "crawler rewrite for /pay/:token is missing");
  assert.equal(crawler.destination, "/api/og/pay-share/:token");
  assert.equal(destinationFor(`/pay/${SHORT}`, FACEBOOK), `/api/og/pay-share/${SHORT}`);
  assert.equal(destinationFor(`/pay/${LEGACY}`, WHATSAPP), `/api/og/pay-share/${LEGACY}`);
  assert.equal(destinationFor(`/pay/${SHORT}`, "Applebot/0.1"), `/api/og/pay-share/${SHORT}`);
  const share = payShareHtml(SHORT, parsePayPreview({ barnName: "Supreme Q Racing", amountDueCents: 116000, invoiceNumber: "SQR-0003" }));
  assert.match(share, /property="og:image" content="https:\/\/stayblz-app.com\/api\/og\/pay\/k7Qm2nX9pL4vR8wY3tZ1uA"/);
  assert.match(share, /property="og:url" content="https:\/\/stayblz-app.com\/pay\/k7Qm2nX9pL4vR8wY3tZ1uA"/);
  assert.match(share, /name="robots" content="noindex, nofollow"/);
  assert.match(share, /Invoice SQR-0003 from Supreme Q Racing/);
  assert.doesNotMatch(share, /api\.stayblz-app\.com\/api\/share\/pay/);
});

test("people opening a pay link still get the app shell, including iMessage Safari", () => {
  assert.equal(destinationFor(`/pay/${SHORT}`, CHROME), "/index.html");
  assert.equal(destinationFor(`/pay/${LEGACY}`, CHROME), "/index.html");
  assert.equal(destinationFor(`/pay/${SHORT}`, IMESSAGE), "/index.html");
});

test("pay middleware injects preview tags for every visitor, because iMessage does not identify as a crawler", () => {
  const source = readFileSync("middleware.ts", "utf8");
  assert.match(source, /"\/pay\/:token"/);
  assert.match(source, /loadPayPreview/);
  assert.match(source, /injectPayShareMeta/);
  assert.match(readFileSync("src/share/payPreviewFetch.ts", "utf8"), /\/api\/pay\/\$\{encodeURIComponent\(token\)\}\/preview/);
  assert.doesNotMatch(source, /\/api\/pay\/\$\{encodeURIComponent\(token\)\}`/);
});

test("the pay card endpoint reads preview only and ignores query text", () => {
  const image = readFileSync("api/og/pay/[token].ts", "utf8");
  const share = readFileSync("api/og/pay-share/[token].ts", "utf8");
  for (const source of [image, share]) {
    assert.match(source, /loadPayPreview/);
    assert.doesNotMatch(source, /\/api\/pay\/\$\{encodeURIComponent\(token\)\}`/);
    assert.doesNotMatch(source, /searchParams/);
    assert.match(source, /isPayToken/);
  }
  assert.match(image, /renderPayCardPng/);
});

test("pay card helpers stay unpublished, fonts sit beside the renderer, and middleware stays out of api/", () => {
  const image = readFileSync("api/og/pay/[token].ts", "utf8");
  const share = readFileSync("api/og/pay-share/[token].ts", "utf8");
  const helper = readFileSync("api/og/_lib/renderPayCard.ts", "utf8");
  const middleware = readFileSync("middleware.ts", "utf8");
  const payOg = readFileSync("src/share/payOg.ts", "utf8");

  assert.match(image, /from "\.\.\/_lib\/renderPayCard\.js"/);
  assert.equal(existsSync(join(dirname("api/og/pay/[token].ts"), "../_lib/renderPayCard.ts")), true);
  assert.equal(existsSync("api/og/renderPayCard.ts"), false);
  assert.equal(existsSync("api/renderPayCard.ts"), false);
  assert.doesNotMatch(image, /\.\.\/\.\.\/renderPayCard/);
  assert.doesNotMatch(share, /renderPayCard/);
  assert.doesNotMatch(share, /from ["'][^"']*api\//);
  assert.doesNotMatch(middleware, /from ["'][^"']*api\//);
  assert.doesNotMatch(middleware, /renderPayCard/);
  assert.doesNotMatch(payOg, /\/api\/og\/pay\//);
  assert.match(payOg, /\["https:\/\/stayblz-app.com", "api", "og", "pay", token\]\.join\("\/"\)/);
  assert.doesNotMatch(helper, /node:fs/);
  assert.doesNotMatch(helper, /new URL\(`\.\/fonts\/\$\{name\}`/);
  assert.match(helper, /new URL\("\.\/fonts\/Archivo-SemiBold\.ttf", import\.meta\.url\)/);
  assert.match(helper, /new URL\("\.\/fonts\/Archivo-Bold\.ttf", import\.meta\.url\)/);
  assert.match(helper, /new URL\("\.\/fonts\/Archivo-ExtraBold\.ttf", import\.meta\.url\)/);
  assert.doesNotMatch(helper, /Archivo-Regular/);

  for (const font of ["Archivo-SemiBold.ttf", "Archivo-Bold.ttf", "Archivo-ExtraBold.ttf"]) {
    assert.equal(existsSync(`api/og/_lib/fonts/${font}`), true, font);
  }
  assert.equal(existsSync("api/og/_lib/fonts/Archivo-Regular.ttf"), false);

  const published = [
    "api/og/pay/[token].ts",
    "api/og/pay-share/[token].ts",
    "api/og/post/[id]/[imageId].ts",
  ];
  for (const file of published) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/from "(\.[^"]+)"/g)) {
      const resolved = join(dirname(file), match[1].replace(/\.js$/, ".ts"));
      assert.equal(existsSync(resolved), true, `${file} -> ${match[1]}`);
    }
  }

  assert.equal(existsSync("api/og/_lib/renderPayCard.ts"), true);
});

test("the pay preview image is a 1200 by 630 PNG, and robots allow crawlers to read /pay/ and /api/og/", () => {
  const png = readFileSync("public/images/og-pay.png");
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  const robots = readFileSync("public/robots.txt", "utf8");
  assert.match(robots, /Allow: \/pay\//);
  assert.match(robots, /Allow: \/api\/og\//);
  assert.match(robots, /User-agent: facebookexternalhit/);
  assert.match(robots, /User-agent: Facebot/);
  assert.doesNotMatch(robots, /Disallow: \/pay\//);
});

test("a pay preview is reused for a minute, and a later rate limit keeps the last good card text", async () => {
  resetPayPreviewCache();
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    if (calls === 1) {
      return new Response(JSON.stringify({ barnName: "Supreme Q Racing", invoiceNumber: "SQR-0006" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ code: "auth_rate_limited" }), { status: 429 });
  }) as typeof fetch;
  try {
    const first = await loadPayPreview(SHORT);
    const second = await loadPayPreview(SHORT);
    assert.equal(first?.barnName, "Supreme Q Racing");
    assert.equal(second?.invoiceNumber, "SQR-0006");
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = original;
    resetPayPreviewCache();
  }
});
