import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { auctionApi } from "../components/auction/api";
import type { AuctionSale, SaleHip } from "../components/auction/types";
import { aiApi } from "./api";
import BarnCopilot from "./BarnCopilot";
import { loadMatchMares } from "./loadMatchMares";
import type { MatchMare } from "./matchMares";
import MissingChips from "./MissingChips";
import RacePicker from "./RacePicker";
import { CreateDraftInvoice, HipScoutActions, InvoiceLines, RaceBriefDisclosure, RaceBriefView, StallionMatchCards } from "./ResultActions";
import { readStallionMatchSession, writeStallionMatchSession } from "./sessionMatch";
import { raceBriefingBody, raceContext, raceContextDate, raceContextParts, type RaceContext } from "./raceBrief";
import StayblzBriefLoader from "./StayblzBriefLoader";
import { formFav, type RaceDetail } from "../components/stayblz-data/formfavApi";
import { CODES, COUNTRIES, ZONES } from "../components/stayblz-data/formfavUi";
import {
  MISSING_WORKFLOW_COPY,
  TOOLS,
  UNCONFIGURED_COPY,
  cleanPrefill,
  briefingHasVisibleContent,
  isMissingRoute,
  isUnconfigured,
  paymentRequired,
  resultText,
  toolById,
  type AiResult,
  type AiUsage,
  type ToolId,
} from "./contract";

const FIELDS: Record<ToolId, { key: string; label: string; multiline?: boolean }[]> = {
  "barn-copilot": [{ key: "prompt", label: "Ask", multiline: true }],
  "sale-hip": [
    { key: "hip", label: "Hip" },
    { key: "horse", label: "Horse" },
    { key: "sire", label: "Sire" },
    { key: "dam", label: "Dam" },
    { key: "sale", label: "Sale" },
    { key: "consignor", label: "Consignor" },
    { key: "year", label: "Year" },
    { key: "sex", label: "Sex" },
  ],
  "stallion-match": [
    { key: "stallion", label: "Stallion" },
    { key: "mare", label: "Mare" },
    { key: "sire", label: "Sire" },
    { key: "damSire", label: "Broodmare sire" },
    { key: "breed", label: "Breed" },
  ],
  "race-briefing": [
    { key: "horse", label: "Horse" },
    { key: "race", label: "Race" },
    { key: "track", label: "Track" },
    { key: "date", label: "Date" },
  ],
  "note-to-invoice": [{ key: "note", label: "Note", multiline: true }],
  listing: [
    { key: "horse", label: "Horse" },
    { key: "sire", label: "Sire" },
    { key: "dam", label: "Dam" },
  ],
};

const briefPosts = new Map<string, Promise<AiResult | null>>();
const briefResults = new Map<string, AiResult>();

async function loadStoredRaceCard(context: RaceContext, signal: AbortSignal): Promise<RaceDetail | null> {
  const list = await formFav.meetings(
    {
      from: context.raceDate,
      to: context.raceDate,
      codes: CODES.map((item) => item.value),
      zones: ZONES.map((item) => item.value),
      countries: COUNTRIES.map((item) => item.value),
    },
    signal,
  );
  const meeting = (list?.meetings ?? []).find(
    (row) =>
      (row.track ?? "").toLowerCase() === context.trackName.toLowerCase() &&
      row.races.some((race) => race.number === context.raceNumber),
  );
  if (!meeting?.track || !meeting.raceCode || !meeting.timezone) return null;
  return formFav.race(
    {
      date: context.raceDate,
      track: meeting.slug || meeting.track,
      race: context.raceNumber,
      code: meeting.raceCode,
      country: meeting.country || "us",
      tz: meeting.timezone,
    },
    signal,
  );
}

export function prefetchRaceBriefing(prefill: Record<string, string>) {
  const context = raceContext(prefill);
  if (!context) return;
  const body = raceBriefingBody(context);
  const cacheKey = JSON.stringify(body);
  const factsKey = `facts:${cacheKey}`;
  if (briefResults.has(cacheKey) || briefPosts.has(factsKey)) return;
  const promise = aiApi.run("race-briefing", { ...body, factsOnly: true });
  briefPosts.set(factsKey, promise);
  void promise
    .catch(() => undefined)
    .finally(() => {
      if (briefPosts.get(factsKey) === promise) briefPosts.delete(factsKey);
    });
}

function factsOnlyBriefing(result: AiResult | null): boolean {
  return Boolean(result?.factsOnly || result?.briefing?.factsOnly);
}

function briefingHeading(title: string): string {
  return title.replace(/\s*[—–-]\s*stored-fact briefing\s*$/i, "").trim();
}

function headerBox(): DOMRect | null {
  return document.querySelector(".gx-header")?.getBoundingClientRect() ?? null;
}

function factsStayAboveTabbar() {
  const facts = [...document.querySelectorAll(".ai-result p, .ai-status")].find((node) => (node.textContent ?? "").includes("Showing stored race facts"));
  const tabbar = document.querySelector(".gx-tabbar");
  if (!facts || !tabbar) return true;
  const tabBox = tabbar.getBoundingClientRect();
  if (getComputedStyle(tabbar).display === "none" || tabBox.height < 2 || tabBox.top >= window.innerHeight) return true;
  return facts.getBoundingClientRect().bottom <= tabBox.top - 4;
}

