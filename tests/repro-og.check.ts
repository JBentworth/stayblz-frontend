import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { allowedDestination } from "../src/authDestination.ts";
import { injectReproShareMeta, isReproShareToken, reproShareCardCopy, reproShareHtml, reproShareTitle, buildReproShareMeta } from "../src/share/reproOg.ts";
import { parseReproPreview, reproKindLabel } from "../src/share/reproPreview.ts";
import { shareJoinCopy, shareJoinHref } from "../src/share/shareJoin.ts";
import { attributionFromSearch } from "../src/share/links.ts";
import { barnInitials, publicShareExtras } from "../src/reproduction/publicShareView.ts";
import type { PublicReport } from "../src/reproduction/types.ts";

type Rewrite = {
  source: string;
  destination: string;
  has?: { type: string; key: string; value: string }[];
};

const TOKEN = "public-token-abcdefghijklmnopqrstuv";
const LIVE = "abcdefghijklmnopqrstuvwx12345678";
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

test("reproduction share tokens match the backend length and charset", () => {
  assert.equal(isReproShareToken(TOKEN), true);
  assert.equal(isReproShareToken(LIVE), true);
  assert.equal(LIVE.length, 32);
  assert.equal(isReproShareToken("short"), false);
  assert.equal(isReproShareToken("a".repeat(23)), false);
  assert.equal(allowedDestination(`/repro/share/${TOKEN}`), true);
});

test("the preview parser keeps barn and kind, and drops mare, notes, and contacts", () => {
  const preview = parseReproPreview({
    barnName: "Test stable",
    reportType: "pregnancy_report",
    mare: { name: "Silver Mare" },
    customNote: "Heartbeat confirmed this morning.",
    recipientName: "Pat Owner",
    recipientEmail: "pat@example.test",
    title: "Silver Mare pregnancy report",
  });
  assert.deepEqual(preview, { barnName: "Test stable", reportType: "pregnancy_report" });
  assert.equal(parseReproPreview({ stableName: "Test stable", reportType: "foaling_report" }).barnName, "Test stable");
  assert.equal(parseReproPreview({ reportType: "unknown" }).reportType, null);
  assert.equal(reproKindLabel("mare_check"), "Mare check");
});

test("preview title and description name the barn and kind only", () => {
  const preview = parseReproPreview({
    barnName: "Test stable",
    reportType: "pregnancy_report",
    mare: { name: "Silver Mare" },
    customNote: "Heartbeat confirmed this morning.",
  });
  const meta = buildReproShareMeta(TOKEN, preview);
  assert.equal(reproShareTitle(preview), "Pregnancy report from Test stable");
  assert.equal(meta.title, "Pregnancy report from Test stable");
  assert.equal(meta.description, "View this update from Test stable.");
  assert.equal(meta.url, `https://stayblz-app.com/repro/share/${TOKEN}`);
  assert.equal(meta.image, `https://stayblz-app.com/api/og/repro/${TOKEN}`);
  assert.doesNotMatch(JSON.stringify(meta), /Silver Mare|Heartbeat|Pat Owner|pat@example/);
});

test("missing preview fields fall back to a type-specific Stayblz card", () => {
  const meta = buildReproShareMeta(TOKEN, null);
  assert.equal(meta.title, "Reproduction update on Stayblz");
  assert.equal(meta.description, "A barn shared a reproduction update on Stayblz.");
  assert.equal(meta.image, `https://stayblz-app.com/api/og/repro/${TOKEN}`);
  assert.equal(meta.url, `https://stayblz-app.com/repro/share/${TOKEN}`);
});

test("crawler HTML for a reproduction share includes Open Graph tags and noindex", () => {
  const html = injectReproShareMeta(
    readFileSync("index.html", "utf8"),
    buildReproShareMeta(TOKEN, parseReproPreview({ barnName: "Test stable", reportType: "foaling_report" })),
  );
  assert.match(html, /<title>Foaling report from Test stable<\/title>/);
  assert.match(html, /property="og:title" content="Foaling report from Test stable"/);
  assert.match(html, /property="og:url" content="https:\/\/stayblz-app.com\/repro\/share\/public-token-abcdefghijklmnopqrstuv"/);
  assert.match(html, /property="og:image" content="https:\/\/stayblz-app.com\/api\/og\/repro\/public-token-abcdefghijklmnopqrstuv"/);
  assert.match(html, /property="og:image:width" content="1200"/);
  assert.match(html, /property="og:image:height" content="630"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, /name="robots" content="noindex, nofollow"/);
  assert.doesNotMatch(html, /Silver Mare|Heartbeat/);
});

