import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

type Rewrite = {
  source: string;
  destination: string;
  has?: { type: string; key: string; value: string }[];
};

const LISTING_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const FACEBOOK = "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";
const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const config = () => JSON.parse(readFileSync("vercel.json", "utf8")) as { rewrites: Rewrite[] };

/** Compile a Vercel rewrite `source` the same way path-to-regexp does for these rules. */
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
    return rewrite.destination.replace(/:id\b/g, pathname.split("/").filter(Boolean).at(-1) ?? "");
  }
  return undefined;
}

test("social crawlers requesting a marketplace listing get the Open Graph share document", () => {
  const crawler = config().rewrites.find(
    (rewrite) => rewrite.source.startsWith("/marketplace/:id") && rewrite.has?.some((rule) => rule.key === "user-agent"),
  );
  assert.ok(crawler, "crawler rewrite for /marketplace/:id is missing");
  assert.equal(crawler.destination, "https://api.stayblz-app.com/api/share/marketplace/:id");
  assert.equal(
    destinationFor(`/marketplace/${LISTING_ID}`, FACEBOOK),
    `https://api.stayblz-app.com/api/share/marketplace/${LISTING_ID}`,
  );
  assert.equal(
    destinationFor(`/marketplace/${LISTING_ID}`, "Facebot/1.0"),
    `https://api.stayblz-app.com/api/share/marketplace/${LISTING_ID}`,
  );
});

test("people and the marketplace index still get the app shell", () => {
  assert.equal(destinationFor(`/marketplace/${LISTING_ID}`, CHROME), "/index.html");
  assert.equal(destinationFor("/marketplace", FACEBOOK), "/index.html");
  assert.equal(destinationFor("/marketplace", CHROME), "/index.html");
  assert.equal(destinationFor("/marketplace/create", FACEBOOK), "/index.html");
  assert.equal(destinationFor("/marketplace/my-listings", FACEBOOK), "/index.html");
});

test("the Facebook share path still rewrites to the listing Open Graph document", () => {
  const share = config().rewrites.find((rewrite) => rewrite.source === "/share/marketplace/:id");
  assert.equal(share?.destination, "https://api.stayblz-app.com/api/share/marketplace/:id");
  assert.equal(
    destinationFor(`/share/marketplace/${LISTING_ID}`, FACEBOOK),
    `https://api.stayblz-app.com/api/share/marketplace/${LISTING_ID}`,
  );
  assert.equal(
    destinationFor(`/share/marketplace/${LISTING_ID}`, CHROME),
    `https://api.stayblz-app.com/api/share/marketplace/${LISTING_ID}`,
  );
});

test("the crawler rewrite sits before the SPA catch-all and uses a Vercel-safe user-agent regex", () => {
  const rewrites = config().rewrites;
  const crawlerIndex = rewrites.findIndex((rewrite) => rewrite.source.startsWith("/marketplace/:id"));
  const spaIndex = rewrites.findIndex((rewrite) => rewrite.destination === "/index.html");
  const shareIndex = rewrites.findIndex((rewrite) => rewrite.source === "/share/marketplace/:id");
  assert.ok(crawlerIndex >= 0 && spaIndex >= 0 && shareIndex >= 0);
  assert.ok(shareIndex < crawlerIndex);
  assert.ok(crawlerIndex < spaIndex);
  const ua = rewrites[crawlerIndex].has?.find((rule) => rule.key === "user-agent")?.value ?? "";
  assert.doesNotMatch(ua, /\(\?i/);
  assert.doesNotThrow(() => new RegExp(ua));
  assert.match(FACEBOOK, new RegExp(ua));
  assert.doesNotMatch(CHROME, new RegExp(ua));
});

test("the homepage fallback Open Graph image is a 1200 by 630 same-origin card", () => {
  const html = readFileSync("index.html", "utf8");
  assert.match(html, /property="og:image" content="https:\/\/stayblz-app.com\/images\/og-default\.png"/);
  assert.match(html, /property="og:image:width" content="1200"/);
  assert.match(html, /property="og:image:height" content="630"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.doesNotMatch(html, /icons\/icon-512\.png/);
  const png = readFileSync("public/images/og-default.png");
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  const spa = config().rewrites.find((rewrite) => rewrite.destination === "/index.html");
  assert.match(spa?.source ?? "", /images\//);
  const csp = JSON.parse(readFileSync("vercel.json", "utf8")).headers[0].headers.find(
    (header: { key: string }) => header.key === "Content-Security-Policy",
  ).value as string;
  assert.match(csp, /img-src 'self'/);
});