function briefingCardClear() {
  const header = headerBox();
  const card = document.querySelector(".ai-brief-wait:not(.is-leaving)") ?? document.querySelector(".ai-result");
  if (!header || !card) return true;
  const box = card.getBoundingClientRect();
  return box.bottom > header.bottom + 24 && box.top >= header.bottom - 1;
}

function linePartlyHidden(box: DOMRect, header: DOMRect) {
  if (box.height < 2 || box.width < 2 || box.bottom <= 0 || box.top >= header.bottom - 1) return false;
  return !(box.top >= header.top - 0.5 && box.bottom <= header.bottom + 0.5);
}

function topClippedBriefingLine(): HTMLElement | null {
  const header = headerBox();
  if (!header) return null;
  let found: HTMLElement | null = null;
  let foundTop = Infinity;
  for (const node of document.querySelectorAll<HTMLElement>(".gx-pagebar a, .gx-pagebar button, .ai-page h1, .ai-page h2, .ai-page h3, .ai-page p, .ai-page button, .ai-page .ai-pill")) {
    if (node.closest(".ai-brief-wait, .ai-result")) continue;
    const box = node.getBoundingClientRect();
    if (!linePartlyHidden(box, header)) continue;
    if (box.top < foundTop) {
      found = node;
      foundTop = box.top;
    }
  }
  return found;
}

function clearBriefingClips() {
  for (let pass = 0; pass < 6; pass += 1) {
    const header = headerBox();
    const line = topClippedBriefingLine();
    if (!header || !line) return;
    const before = window.scrollY;
    window.scrollBy(0, line.getBoundingClientRect().top - header.bottom - 8);
    if (factsStayAboveTabbar() && briefingCardClear() && !linePartlyHidden(line.getBoundingClientRect(), headerBox() ?? header)) continue;
    window.scrollTo(0, before);
    window.scrollBy(0, line.getBoundingClientRect().bottom + 1);
    if (!factsStayAboveTabbar() || !briefingCardClear()) window.scrollTo(0, before);
    return;
  }
}

function settleBriefingScroll() {
  if (!headerBox() || !document.querySelector(".ai-page")) return;
  clearBriefingClips();
  clearBriefingClips();
  if (briefingRoomTop != null && !topClippedBriefingLine()) keepBriefingPlace(briefingRoomTop);
  else if (!topClippedBriefingLine()) briefingRoomTop = briefingAnchor()?.getBoundingClientRect().top ?? briefingRoomTop;
  hideHeaderGapPeek();
  revealBriefingBackButton();
}

function revealBriefingBackButton() {
  const header = headerBox();
  const back = document.querySelector<HTMLElement>(".gx-pagebar button");
  if (!header || !back) return;
  const box = back.getBoundingClientRect();
  if (box.height < 2 || box.top >= header.bottom - 1) return;
  const before = window.scrollY;
  window.scrollBy(0, box.top - header.bottom - 8);
  const heading = briefingAnchor()?.getBoundingClientRect();
  const nextHeader = headerBox();
  if (!nextHeader || (heading && heading.top < nextHeader.bottom - 1) || !factsStayAboveTabbar() || !briefingCardClear()) {
    window.scrollTo(0, before);
  }
}

function hideHeaderGapPeek() {
  const header = headerBox();
  if (!header || header.top < 2) return;
  const peek = [...document.querySelectorAll<HTMLElement>(".gx-pagebar a, .gx-pagebar button, .ai-page h1, .ai-page p, .ai-page button")].find((node) => {
    if (node.closest(".ai-brief-wait, .ai-result")) return false;
    const box = node.getBoundingClientRect();
    return box.height > 2 && box.bottom > 1 && box.top < header.top - 1 && box.bottom > header.top;
  });
  if (!peek) return;
  const before = window.scrollY;
  const box = peek.getBoundingClientRect();
  const hideBy = box.bottom + 1;
  const showBy = box.top - header.bottom - 8;
  window.scrollBy(0, Math.abs(showBy) < Math.abs(hideBy) ? showBy : hideBy);
  const title = document.querySelector(".ai-page h1")?.getBoundingClientRect();
  const nextHeader = headerBox();
  const heading = briefingAnchor()?.getBoundingClientRect();
  if (!nextHeader || (title && title.bottom > 1 && title.top < nextHeader.bottom - 1) || (heading && heading.top < nextHeader.bottom - 1) || !factsStayAboveTabbar() || !briefingCardClear()) {
    window.scrollTo(0, before);
    return;
  }
  briefingRoomTop = heading?.top ?? briefingRoomTop;
}

let briefingRoomTop: number | null = null;

function clearBriefingScrollReserve() {
  const page = document.querySelector<HTMLElement>(".ai-page");
  if (!page) return;
  const extra = Number.parseFloat(page.style.paddingTop) || 0;
  if (!extra) return;
  briefingRoomTop = null;
  page.style.paddingTop = "";
  window.scrollBy(0, -extra);
}