test("the frontend crawler rewrite points at the reproduction share HTML", () => {
  const crawler = config().rewrites.find(
    (rewrite) => rewrite.source.startsWith("/repro/share/:token") && rewrite.has?.some((rule) => rule.key === "user-agent"),
  );
  assert.ok(crawler, "crawler rewrite for /repro/share/:token is missing");
  assert.equal(crawler.destination, "/api/og/repro-share/:token");
  assert.equal(destinationFor(`/repro/share/${TOKEN}`, FACEBOOK), `/api/og/repro-share/${TOKEN}`);
  assert.equal(destinationFor(`/repro/share/${LIVE}`, WHATSAPP), `/api/og/repro-share/${LIVE}`);
  const share = reproShareHtml(TOKEN, parseReproPreview({ barnName: "Test stable", reportType: "update" }));
  assert.match(share, /property="og:url" content="https:\/\/stayblz-app.com\/repro\/share\/public-token-abcdefghijklmnopqrstuv"/);
  assert.match(share, /name="robots" content="noindex, nofollow"/);
  assert.match(share, /Barn update from Test stable/);
});

test("people opening a reproduction share still get the app shell, including iMessage Safari", () => {
  assert.equal(destinationFor(`/repro/share/${TOKEN}`, CHROME), "/index.html");
  assert.equal(destinationFor(`/repro/share/${TOKEN}`, IMESSAGE), "/index.html");
});

test("middleware and card handlers read preview only, never the view-counting report", () => {
  const source = readFileSync("middleware.ts", "utf8");
  assert.match(source, /"\/repro\/share\/:token"/);
  assert.match(source, /loadReproPreview/);
  assert.match(source, /\/api\/reproduction\/share\/\$\{encodeURIComponent\(token\)\}\/preview/);
  assert.doesNotMatch(source, /\/api\/reproduction\/share\/\$\{encodeURIComponent\(token\)\}`/);
  const image = readFileSync("api/og/repro/[token].ts", "utf8");
  const share = readFileSync("api/og/repro-share/[token].ts", "utf8");
  for (const file of [image, share]) {
    assert.match(file, /\/api\/reproduction\/share\/\$\{encodeURIComponent\(token\)\}\/preview/);
    assert.doesNotMatch(file, /\/api\/reproduction\/share\/\$\{encodeURIComponent\(token\)\}`/);
    assert.doesNotMatch(file, /searchParams/);
    assert.match(file, /isReproShareToken/);
  }
});

