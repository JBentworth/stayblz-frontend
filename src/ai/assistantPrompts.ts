import { APP_ZONE, fmt, zoneAbbr } from "../appTime";

/** Contextual suggestion chips for the current signed-in route. */
export function promptsForPath(pathname: string, barnOffice: boolean, hasBarn = false): string[] {
  if (barnOffice) {
    if (pathname.includes("/invoices")) return ["Who still needs an invoice?", "How do I send a pay link?", "Show overdue invoices"];
    if (pathname.includes("/clients")) return ["Who owes me money?", "How do I add a horse owner?", "Remind late owners"];
    if (pathname.includes("/charges")) return ["How do I add a board charge?", "Bill owners for unbilled charges"];
    if (pathname.includes("/settings")) return ["Walk me through Stripe setup", "How do payouts work?"];
    if (pathname.includes("/statements")) return ["How do owner statements work?", "Who is on this horse?"];
    return ["Who owes me money?", "Bill an owner", "Walk me through Barn Office setup"];
  }
  if (pathname.startsWith("/nominations")) return ["Which nomination payments are due?", "How do I nominate a horse?", "Show this month's deadlines"];
  if (pathname.startsWith("/inventory") || pathname.startsWith("/account/horses")) return ["How do I add a horse?", "Which horses are in this barn?"];
  if (pathname.startsWith("/stayblz-data") || pathname.startsWith("/tv")) return ["What's racing today?", "Find a horse on the card"];
  if (pathname.startsWith("/claim-game")) return ["How do Claim Game filters work?", "Show horses that match my rules"];
  if (pathname.startsWith("/marketplace")) return ["How do I list a horse?", "What should a listing include?"];
  if (pathname.startsWith("/billing")) return ["What do I owe?", "How do I pay a barn invoice?"];
  if (pathname.startsWith("/community") || pathname.startsWith("/messages")) return ["How do I message a member?", "Where are my feeds?"];
  if (pathname.startsWith("/ai")) return ["Pick a mare and compare stallion matches", "How do I use this page?"];
  if ((pathname.startsWith("/dashboard") || pathname === "/") && hasBarn) {
    return ["Which horses in this barn are entered today?", "Summarize barn invoices", "Which nomination payments are due?"];
  }
  return ["What needs my attention today?", "Remind me to bill an owner", "How do I collect an overdue payment?"];
}

export function isWalkthroughAsk(message: string) {
  const text = message.trim().toLowerCase();
  return (
    text === "show me how this page works" ||
    text.startsWith("how do i use this") ||
    /how (does|do) this page work/.test(text) ||
    text === "walk me through barn office setup" ||
    text === "walk me through setup" ||
    text.startsWith("how do i ") ||
    text.startsWith("how does ")
  );
}

/** Built-in page overview used when a walkthrough send cannot reach the assistant. */
export function pageOverviewForPath(pathname: string, barnOffice: boolean) {
  if (barnOffice || pathname.startsWith("/workspace/billing")) {
    if (pathname.includes("/invoices")) return "This is Barn Office invoices. You can review drafts, open bills, and send a pay link. Confirm with Anna before anything is sent.";
    if (pathname.includes("/clients")) return "This is Barn Office clients. You can see horse owners, who owes money, and open a client to check shares and balances.";
    if (pathname.includes("/charges")) return "This is Barn Office charges. Add day rates, board, vet, and other costs here. Unbilled charges can be billed to owners after you confirm.";
    if (pathname.includes("/settings")) return "This is Barn Office settings. Set up payouts, invoice email, and payment options. Stripe setup stays on this page.";
    if (pathname.includes("/statements")) return "This is owner statements. Open a horse to see that owner's charges, payments, and remaining balance.";
    if (pathname.includes("/payouts")) return "This is Barn Office payouts. Check what can be paid out to the stable bank after owners pay.";
    if (pathname.includes("/bank")) return "This is Bank & profitability. Link accounts when that feature is on, then review income, expenses, and categories.";
    return "This is Barn Office overview. Day rates, bills, and late fees sit at the top. Below that you can see who has paid, open invoices, and bank activity. Ask Anna before any bill is sent.";
  }
  if (pathname.startsWith("/nominations")) return "This is Nominations. You can see upcoming stakes, due dates, and which horses still need a nomination payment.";
  if (pathname.startsWith("/inventory") || pathname.startsWith("/account/horses")) return "This is Inventory. Search or filter the barn, open a horse, or add a horse with the new-horse action.";
  if (pathname.startsWith("/stayblz-data") || pathname.startsWith("/tv")) return "This is Stayblz Data. Use the tabs for entries, results, horses, and stats, then open a race or horse for the full card.";
  if (pathname.startsWith("/challenge")) return "This is the Stayblz Racing Challenge. Check the pool, leaderboard, nominations, and payout readiness from these pages.";
  if (pathname.startsWith("/claim-game")) return "This is Claim Game. Filter horses, save a shortlist, and open a horse to read claiming value and risks.";
  if (pathname.startsWith("/marketplace")) return "This is Marketplace. Browse listings, open a horse, or list a horse from your barn.";
  if (pathname.startsWith("/billing")) return "This is Billing. Review what you owe, saved payment methods, and invoices from your barns.";
  if (pathname.startsWith("/community") || pathname.startsWith("/messages") || pathname.startsWith("/feeds")) return "This is Community. Read feeds, open a post, or message a member from here.";
  if (pathname.startsWith("/ai")) return "This is Stallion Match. Pick a mare, compare ranked stallions, and review the notes before you use them.";
  if (pathname.startsWith("/dashboard") || pathname === "/") return "This is your dashboard. Check your horses, race activity, and jump to Barn Office, Inventory, or Stayblz Data from here.";
  return "This page is part of Stayblz. Use the menu to move around, or ask again once Stayblz AI can reach the server.";
}

