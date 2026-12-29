import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildPayShareMeta, injectPayShareMeta, isPayToken, payShareTitle } from "../src/share/payOg.ts";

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

test("the pay preview title names the barn and keeps private details out", () => {
  assert.equal(payShareTitle("Bishop Racing LLC"), "Invoice from Bishop Racing LLC");
  const meta = buildPayShareMeta(SHORT, "Bishop Racing LLC");
  assert.equal(meta.title, "Invoice from Bishop Racing LLC");
  assert.equal(meta.description, "Pay this invoice securely with Stayblz.");
  assert.equal(meta.image, "https://stayblz-app.com/images/og-pay.png");
  assert.equal(meta.url, `https://stayblz-app.com/pay/${SHORT}`);
  assert.doesNotMatch(JSON.stringify(meta), /Joe Jones|12500|Day rate/);
});

test("crawler HTML for a pay link includes Open Graph tags and noindex", () => {
  const html = injectPayShareMeta(readFileSync("index.html", "utf8"), buildPayShareMeta(SHORT, "Bishop Racing LLC"));
  assert.match(html, /<title>Invoice from Bishop Racing LLC<\/title>/);
  assert.match(html, /property="og:title" content="Invoice from Bishop Racing LLC"/);
  assert.match(html, /property="og:image" content="https:\/\/stayblz-app.com\/images\/og-pay.png"/);
  assert.match(html, /property="og:image:width" content="1200"/);
  assert.match(html, /property="og:image:height" content="630"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, /name="robots" content="noindex, nofollow"/);
  assert.doesNotMatch(html, /Joe Jones|\$10\.00|Day rate/);
});

test("social crawlers requesting a pay link get the Open Graph share document", () => {
  const crawler = config().rewrites.find(
    (rewrite) => rewrite.source.startsWith("/pay/:token") && rewrite.has?.some((rule) => rule.key === "user-agent"),
  );
  assert.ok(crawler, "crawler rewrite for /pay/:token is missing");
  assert.equal(crawler.destination, "https://api.stayblz-app.com/api/share/pay/:token");
  assert.equal(destinationFor(`/pay/${SHORT}`, FACEBOOK), `https://api.stayblz-app.com/api/share/pay/${SHORT}`);
  assert.equal(destinationFor(`/pay/${LEGACY}`, WHATSAPP), `https://api.stayblz-app.com/api/share/pay/${LEGACY}`);
  assert.equal(destinationFor(`/pay/${SHORT}`, "Applebot/0.1"), `https://api.stayblz-app.com/api/share/pay/${SHORT}`);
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
  assert.match(source, /\/api\/pay\/\$\{encodeURIComponent\(token\)\}\/preview/);
  assert.doesNotMatch(source, /\/api\/pay\/\$\{encodeURIComponent\(token\)\}`/);
});

test("the pay preview image is a 1200 by 630 PNG, and robots allow crawlers to read /pay/", () => {
  const png = readFileSync("public/images/og-pay.png");
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  const robots = readFileSync("public/robots.txt", "utf8");
  assert.match(robots, /Allow: \/pay\//);
  assert.doesNotMatch(robots, /Disallow: \/pay\//);
});
