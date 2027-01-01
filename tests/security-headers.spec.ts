import { test, expect } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { photoSrc } from "../src/nominations/HubPhoto";

// vercel.json allows exactly one inline script by hash. Editing the theme script in
// index.html without updating the hash would blank the theme in production.
test("the production CSP allows the inline theme script and stays strict", () => {
  // Git stores (and Vercel serves) LF line endings; a Windows checkout may have CRLF, which changes the hash.
  const html = readFileSync("index.html", "utf8").replace(/\r\n/g, "\n");
  const config = JSON.parse(readFileSync("vercel.json", "utf8"));
  const csp: string = config.headers[0].headers.find(
    (h: { key: string }) => h.key === "Content-Security-Policy",
  ).value;
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  expect(scripts).toHaveLength(1);
  const hash = "sha256-" + createHash("sha256").update(scripts[0]).digest("base64");
  expect(csp).toContain(`'${hash}'`);
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("worker-src 'self' blob:");
  expect(csp).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/);
});

// Site-wide security rules (stayblz-backend/docs/security.md). These read the files, no browser needed.
const config = () => JSON.parse(readFileSync("vercel.json", "utf8"));
const siteHeaders = (): Record<string, string> =>
  Object.fromEntries(config().headers[0].headers.map((h: { key: string; value: string }) => [h.key.toLowerCase(), h.value]));

test("every page is sent with the protective headers", () => {
  const h = siteHeaders();
  expect(config().headers[0].source).toBe("/(.*)");
  expect(h["strict-transport-security"]).toMatch(/max-age=\d{8,}/);
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(readFileSync("index.html", "utf8")).toContain('<meta name="referrer" content="strict-origin-when-cross-origin" />');
  expect(h["cross-origin-opener-policy"]).toBe("same-origin-allow-popups");
  // Calls need camera/mic/screen for Stayblz itself. Catalog checkout may use the browser Payment Request API
  // for Apple Pay and Google Pay (Billing's card fields keep wallets off). Card numbers still stay inside Stripe's frame.
  expect(h["permissions-policy"]).toContain("camera=(self)");
  expect(h["permissions-policy"]).toContain('payment=(self "https://js.stripe.com" "https://*.stripe.com")');
  // Stayblz talks to its own /api, Stripe for the catalog Payment Element, X's embed, Google Identity Services, Apple sign-in, and Plaid Link.
  expect(h["content-security-policy"]).toMatch(/connect-src 'self' https:\/\/api\.stripe\.com https:\/\/js\.stripe\.com https:\/\/syndication\.twitter\.com https:\/\/cdn\.syndication\.twimg\.com https:\/\/accounts\.google\.com\/gsi\/ https:\/\/appleid\.apple\.com https:\/\/cdn\.plaid\.com https:\/\/production\.plaid\.com https:\/\/sandbox\.plaid\.com(;|$)/);
  expect(h["content-security-policy"]).toContain("https://js.stripe.com");
  expect(h["content-security-policy"]).not.toMatch(/connect-src[^;]*\*/);
  // Stallion roster photos are rehosted on this project's public Storage bucket.
  // Special:FilePath?width=960 redirects to thumb.wikimedia.org. Flickr stays on live.staticflickr.com.
  // An admin override is served from this site (/api/nominations/tracks/:id/photo), so img-src 'self' covers it.
  expect(h["content-security-policy"]).toContain("https://sxeienenawvnysnrtgyd.supabase.co");
  expect(h["content-security-policy"]).toContain("https://upload.wikimedia.org");
  expect(h["content-security-policy"]).toContain("https://thumb.wikimedia.org");
  expect(h["content-security-policy"]).toContain("https://commons.wikimedia.org");
  expect(h["content-security-policy"]).toContain("https://live.staticflickr.com");
  expect(h["content-security-policy"]).toContain("https://static.wixstatic.com");
  expect(h["content-security-policy"]).toContain("https://falesranch.com");
  expect(h["content-security-policy"]).toContain("https://img1.wsimg.com");
  expect(h["content-security-policy"]).toContain("https://static.americasbestracing.net");
  // Stallion farm photos stay on the farm host. img-src https: lets those pictures load.
  expect(h["content-security-policy"]).toMatch(/img-src [^;]*\bhttps:(?:\s|;)/);
  expect(h["content-security-policy"]).not.toMatch(/script-src [^;]*\bhttps:(?:\s|;)/);
  expect(h["content-security-policy"]).not.toMatch(/connect-src [^;]*\bhttps:(?:\s|;)/);
  // The framed share card is a same-origin image (/api/og/...), so img-src 'self' already allows it.
  expect(h["content-security-policy"]).toMatch(/img-src 'self'/);
  expect(h["content-security-policy"]).toContain("form-action 'self'");
});