function scrollBriefingIntoView(node: HTMLElement) {
  const headerBottom = headerBox()?.bottom ?? 0;
  const top = node.getBoundingClientRect().top + window.scrollY - headerBottom - 12;
  window.scrollTo({ top: Math.max(0, top), behavior: "auto" });
  settleBriefingScroll();
}

function briefingAnchor(): HTMLElement | null {
  return document.querySelector<HTMLElement>(".ai-result h3") ?? document.querySelector<HTMLElement>(".ai-result");
}

function keepBriefingPlace(top: number) {
  const anchor = briefingAnchor();
  if (!anchor) return;
  const delta = anchor.getBoundingClientRect().top - top;
  if (Math.abs(delta) > 0.5) window.scrollBy(0, delta);
}

function holdBriefingPlace(top: number) {
  keepBriefingPlace(top);
  const anchor = briefingAnchor();
  const page = document.querySelector<HTMLElement>(".ai-page");
  if (!anchor || !page) return;
  const short = top - anchor.getBoundingClientRect().top;
  if (short <= 0.5) return;
  const current = Number.parseFloat(page.style.paddingTop) || 0;
  page.style.paddingTop = `${current + short}px`;
}

function clearBriefingTabbar() {
  const tabbar = document.querySelector(".gx-tabbar");
  if (!tabbar || getComputedStyle(tabbar).display === "none") return;
  const tabTop = tabbar.getBoundingClientRect().top;
  if (tabTop >= window.innerHeight) return;
  const header = headerBox();
  const title = document.querySelector(".ai-page h1");
  if (header && title && title.getBoundingClientRect().top < header.bottom + 4) {
    window.scrollBy(0, title.getBoundingClientRect().top - header.bottom - 8);
  }
  const lines = () => [...document.querySelectorAll<HTMLElement>(".ai-result h3, .ai-brief-card, .ai-brief-order li, .ai-brief p, .ai-brief .ai-micro, .ai-brief-disclosure")];
  const covered = () => lines().find((node) => {
    const box = node.getBoundingClientRect();
    const bar = tabbar.getBoundingClientRect();
    return box.height > 2 && box.top < bar.top - 2 && box.bottom > bar.top + 2;
  });
  for (let pass = 0; pass < 6; pass += 1) {
    const hit = covered();
    if (!hit) return;
    const before = window.scrollY;
    const bar = tabbar.getBoundingClientRect();
    window.scrollBy(0, hit.getBoundingClientRect().bottom - bar.top + 8);
    const nextHeader = headerBox();
    const nextTitle = title?.getBoundingClientRect();
    if (nextHeader && nextTitle && nextTitle.top < nextHeader.bottom) {
      window.scrollTo(0, before);
      const barTop = tabbar.getBoundingClientRect().top;
      const hitTop = hit.getBoundingClientRect().top;
      if (hitTop < barTop) window.scrollBy(0, hitTop - barTop);
      if (covered()) window.scrollTo(0, before);
      return;
    }
  }
}

function clearBriefingHold() {
  const page = document.querySelector<HTMLElement>(".ai-page");
  if (page) page.style.paddingTop = "";
}

function BriefingWait({ card, compact = false, leaving = false }: { card: RaceDetail | null; compact?: boolean; leaving?: boolean }) {
  const waitRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = waitRef.current;
    if (!node || leaving) return;
    scrollBriefingIntoView(node);
    const frame = window.requestAnimationFrame(() => settleBriefingScroll());
    const timer = window.setTimeout(() => settleBriefingScroll(), 360);
    const onResize = () => settleBriefingScroll();
    window.addEventListener("resize", onResize);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, [compact, leaving]);
  return (
    <>
      <StayblzBriefLoader waitRef={waitRef} compact={compact} leaving={leaving} />
      {card?.form ? <StoredRaceCard detail={card} /> : null}
    </>
  );
}