test("share card helpers stay unpublished, and middleware stays out of api/", () => {
  const image = readFileSync("api/og/repro/[token].ts", "utf8");
  const share = readFileSync("api/og/repro-share/[token].ts", "utf8");
  const helper = readFileSync("api/og/_lib/renderShareCard.ts", "utf8");
  const middleware = readFileSync("middleware.ts", "utf8");
  const reproOg = readFileSync("src/share/reproOg.ts", "utf8");

  assert.match(image, /from "\.\.\/_lib\/renderShareCard\.js"/);
  assert.equal(existsSync(join(dirname("api/og/repro/[token].ts"), "../_lib/renderShareCard.ts")), true);
  assert.doesNotMatch(share, /renderShareCard/);
  assert.doesNotMatch(share, /from ["'][^"']*api\//);
  assert.doesNotMatch(middleware, /from ["'][^"']*api\//);
  assert.doesNotMatch(middleware, /renderShareCard/);
  assert.doesNotMatch(reproOg, /\/api\/og\/repro\//);
  assert.match(reproOg, /\["https:\/\/stayblz-app.com", "api", "og", "repro", token\]\.join\("\/"\)/);
  assert.doesNotMatch(helper, /node:fs/);
  assert.match(helper, /new URL\("\.\/fonts\/Archivo-SemiBold\.ttf", import\.meta\.url\)/);
  assert.match(helper, /new URL\("\.\/fonts\/Archivo-Bold\.ttf", import\.meta\.url\)/);
  assert.match(helper, /new URL\("\.\/fonts\/Archivo-ExtraBold\.ttf", import\.meta\.url\)/);

  const published = ["api/og/repro/[token].ts", "api/og/repro-share/[token].ts"];
  for (const file of published) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/from "(\.[^"]+)"/g)) {
      const resolved = join(dirname(file), match[1].replace(/\.js$/, ".ts"));
      assert.equal(existsSync(resolved), true, `${file} -> ${match[1]}`);
    }
  }
});

test("join attribution stays on /join and keeps the share token off the signup link", () => {
  assert.equal(shareJoinHref("repro_update"), "/join?utm_source=repro_share&utm_medium=share&utm_campaign=repro_update");
  assert.doesNotMatch(shareJoinHref("repro_update"), /public-token|repro\/share/);
  assert.deepEqual(attributionFromSearch("?utm_source=repro_share&utm_medium=share&utm_campaign=repro_update"), {
    utm_source: "repro_share",
    utm_medium: "share",
    utm_campaign: "repro_update",
  });
});

test("preview cards name the barn, and the fallback reads as a barn update", () => {
  assert.deepEqual(reproShareCardCopy({ barnName: "Supreme Q Racing", reportType: "pregnancy_report" }), {
    kicker: "Reproduction",
    fromLabel: "From",
    hero: "Supreme Q Racing",
    line: "Pregnancy report",
    action: "View update",
  });
  assert.equal(reproShareCardCopy(null).hero, "An update from your barn");
  assert.doesNotMatch(JSON.stringify(reproShareCardCopy(null)), /Stayblz barn/);
});

test("the join card promises horse-owner features Stayblz already offers", () => {
  const copy = shareJoinCopy("repro_update", "Supreme Q Racing");
  assert.equal(copy.title, "Keep your horses in one place");
  assert.equal(copy.line, "Supreme Q Racing uses Stayblz. Join free to follow your horses and get race alerts.");
  assert.doesNotMatch(`${copy.title} ${copy.line}`, /Silver Lining|barn news|receipt|invoice|this report/i);
});

test("optional barn logo, sent date, and mare photo stay hidden until the report returns them", () => {
  const base = {
    title: "Silver Lining pregnancy report",
    reportType: "pregnancy_report",
    customNote: "",
    stableName: "Supreme Q Racing",
    mare: { name: "Silver Lining", breed: "Thoroughbred", color: "Bay" },
    breeding: null,
    checks: [],
    pregnancy: null,
    foaling: null,
    media: [],
    expiresAt: null,
  } as PublicReport;
  assert.deepEqual(publicShareExtras(base), { sentAt: null, barnLogoUrl: null, marePhotoUrl: null });
  assert.deepEqual(
    publicShareExtras({
      ...base,
      sentAt: "2026-12-28T18:00:00.000Z",
      stableLogoUrl: "https://cdn.example.test/barn.png",
      mare: { ...base.mare, photoUrl: "/api/horses/photo" },
    }),
    {
      sentAt: "2026-12-28T18:00:00.000Z",
      barnLogoUrl: "https://cdn.example.test/barn.png",
      marePhotoUrl: "/api/horses/photo",
    },
  );
  assert.equal(publicShareExtras({ ...base, stableLogoUrl: "javascript:alert(1)" }).barnLogoUrl, null);
  assert.equal(barnInitials("Supreme Q Racing"), "SQ");
});

test("the reproduction preview image is a 1200 by 630 PNG, and robots allow crawlers to read /repro/share/", () => {
  const png = readFileSync("public/images/og-repro.png");
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  const robots = readFileSync("public/robots.txt", "utf8");
  assert.match(robots, /Allow: \/repro\/share\//);
  assert.match(robots, /Allow: \/api\/og\//);
  assert.doesNotMatch(robots, /Disallow: \/repro\/share\//);
});