function imgSrcAllows(policy: string, url: string): boolean {
  const directive = policy.split(";").map((part) => part.trim()).find((part) => part.startsWith("img-src "));
  const sources = (directive ?? "").slice("img-src ".length).split(/\s+/);
  if (sources.includes("https:") && url.startsWith("https://")) return true;
  const host = new URL(url).host;
  return sources.some((source) => {
    if (!source.startsWith("https://")) return false;
    const pattern = source.slice("https://".length);
    if (pattern.startsWith("*.")) {
      const rest = pattern.slice(2);
      return host === rest || host.endsWith(`.${rest}`);
    }
    return host === pattern;
  });
}

test("hub photo URLs are hosts img-src already allows", () => {
  // These are the shapes the live seed sends. A blocked host makes the image error,
  // and the directory and the track page then paint the pastel initials.
  const policy = siteHeaders()["content-security-policy"];
  const samples = [
    "https://commons.wikimedia.org/wiki/Special:FilePath/University_of_Louisville_marching_band,_Churchill_Downs_Twin_Spires.jpg?width=960",
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/22/Belmont_Park_grandstand.jpg/960px-Belmont_Park_grandstand.jpg",
    "https://live.staticflickr.com/1263/1309779298_324d835ffb_b.jpg",
    "https://upload.wikimedia.org/wikipedia/commons/thumb/1/19/Churchill_Downs_-_Louisville_Kentucky.jpg/960px-Churchill_Downs_-_Louisville_Kentucky.jpg",
  ];
  for (const url of samples) {
    const shown = photoSrc(url);
    expect(imgSrcAllows(policy, shown), shown).toBe(true);
  }
});

test("the CSP lets in Stripe's card fields and nothing else new", () => {
  const csp = new Map(
    siteHeaders()
      ["content-security-policy"].split(";")
      .map((d) => d.trim().split(/\s+/))
      .map(([name, ...sources]) => [name, sources] as const),
  );
  const stripeScript = ["https://js.stripe.com", "https://*.js.stripe.com"];
  const googleGis = "https://accounts.google.com/gsi/";
  const plaidConnect = ["https://cdn.plaid.com", "https://production.plaid.com", "https://sandbox.plaid.com"];
  // The page talks to its own /api, Stripe, X's official embed, Google Identity Services, and Plaid Link.
  expect(csp.get("connect-src")).toEqual(["'self'", "https://api.stripe.com", "https://js.stripe.com", "https://syndication.twitter.com", "https://cdn.syndication.twimg.com", googleGis, "https://appleid.apple.com", ...plaidConnect]);
  // Stripe.js, X's widgets.js, Google's sign-in script, Apple's sign-in script, and Plaid Link.
  expect(csp.get("script-src")).toEqual(["'self'", expect.stringMatching(/^'sha256-[A-Za-z0-9+/=]+'$/), ...stripeScript, "https://platform.twitter.com", "https://accounts.google.com/gsi/client", "https://appleid.cdn-apple.com", "https://cdn.plaid.com"]);
  expect(csp.get("style-src")).toEqual(["'self'", "'unsafe-inline'", "https://accounts.google.com/gsi/style"]);
  // Stripe's card fields, YouTube, X's embed frame, Google's sign-in frame, and Plaid Link.
  expect(csp.get("frame-src")).toEqual(["https://www.youtube-nocookie.com", "https://www.youtube.com", ...stripeScript, "https://hooks.stripe.com", "https://platform.twitter.com", "https://syndication.twitter.com", googleGis, "https://appleid.apple.com", "https://cdn.plaid.com"]);
  // Stripe's own pictures, and the bank's check posting back to Stripe.
  expect(csp.get("img-src")?.filter((s) => s.includes("stripe"))).toEqual(["https://*.stripe.com"]);
  expect(csp.get("form-action")).toEqual(["'self'", "https://hooks.stripe.com"]);
  for (const name of ["default-src", "style-src", "font-src", "media-src", "object-src", "base-uri", "frame-ancestors"])
    expect(csp.get(name)?.join(" ") ?? "", name).not.toContain("stripe");
});