function clip(value: string, max: number) {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

/** Visible race and entry lines, so a reminder cannot invent a run day that is not on the page. */
export function visibleRaceFacts(root: ParentNode | null = typeof document === "undefined" ? null : document) {
  if (!root) return "";
  const bits: string[] = [];
  const nodes = root.querySelectorAll(
    ".gd-spot h2, .gd-spot-meta, .gd-spot-races li, .gd-focus-list li, .gd-feature h3, .gd-meta, .gd-entry-when",
  );
  for (const node of nodes) {
    const text = clip(node.textContent ?? "", 180);
    if (text && !bits.includes(text)) bits.push(text);
    if (bits.join(" | ").length >= 800) break;
  }
  return bits.join(" | ").slice(0, 800);
}

const STALLION_RESERVED = new Set([
  "quarter-horses",
  "thoroughbreds",
  "other",
  "needs-breed",
  "mating",
  "compare",
  "manage",
  "requests",
  "mares",
  "claims",
  "farms",
  "admin",
]);

function decodeId(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function queryValue(search: string, keys: string[]) {
  const query = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  for (const key of keys) {
    const value = query.get(key)?.trim();
    if (value) return value;
  }
  return "";
}

/** Horse or stallion id from the current URL, including common query keys. */
export function entityIdsFromLocation(pathname: string, search: string) {
  let horseId = queryValue(search, ["horseId", "horse"]);
  let stallionId = queryValue(search, ["stallionId"]);
  const horsePath =
    pathname.match(/^\/(?:h|horses|racing\/horses|community\/horses|inventory|workout-horses)\/([^/?#]+)/) ||
    pathname.match(/^\/account\/horses\/([^/?#]+)/) ||
    pathname.match(/^\/auction\/hips\/([^/?#]+)/) ||
    pathname.match(/^\/auction\/catalog\/(?!built(?:\/|$)|hip(?:\/|$))([^/?#]+)\//);
  if (!horseId && horsePath?.[1]) horseId = decodeId(horsePath[1]);

  const stallionManage = pathname.match(/^\/stallions\/manage\/([^/?#]+)/);
  const stallionPage = pathname.match(/^\/stallions\/([^/?#]+)/);
  if (!stallionId && stallionManage?.[1] && stallionManage[1] !== "new") stallionId = decodeId(stallionManage[1]);
  else if (!stallionId && stallionPage?.[1] && !STALLION_RESERVED.has(stallionPage[1])) stallionId = decodeId(stallionPage[1]);

  return {
    horseId: horseId.slice(0, 120),
    stallionId: stallionId.slice(0, 120),
    entityId: (horseId || stallionId).slice(0, 120),
    entityKind: horseId ? "horse" : stallionId ? "stallion" : "",
  };
}

export function pageHeadingFromDocument(root: ParentNode | null = typeof document === "undefined" ? null : document) {
  if (!root) return "";
  const h1 = root.querySelector("h1")?.textContent ?? "";
  if (h1.trim()) return clip(h1, 160);
  const heading = root.querySelector("main h2, [role='main'] h2, h2")?.textContent ?? "";
  return clip(heading, 160);
}

export function pageContextFromDocument(pathname: string, search: string) {
  const heading = pageHeadingFromDocument();
  const title = typeof document === "undefined" ? "" : document.title;
  const today = `${fmt(Date.now(), { weekday: "long", month: "short", day: "numeric", year: "numeric" })} ${zoneAbbr()}`;
  const entity = entityIdsFromLocation(pathname, search);
  return {
    pathname,
    search,
    heading,
    title: clip(title, 160),
    today,
    timeZone: APP_ZONE,
    visibleRaces: visibleRaceFacts(),
    horseId: entity.horseId,
    stallionId: entity.stallionId,
    entityId: entity.entityId,
    entityKind: entity.entityKind,
  };
}