function StoredRaceCard({ detail }: { detail: RaceDetail }) {
  const form = detail.form;
  const facts = [form.raceName, form.distance, form.raceClass, form.condition].filter(Boolean).join(" · ");
  const runners = form.runners.filter((runner) => runner.name).slice(0, 8);
  return (
    <section className="ai-brief-card-wait gx-glass" aria-label="Race card">
      <p className="ai-micro">Race card</p>
      {facts ? <p className="ai-copy">{facts}</p> : null}
      {runners.length ? (
        <ul>
          {runners.map((runner) => (
            <li key={`${runner.number}-${runner.name}`} className="ai-copy">
              {[runner.number != null ? String(runner.number) : "", runner.name, runner.scratched ? "Scratched" : ""].filter(Boolean).join(" · ")}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="ai-status">These are the stored race facts. The briefing is still being prepared.</p>
    </section>
  );
}

function canRun(tool: ToolId, values: Record<string, string>): boolean {
  const has = (key: string) => Boolean(values[key]?.trim());
  if (tool === "barn-copilot") return has("prompt");
  if (tool === "sale-hip") return has("hip") || has("horse");
  if (tool === "stallion-match") return has("stallion") || has("mare");
  if (tool === "race-briefing") return has("horse") || has("race") || has("track");
  if (tool === "note-to-invoice") return has("note");
  return has("horse");
}

function ResultView({
  tool,
  result,
  onApply,
  hip,
  saleId,
  note,
}: {
  tool: ToolId;
  result: AiResult;
  onApply?: (result: AiResult) => void;
  hip?: SaleHip | null;
  saleId?: string;
  note?: string;
}) {
  const [applied, setApplied] = useState("");
  const [copied, setCopied] = useState("");
  const draft = tool === "note-to-invoice" || tool === "listing";
  const structuredBrief = tool === "race-briefing" && Boolean(result.briefing?.structured);
  const loadingFacts = tool === "race-briefing" && Boolean(result.factsOnly || result.briefing?.factsOnly);
  const title = result.title ? briefingHeading(result.title) : "";
  const highlights = result.highlights ?? [];
  const facts = result.facts ?? [];
  const sources = result.sources ?? [];

  async function copyDraft() {
    const text = resultText(result);
    try {
      await navigator.clipboard.writeText(text);
      setCopied("Draft copied.");
    } catch {
      setCopied("The draft could not be copied.");
    }
  }

  return (
    <section className="ai-result gx-glass" aria-live="polite">
      <div className="ai-result-top">
        <p className="ai-micro">{toolById(tool)?.label}</p>
        {tool === "race-briefing" || loadingFacts ? null : <span className="ai-pill">Not checked</span>}
        {draft ? <span className="ai-pill">Draft</span> : null}
      </div>
      {title ? <h3>{title}</h3> : null}
      {tool === "stallion-match" ? <StallionMatchCards matches={result.matches} summary={result.summary} /> : !structuredBrief && result.summary && !result.factsOnly ? <p className="ai-copy ai-keep-lines">{result.summary}</p> : null}
      {tool === "race-briefing" ? <RaceBriefView result={result} /> : null}
      {tool === "listing" && highlights.length ? (
        <div className="ai-highlights">
          <p className="ai-micro">Highlights</p>
          <ul className="ai-points">
            {highlights.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {tool === "listing" && (facts.length || sources.length) ? (
        <div className="ai-facts" aria-label="Public facts found">
          <p className="ai-micro">Public facts found</p>
          {facts.length ? (
            <ul className="ai-fact-list">
              {facts.map((fact) => (
                <li key={`${fact.label}-${fact.value}-${fact.source}`}>
                  <span className="ai-micro">{fact.label}</span>
                  <strong>{fact.value}</strong>
                  {fact.source ? <span className="ai-pill ai-source">{fact.source}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
          {sources.length ? (
            <div className="ai-source-row">
              {sources.map((source) => (
                <span key={source} className="ai-pill ai-source">{source}</span>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      {structuredBrief
        ? null
        : result.sections.map((section) => (
            <div key={`${section.label}-${section.body.slice(0, 24)}`}>
              {section.label ? <p className="ai-micro">{section.label}</p> : null}
              {section.body ? <p className="ai-copy">{section.body}</p> : null}
            </div>
          ))}
      {!structuredBrief && result.bullets.length ? (
        <ul className="ai-points">
          {result.bullets.map((bullet) => (
            <li key={bullet}>{bullet}</li>
          ))}
        </ul>
      ) : null}
      {result.lines.length ? <InvoiceLines lines={result.lines} /> : null}
      {tool === "note-to-invoice" && result.lines.length ? <CreateDraftInvoice lines={result.lines} note={note ?? ""} /> : null}
      {tool === "sale-hip" ? <HipScoutActions hip={hip ?? null} saleId={saleId ?? ""} note={[result.summary, ...result.bullets].filter(Boolean).join("\n")} /> : null}
      {result.actions.length ? (
        <div className="ai-result-actions">
          {result.actions.map((action) =>
            action.href ? (
              <Link key={action.label} className="ai-quiet" to={action.href}>{action.label}</Link>
            ) : (
              <span key={action.label} className="ai-status">{action.label}</span>
            ),
          )}
        </div>
      ) : null}
      {tool === "listing" ? (
        <div className="ai-result-actions">
          <button type="button" className="ai-quiet" onClick={() => void copyDraft()}>Copy</button>
        </div>
      ) : null}
      {copied ? <p className="ai-status" role="status">{copied}</p> : null}
      {draft ? <p className="ai-status">Draft only. Review it before you save, send, or publish.</p> : null}
      {result.warnings.length ? <p className="ai-micro">Not checked</p> : null}
      <MissingChips items={result.warnings} />
      {onApply && tool === "note-to-invoice" && result.lines.length ? (
        <button
          type="button"
          className="ai-quiet"
          onClick={() => {
            onApply(result);
            setApplied("Draft lines were added. Review them before you save or send.");
          }}
        >
          Add draft lines
        </button>
      ) : null}
      {applied ? <p className="ai-status" role="status">{applied}</p> : null}
      {tool === "race-briefing" ? <RaceBriefDisclosure result={result} /> : null}
    </section>
  );
}

function SaleHipPicker({ onPick }: { onPick: (sale: AuctionSale, hip: SaleHip) => void }) {
  const [sales, setSales] = useState<AuctionSale[] | null>(null);
  const [sale, setSale] = useState<AuctionSale | null>(null);
  const [hips, setHips] = useState<SaleHip[] | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    auctionApi.sales(controller.signal).then((body) => {
      if (!controller.signal.aborted) setSales(body.sales);
    }).catch(() => {
      if (!controller.signal.aborted) {
        setSales([]);
        setError("Sale catalogs couldn't be loaded.");
      }
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!sale) return;
    const controller = new AbortController();
    setHips(null);
    auctionApi.saleHips(sale.id, query, 0, controller.signal).then((body) => {
      if (!controller.signal.aborted) setHips(body.hips);
    }).catch(() => {
      if (!controller.signal.aborted) setHips([]);
    });
    return () => controller.abort();
  }, [sale, query]);

  if (sales === null) return <p className="ai-status" role="status">Loading sale catalogs…</p>;
  if (!sales.length) return <p className="ai-status">{error || "No sale catalogs are on file yet."}</p>;
  if (!sale) {
    return (
      <div className="ai-guide" role="list" aria-label="Sale catalogs">
        {sales.slice(0, 12).map((row) => (
          <button key={row.id} type="button" className="ai-guide-card" onClick={() => setSale(row)}>
            <strong>{row.name || "Sale"}</strong>
            <span>{[row.house, row.breed].filter(Boolean).join(" · ")}</span>
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className="ai-guide">
      <button type="button" className="ai-quiet" onClick={() => { setSale(null); setHips(null); setQuery(""); }}>Choose another sale</button>
      <label className="ai-field">
        <span className="ai-micro">Find a hip</span>
        <input value={query} maxLength={80} onChange={(event) => setQuery(event.target.value)} />
      </label>
      {hips === null ? <p className="ai-status" role="status">Loading hips…</p> : null}
      {hips && !hips.length ? <p className="ai-status">No cataloged hips match that search.</p> : null}
      {(hips ?? []).slice(0, 20).map((hip) => (
        <button key={hip.id} type="button" className="ai-race" onClick={() => onPick(sale, hip)}>
          <span>{hip.horse_name || `Hip ${hip.hip ?? ""}`}</span>
          <span className="ai-micro">{[hip.hip != null ? `Hip ${hip.hip}` : "", hip.sire, hip.dam].filter(Boolean).join(" · ")}</span>
        </button>
      ))}
    </div>
  );
}

function MarePicker({ onPick }: { onPick: (mare: MatchMare) => void }) {
  const [mares, setMares] = useState<MatchMare[] | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    loadMatchMares(controller.signal).then((rows) => {
      if (!controller.signal.aborted) setMares(rows);
    }).catch(() => {
      if (!controller.signal.aborted) setMares([]);
    });
    return () => controller.abort();
  }, []);
  if (mares === null) return <p className="ai-status" role="status">Loading mares in your barn…</p>;
  if (!mares.length) return <p className="ai-status">No mares are in your barn list yet. Add a mare in My horses, then come back.</p>;
  return (
    <div className="ai-horse-pick" role="list" aria-label="Mares in your barn">
      {mares.map((mare) => (
        <button key={`${mare.id}-${mare.name}`} type="button" className="ai-race" onClick={() => onPick(mare)}>
          <span>{mare.name}</span>
          {mare.sire || mare.damSire ? <span className="ai-micro">{[mare.sire, mare.damSire ? `by ${mare.damSire}` : ""].filter(Boolean).join(" · ")}</span> : null}
        </button>
      ))}
    </div>
  );
}

export default function ToolPanel({
  tool,
  prefill,
  configured,
  showTabs = false,
  onTool,
  onApply,
  onPayment,
  onUsage,
  inDrawer = false,
}: {
  tool: ToolId;
  prefill: Record<string, string>;
  configured: boolean | null;
  showTabs?: boolean;
  inDrawer?: boolean;
  onTool?: (tool: ToolId) => void;
  onApply?: (result: AiResult) => void;
  onPayment: () => void;
  onUsage: (usage: AiUsage | null) => void;
}) {
  const storedMatch = tool === "stallion-match" && !prefill.mare ? readStallionMatchSession() : null;
  const [values, setValues] = useState<Record<string, string>>(() => {
    const next: Record<string, string> = {};
    for (const field of FIELDS[tool]) next[field.key] = prefill[field.key] ?? storedMatch?.values[field.key] ?? "";
    return next;
  });
  const [mareId, setMareId] = useState(prefill.horseId ?? prefill.mareId ?? storedMatch?.mareId ?? "");
  const [kind, setKind] = useState(prefill.kind === "syndicate" ? "syndicate" : "listing");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const [result, setResult] = useState<AiResult | null>(storedMatch?.result ?? null);
  const [picked, setPicked] = useState<Record<string, string> | null>(null);
  const [scoutSale, setScoutSale] = useState(prefill.saleId ?? "");
  const [scoutHip, setScoutHip] = useState<SaleHip | null>(() =>
    prefill.hipId
      ? {
          id: prefill.hipId,
          hip: prefill.hip,
          horse_name: prefill.horse,
          sire: prefill.sire,
          dam: prefill.dam,
          consignor: prefill.consignor,
          sex: prefill.sex,
          foaling_year: prefill.year ? Number(prefill.year) : null,
        }
      : null,
  );
  const [attempt, setAttempt] = useState(0);
  const [storedCard, setStoredCard] = useState<RaceDetail | null>(null);
  const [writing, setWriting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const placeTop = useRef<number | null>(null);
  const seededFields = FIELDS[tool].some((field) => Boolean(prefill[field.key]?.trim()));
  const [editing, setEditing] = useState(tool === "sale-hip" || tool === "stallion-match" ? false : !seededFields || tool === "note-to-invoice" || tool === "barn-copilot");
  const autoSale = tool === "sale-hip" && Boolean(prefill.source) && Boolean(prefill.hip?.trim() || prefill.horse?.trim());
  const autoStarted = useRef(false);
  const seeded = tool === "race-briefing" ? raceContext(prefill) : null;
  const context = seeded ?? (picked ? raceContext(picked) : null);
  const briefBody = context && configured !== false ? raceBriefingBody(context) : null;
  const briefKey = briefBody ? `${attempt}:${JSON.stringify(briefBody)}` : "";
  const ready = tool === "race-briefing" ? false : canRun(tool, values);
  const payRef = useRef(onPayment);
  const usageRef = useRef(onUsage);
  payRef.current = onPayment;
  usageRef.current = onUsage;

  useEffect(() => {
    if (tool !== "stallion-match" || !result) return;
    writeStallionMatchSession({ values, mareId, result });
  }, [mareId, result, tool, values]);

  useEffect(() => {
    if (!briefKey) return;
    const body = JSON.parse(briefKey.slice(briefKey.indexOf(":") + 1)) as Record<string, unknown>;
    let gone = false;
    const cacheKey = JSON.stringify(body);
    const cached = attempt === 0 ? briefResults.get(cacheKey) : undefined;
    if (cached) {
      setBusy(false);
      setError("");
      setPending("");
      setResult(cached);
      setStoredCard(null);
      return;
    }
    setBusy(true);
    setWriting(true);
    setLeaving(false);
    clearBriefingHold();
    clearBriefingScrollReserve();
    setError("");
    setPending("");
    setResult(null);
    const factsKey = `facts:${cacheKey}`;
    const factsPromise = briefPosts.get(factsKey) ?? aiApi.run("race-briefing", { ...body, factsOnly: true });
    if (!briefPosts.get(factsKey)) {
      briefPosts.set(factsKey, factsPromise);
      void factsPromise.finally(() => {
        if (briefPosts.get(factsKey) === factsPromise) briefPosts.delete(factsKey);
      });
    }
    void factsPromise
      .then((facts) => {
        if (gone || !facts || !briefingHasVisibleContent(facts)) return;
        if (factsOnlyBriefing(facts)) {
          setResult(facts);
          return;
        }
        briefResults.set(cacheKey, facts);
        setResult(facts);
        usageRef.current(facts.usage);
        setBusy(false);
        setWriting(false);
      })
      .catch(() => undefined);
    const startFull = () => {
      if (gone) return;
      const existing = briefPosts.get(briefKey);
      const promise = existing ?? aiApi.run("race-briefing", body);
      if (!existing) {
        briefPosts.set(briefKey, promise);
        void promise.finally(() => {
          if (briefPosts.get(briefKey) === promise) briefPosts.delete(briefKey);
        });
      }
      promise
        .then((next) => {
          if (gone) return;
          if (!next || !briefingHasVisibleContent(next)) {
            setResult((current) => {
              if (!current) setPending("Stayblz AI returned no briefing. Nothing was added.");
              return current;
            });
          } else {
            briefResults.set(cacheKey, next);
            const anchor = briefingAnchor();
            placeTop.current = anchor ? anchor.getBoundingClientRect().top : null;
            setLeaving(true);
            setResult(next);
            usageRef.current(next.usage);
          }
        })
        .catch((reason: unknown) => {
          if (gone) return;
          if (paymentRequired(reason)) payRef.current();
          else if (isUnconfigured(reason)) setPending(UNCONFIGURED_COPY);
          else if (isMissingRoute(reason)) setPending(MISSING_WORKFLOW_COPY);
          else setError(reason instanceof Error ? reason.message : "Stayblz AI could not run.");
        })
        .finally(() => {
          if (!gone) {
            setBusy(false);
            setWriting(false);
          }
        });
    };
    void factsPromise.finally(() => {
      if (gone) return;
      if (briefResults.has(cacheKey)) return;
      startFull();
    });
    return () => {
      gone = true;
      clearBriefingHold();
      clearBriefingScrollReserve();
    };
  }, [attempt, briefKey]);

  useEffect(() => {
    if (result && !factsOnlyBriefing(result)) return;
    document.querySelector(".ai-page")?.classList.remove("is-brief-ready");
  }, [result]);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => setLeaving(false), 280);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  useLayoutEffect(() => {
    if (placeTop.current == null || factsOnlyBriefing(result)) return;
    document.querySelector(".ai-page")?.classList.add("is-brief-ready");
    holdBriefingPlace(placeTop.current);
    if (leaving) return;
    const clipped = topClippedBriefingLine();
    if (clipped) {
      const header = headerBox();
      if (header) window.scrollBy(0, clipped.getBoundingClientRect().top - header.bottom - 8);
    } else if (placeTop.current != null) {
      holdBriefingPlace(placeTop.current);
    }
    clearBriefingTabbar();
    clearBriefingHold();
    clearBriefingTabbar();
    placeTop.current = null;
  }, [result, leaving]);

  useLayoutEffect(() => {
    if (!leaving || placeTop.current == null) return;
    let frame = 0;
    const tick = () => {
      if (placeTop.current != null) holdBriefingPlace(placeTop.current);
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [leaving]);

  useEffect(() => {
    if (!context || result) {
      if (result) setStoredCard(null);
      return;
    }
    const controller = new AbortController();
    loadStoredRaceCard(context, controller.signal)
      .then((detail) => {
        if (!controller.signal.aborted) setStoredCard(detail);
      })
      .catch(() => {
        if (!controller.signal.aborted) setStoredCard(null);
      });
    return () => controller.abort();
  }, [result, context?.raceDate, context?.raceNumber, context?.trackName]);

  useEffect(() => {
    if (!autoSale || autoStarted.current || configured === false) return;
    autoStarted.current = true;
    void run();
    // The hip context is already on the request. One run is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSale, configured]);

  async function run() {
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    setPending("");
    setResult(null);
    const body: Record<string, unknown> = {};
    for (const field of FIELDS[tool]) {
      const value = values[field.key]?.trim();
      if (value) body[field.key] = value;
    }
    if (prefill.stallionId) body.stallionId = prefill.stallionId;
    if (prefill.horseId) body.horseId = prefill.horseId;
    if (prefill.raceId) body.raceId = prefill.raceId;
    if (prefill.source) body.source = prefill.source;
    if (tool === "listing") body.kind = kind;
    if (tool === "stallion-match") {
      if (values.mare?.trim()) {
        body.mare = values.mare.trim();
        body.mareName = values.mare.trim();
      }
      if (mareId) {
        body.mareId = mareId;
        body.horseId = mareId;
      }
      if (values.sire?.trim()) {
        body.sire = values.sire.trim();
        body.mareSire = values.sire.trim();
      }
      if (values.damSire?.trim()) {
        body.damSire = values.damSire.trim();
        body.mareDamSire = values.damSire.trim();
        body.broodmareSire = values.damSire.trim();
      }
    }
    try {
      const next = await aiApi.run(tool, body);
      if (!next) setPending("Stayblz AI returned no draft.");
      else {
        setResult(next);
        if (tool === "stallion-match") writeStallionMatchSession({ values, mareId, result: next });
        onUsage(next.usage);
      }
    } catch (reason) {
      if (paymentRequired(reason)) onPayment();
      else if (isUnconfigured(reason)) setPending(UNCONFIGURED_COPY);
      else if (isMissingRoute(reason)) setPending(MISSING_WORKFLOW_COPY);
      else setError(reason instanceof Error ? reason.message : "Stayblz AI could not run.");
    } finally {
      setBusy(false);
    }
  }

  if (tool === "barn-copilot") {
    return (
      <>
        {showTabs ? (
          <div className="ai-tabs" role="tablist" aria-label="Stayblz AI tools">
            {TOOLS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={item.id === tool}
                className={item.id === tool ? "is-on" : undefined}
                onClick={() => onTool?.(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}
        <BarnCopilot configured={configured} inDrawer={inDrawer} onPayment={onPayment} onUsage={onUsage} />
      </>
    );
  }

  return (
    <div className="ai-work">
      {showTabs ? (
        <div className="ai-tabs" role="tablist" aria-label="Stayblz AI tools">
          {TOOLS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={item.id === tool}
              className={item.id === tool ? "is-on" : undefined}
              onClick={() => onTool?.(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
      <section className="ai-card gx-glass" aria-labelledby={inDrawer ? undefined : `ai-tool-${tool}`} aria-label={inDrawer ? toolById(tool)?.label : undefined}>
        {inDrawer ? null : <p className="ai-micro">Workflow</p>}
        {inDrawer ? null : <h2 id={`ai-tool-${tool}`}>{toolById(tool)?.label}</h2>}
        {tool === "race-briefing" && (busy || writing || leaving || result) ? null : <p className="ai-copy">{toolById(tool)?.summary}</p>}
        {configured === false ? <p className="ai-status">{UNCONFIGURED_COPY}</p> : null}
        {tool === "listing" ? (
          <div className="ai-kind" role="group" aria-label="Draft kind">
            <button type="button" aria-pressed={kind === "listing"} onClick={() => setKind("listing")}>Sale listing</button>
            <button type="button" aria-pressed={kind === "syndicate"} onClick={() => setKind("syndicate")}>Syndicate update</button>
          </div>
        ) : null}
        {tool === "race-briefing" && context ? (
          <p className="ai-copy ai-brief-context">
            {raceContextParts(context).map((part, index) => (
              <span key={`${part}-${index}`}>
                {index ? " · " : ""}
                <span className={part === raceContextDate(context) ? "ai-brief-date" : undefined}>{part}</span>
              </span>
            ))}
          </p>
        ) : null}
        {tool === "race-briefing" && !context ? <RacePicker onPick={setPicked} /> : null}
        {scoutHip ? (
          <p className="ai-copy">{[scoutHip.horse_name || `Hip ${scoutHip.hip ?? ""}`, scoutHip.sire, scoutHip.dam].filter(Boolean).join(" · ")}</p>
        ) : null}
        {tool === "stallion-match" && values.mare?.trim() ? <p className="ai-copy">Mare · {values.mare}</p> : null}
        {tool === "stallion-match" && values.mare?.trim() && !editing ? (
          <>
            <label className="ai-field">
              <span className="ai-micro">Sire</span>
              <input value={values.sire ?? ""} maxLength={80} onChange={(event) => setValues((current) => ({ ...current, sire: event.target.value }))} />
            </label>
            <label className="ai-field">
              <span className="ai-micro">Broodmare sire</span>
              <input value={values.damSire ?? ""} maxLength={80} onChange={(event) => setValues((current) => ({ ...current, damSire: event.target.value }))} />
            </label>
          </>
        ) : null}
        {tool === "sale-hip" && !seededFields && !scoutHip ? (
          <SaleHipPicker
            onPick={(sale, hip) => {
              setScoutSale(sale.id);
              setScoutHip(hip);
              setValues({
                hip: hip.hip == null ? "" : String(hip.hip),
                horse: hip.horse_name || "",
                sire: hip.sire || "",
                dam: hip.dam || "",
                sale: sale.name || "",
                consignor: hip.consignor || "",
                year: hip.foaling_year == null ? "" : String(hip.foaling_year),
                sex: hip.sex || "",
              });
              setEditing(false);
            }}
          />
        ) : null}
        {tool === "stallion-match" && !values.mare?.trim() && !prefill.mare ? (
          <MarePicker
            onPick={(mare) => {
              setMareId(mare.id);
              setValues((current) => ({
                ...current,
                mare: mare.name,
                sire: current.sire || mare.sire,
                damSire: current.damSire || mare.damSire,
                breed: current.breed || mare.breed,
              }));
              setEditing(false);
            }}
          />
        ) : null}
        {tool !== "race-briefing" && seededFields && !editing ? (
          <div className="ai-context">
            {FIELDS[tool].filter((field) => values[field.key]?.trim()).map((field) => (
              <p key={field.key} className="ai-copy"><span className="ai-micro">{field.label}</span> {values[field.key]}</p>
            ))}
          </div>
        ) : null}
        {tool !== "race-briefing" && (seededFields || tool === "sale-hip" || tool === "stallion-match") ? (
          <button type="button" className="ai-edit" onClick={() => setEditing((value) => !value)}>
            {editing ? "Hide details" : "Edit details"}
          </button>
        ) : null}
        {tool === "race-briefing" || (seededFields && !editing) || ((tool === "sale-hip" || tool === "stallion-match") && !editing) ? null : FIELDS[tool].map((field) => (
          <label key={field.key} className="ai-field">
            <span className="ai-micro">{field.label}</span>
            {field.multiline ? (
              <textarea value={values[field.key] ?? ""} maxLength={4000} onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))} />
            ) : (
              <input value={values[field.key] ?? ""} maxLength={200} onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))} />
            )}
          </label>
        ))}
        {tool === "race-briefing" && !seeded && picked ? (
          <button type="button" className="ai-quiet" onClick={() => { setPicked(null); setResult(null); setError(""); setPending(""); }}>
            Choose another race
          </button>
        ) : null}
        {tool === "race-briefing" ? (
          <>
          {(writing && factsOnlyBriefing(result)) || leaving ? (
            <BriefingWait card={null} compact leaving={leaving} />
          ) : busy ? (
            <BriefingWait card={storedCard} />
          ) : context && configured !== false && (error || pending) ? (
            <button
              type="button"
              className="ai-quiet"
              disabled={busy}
              onClick={() => {
                if (busy) return;
                setAttempt((value) => value + 1);
              }}
            >
              Try again
            </button>
          ) : null}
          </>
        ) : (
          <button type="button" className="ai-go" disabled={!ready || busy} onClick={() => void run()}>
            {busy ? "Running…" : result ? "Run Stayblz AI again" : "Run Stayblz AI"}
          </button>
        )}
        {error ? <p className="ai-alert" role="alert">{error}</p> : null}
        {pending ? <p className="ai-status" role="status">{pending}</p> : null}
      </section>
      {result?.factsOnly && !result.briefing ? <p className="ai-status" role="status">Showing stored race facts while Stayblz AI writes the full briefing</p> : null}
      {result ? <ResultView tool={tool} result={result} onApply={onApply} hip={scoutHip} saleId={scoutSale || prefill.saleId || ""} note={values.note ?? ""} /> : null}
    </div>
  );
}

export function prefillFor(tool: ToolId, params: URLSearchParams): Record<string, string> {
  if (params.get("tool") !== tool) return {};
  const bag: Record<string, string> = {};
  for (const field of FIELDS[tool]) {
    const value = params.get(field.key) ?? "";
    if (value) bag[field.key] = value;
  }
  const kind = params.get("kind");
  if (kind === "listing" || kind === "syndicate") bag.kind = kind;
  for (const key of ["stallionId", "horseId", "mareId", "raceId", "source", "raceNumber", "mode", "distance", "raceClass", "surface", "runners", "hipId", "saleId"]) {
    const value = params.get(key);
    if (value) bag[key] = value;
  }
  return cleanPrefill(bag);
}