test("the API is reached only through the same-origin /api proxy", () => {
  const rewrite = config().rewrites.find((r: { destination?: string }) =>
    typeof r.destination === "string" && r.destination.includes("api.stayblz-app.com"),
  );
  // HTTPS to our own API host only (AWS since 2026-12-02; Render before).
  expect(rewrite?.destination).toMatch(/^https:\/\/api\.stayblz-app\.com\/api\//);
  // The framed share card is a function on this project. It is not proxied.
  expect(rewrite?.source).toBe("/api/((?!og/).*)");
  const spa = config().rewrites.find((r: { destination?: string }) => r.destination === "/index.html");
  expect(spa?.source).toBe("/((?!api/|assets/|fonts/|images/|icons/|media/|\\.well-known/|pdf\\.worker\\.min\\.mjs).*)");
});

test("index.html and SPA fallbacks are never cached, and hashed assets stay immutable", () => {
  const headers = config().headers as { source: string; headers: { key: string; value: string }[] }[];
  const cache = (source: string) =>
    headers.find((entry) => entry.source === source)?.headers.find((header) => header.key === "Cache-Control")?.value;
  expect(cache("/")).toBe("no-cache, no-store, must-revalidate");
  expect(cache("/index.html")).toBe("no-cache, no-store, must-revalidate");
  expect(cache("/assets/(.*)")).toBe("public, max-age=31536000, immutable");
  const spa = headers.find((entry) => entry.source.startsWith("/((?!api/|assets/"));
  expect(spa?.headers.find((header) => header.key === "Cache-Control")?.value).toBe("no-cache, no-store, must-revalidate");
});

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(tsx?|js)$/.test(entry.name)) out.push(full);
  }
  return out;
}
const lines = () =>
  [...sourceFiles("src"), "public/sw.js"].flatMap((file) =>
    readFileSync(file, "utf8")
      .split("\n")
      .map((text, i) => ({ where: `${file}:${i + 1}`, text })),
  );

test("no code turns text into live HTML or script", () => {
  // Messages, posts, names and listings are shown as text. Formatting goes through our own safe renderers
  // (chatMarkdown.tsx, RichText.tsx), never through raw HTML.
  const risky = /dangerouslySetInnerHTML|\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML|document\.write\(|\beval\(|new Function\(|setTimeout\(\s*["'`]|javascript:/;
  expect(lines().filter((l) => risky.test(l.text)).map((l) => l.where)).toEqual([]);
});

test("links that open a new tab can't control Stayblz's tab", () => {
  const bad = lines().filter((l) => /target=["{]?["']?_blank/.test(l.text) && !/noopener|noreferrer/.test(l.text));
  expect(bad.map((l) => l.where)).toEqual([]);
});

test("the browser bundle holds no secrets", () => {
  // Anything in a VITE_* variable is downloaded by every visitor.
  const names = new Set(lines().flatMap((l) => [...l.text.matchAll(/import\.meta\.env\.(VITE_[A-Z0-9_]+)/g)].map((m) => m[1])));
  for (const name of names) expect(name).not.toMatch(/SECRET|PRIVATE|PASSWORD|SERVICE|TOKEN|_KEY$/);
  const secret = /sk_live_|sb_secret_|eyJhbGciOi[\w-]{20,}\.[\w-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY|AKIA[0-9A-Z]{16}|sk-ant-/;
  expect(lines().filter((l) => secret.test(l.text)).map((l) => l.where)).toEqual([]);
  // No session tokens in storage that page scripts can read: sessions live in HttpOnly cookies only
  // (api.ts keeps the local-development demo token, on lines gated by import.meta.env.DEV).
  const stored = lines().filter(
    (l) => /(localStorage|sessionStorage)\.setItem\([^)]*(token|session|password)/i.test(l.text) && !/import\.meta\.env\.DEV/.test(l.text),
  );
  expect(stored.map((l) => l.where)).toEqual([]);
});
