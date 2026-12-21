import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ApiError } from "../../api";
import { catalogScreensOn, useFeatureGate } from "../../features/flags";
import Brand from "../Brand";
import CatalogLanding from "./CatalogLanding";
import HorseChooser from "./HorseChooser";
import { CatalogPdfFullscreen, CatalogPdfReader } from "./CatalogPdfViewer";
import { CatalogGiveUp, CatalogLegend, CatalogWait, ProvenanceLine } from "./CatalogStatus";
import {
  catalogSaleChoices,
  catalogSaleLabel,
  loadBuiltCatalog,
  loadBuiltCatalogPdf,
  officialCatalogLinks,
  officialLinkLabel,
  readProvenance,
  THOROUGHBRED_HOUSES,
  type CatalogChoice,
  type StayblzBuiltPage,
  type StayblzSource,
} from "./saleCatalog";
import "./saleCatalog.css";

function when(iso: string): string {
  const date = new Date(iso);
  if (!iso || Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** A sale date stored as 2020-10-26 is shown as Oct 26, 2020. Prose dates stay as written. */
function shownDate(value: string): string {
  const text = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(text)) return text;
  return when(text) || text;
}

function horse(built: StayblzBuiltPage, role: string): string {
  return built.bracket.find((row) => row.role === role)?.name ?? "";
}

function horseYear(built: StayblzBuiltPage, role: string): string {
  return built.bracket.find((row) => row.role === role)?.year ?? "";
}

function Cell({ name, year, row, col, href }: { name: string; year?: string; row: string; col: number; href?: string }) {
  const body = name ? (
    <>
      <span>{name}</span>
      {year ? <span className="sc-cell-year">({year})</span> : null}
    </>
  ) : null;
  return (
    <div className="sc-cell" data-empty={name ? "false" : "true"} style={{ gridRow: row, gridColumn: col }}>
      {href ? <Link to={href}>{body}</Link> : body}
    </div>
  );
}

function paint(value: string): string {
  const lead = /^\s/.test(value) ? " " : "";
  const tail = /\s$/.test(value) ? " " : "";
  const decoded = value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `${lead}${decoded}${tail}`.replace(/--/g, "\u2011\u2011").replace(/([A-Za-z])\(/g, "$1 (");
}

type CatalogSpan = { text: string; bold?: boolean; italic?: boolean };

/** A bold flag is only the boolean the catalog sent. A missing flag stays roman. */
function markSpans(parts: CatalogSpan[] | undefined): CatalogSpan[] | null {
  const spans = (parts ?? []).filter((part) => part.text);
  if (!spans.length) return null;
  return spans.map((part) => ({ text: part.text, bold: part.bold === true, italic: part.italic === true }));
}

function LineBody({ line, plain = false }: { line: { text: string; spans?: CatalogSpan[]; runs?: CatalogSpan[] }; plain?: boolean }) {
  const spans = markSpans(line.spans) ?? markSpans(line.runs);
  if (!spans) return <>{paint(line.text)}</>;
  let previous = "";
  return spans.map((span, index) => {
    const joined = previous && /[A-Za-z]$/.test(previous) && /^\(/.test(span.text) ? ` ${span.text}` : span.text;
    previous = span.text;
    const text = paint(joined);
    const body = span.italic ? <em>{text}</em> : text;
    if (span.bold && !plain) return <strong key={index} className="sc-black" data-bold="true">{body}</strong>;
    return <span key={index} className="sc-roman" data-bold="false">{body}</span>;
  });
}

type MarkedLine = { text: string; caps: boolean; kind?: "lead" | "entry" | "footer"; spans?: CatalogSpan[]; runs?: CatalogSpan[] };

function paragraphLines(paragraphs: { indentLevel?: number; runs?: CatalogSpan[] }[] | undefined): MarkedLine[] {
  return (paragraphs ?? []).flatMap((block) => {
    const spans = markSpans(block.runs);
    if (!spans) return [];
    return [{
      text: spans.map((span) => span.text).join(""),
      caps: false,
      kind: (block.indentLevel ?? 0) > 0 ? "entry" as const : "lead" as const,
      spans,
    }];
  });
}

/** Spans and dam runs keep their bold. Plain text is only the fallback when neither was sent. */
function sectionLines(section: StayblzBuiltPage["sections"][number], built: StayblzBuiltPage): MarkedLine[] {
  const lines = section.lines ?? [];
  const marked = lines.map((line) => {
    const spans = markSpans(line.spans) ?? markSpans(line.runs);
    return spans ? { ...line, spans } : line;
  });
  if (marked.some((line) => line.spans?.length)) return marked;
  const label = section.label.trim().toLowerCase();
  const dam = built.dams?.find((row) => row.label.trim().toLowerCase() === label);
  const sire = section.id === "sire" || label === "sire" ? built.sireParagraph : undefined;
  const fromBook = paragraphLines(section.paragraphs?.length ? section.paragraphs : dam?.paragraphs ?? (sire?.runs ? [sire] : undefined));
  if (fromBook.length) return fromBook;
  if (lines.length) return lines;
  return [{ text: section.text, caps: false, kind: "lead" }];
}

function Brace({ row, col }: { row: string; col: number }) {
  return (
    <div className="sc-brace" style={{ gridRow: row, gridColumn: col }} aria-hidden="true">
      <svg viewBox="0 0 20 100" preserveAspectRatio="none">
        <path d="M0 50 H10 M10 25 V75 M10 25 H20 M10 75 H20" fill="none" stroke="currentColor" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

function sourceKey(source: StayblzSource): string {
  return source.citation || source.sourceUrl || source.from;
}

/** Book order: sire, then 1st–4th dam, then produce and race, then the footer. */
function sectionRank(section: { id: string; label: string }): number {
  const id = section.id.trim().toLowerCase();
  const label = section.label.trim().toLowerCase();
  if (id === "sire" || label === "sire") return 0;
  const dam = /^(?:dam-)?(\d+)$/.exec(id) || /^(\d+)(?:st|nd|rd|th)\s+dam\b/.exec(label);
  if (dam) return Number(dam[1]);
  if (id === "produce" || label.startsWith("produce")) return 60;
  if (id === "race" || label.startsWith("race")) return 70;
  if (id === "footer" || label === "eligibility") return 90;
  return 50;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The book already prints the section label above the paragraph. Don't print it again. */
function withoutLabel(value: string, label: string): string {
  const lab = label.trim();
  if (!lab) return value;
  return value.replace(new RegExp(`^\\s*${escapeRegExp(lab)}\\s*[:.]?\\s*`, "i"), "");
}

/** Drop a trailing catalog date so the list can print that date once. */
function peelSourceDate(label: string): { text: string; iso: string } {
  const match = /\s*·\s*(\d{4}-\d{2}-\d{2})\s*$/.exec(label.trim());
  if (!match) return { text: label.trim(), iso: "" };
  return { text: label.trim().slice(0, match.index).trim(), iso: match[1] };
}

function sourceWords(value: string): string {
  return peelSourceDate(value).text.replace(/[·,]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
}

function sourceLabel(relative: string, own: boolean): { text: string; iso: string } {
  const peeled = peelSourceDate(relative);
  const parts = peeled.text.split("·").map((part) => part.trim()).filter(Boolean);
  if (own && parts.length) {
    const next = (parts[1] || "").toLowerCase();
    if (next === "own catalog page" || next === "this horse's own catalog page") parts.splice(0, 2, "This horse's own catalog page");
    else parts[0] = "This horse's own catalog page";
  }
  return { text: parts.join(" · ") || peeled.text, iso: peeled.iso };
}

function sameHorseName(value: string, subject: string): boolean {
  const key = (text: string) => text.toLowerCase().replace(/\bsi\s+\d{2,3}\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const left = key(value);
  return left.length > 1 && left === key(subject);
}

function SectionProvenance({ section, links = true, subject = "" }: { section: StayblzBuiltPage["sections"][number]; links?: boolean; subject?: string }) {
  const label = (section.asOfLabel ?? "").trim();
  const raw = (section.source?.from || section.source?.citation || "").trim();
  // The horse's own name is the page title. It is not repeated under 1st dam, 2nd dam, and the rest.
  const from = sameHorseName(raw, subject) ? "" : raw;
  const url = links ? section.source?.sourceUrl || "" : "";
  const extra = (section.dates ?? []).map((date) => date.trim()).filter((date) => date && date !== (section.asOf ?? "").trim());
  if (!label && !from && !extra.length) return null;
  return (
    <p className="sc-section-prov">
      {label ? <span className="sc-asof">{label}</span> : null}
      {from ? (
        url ? <a className="sc-hit sc-prov-link" href={url}>{from}</a> : <span>{from}</span>
      ) : null}
      {extra.length ? <span className="sc-asof-dates">Also kept: {extra.join(", ")}</span> : null}
    </p>
  );
}

function OfficialActions({ built, allPrimary = false }: { built: StayblzBuiltPage; allPrimary?: boolean }) {
  const links = officialCatalogLinks(built);
  if (!links.length) {
    return (
      <div className="sc-official">
        {THOROUGHBRED_HOUSES.map((sale) => (
          <a key={sale.name} className="sc-tap" href={sale.href} target="_blank" rel="noreferrer">{sale.name}</a>
        ))}
      </div>
    );
  }
  return (
    <div className="sc-official">
      {links.map((link, index) => (
        <a key={link.url} className={allPrimary || index === 0 ? "sc-tap" : "sc-tap is-quiet"} href={link.url} target="_blank" rel="noreferrer">{officialLinkLabel(link)}</a>
      ))}
    </div>
  );
}

/** Catalog date for a source line. A fetch time is not a catalog date. */
function catalogDateText(value: string): string {
  const raw = value.trim();
  if (!raw || /^\d{4}-\d{2}-\d{2}T/.test(raw)) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return when(raw) || raw.slice(0, 10);
  return raw;
}

function sheetCatalogDate(built: StayblzBuiltPage): string {
  for (const section of built.sections) {
    const dated = catalogDateText(section.asOf || section.source?.date || "");
    if (dated) return dated;
  }
  for (const sale of built.sales) {
    const dated = catalogDateText(sale.date || "");
    if (dated) return dated;
  }
  return "";
}

function saleBit(value: string | undefined): string {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  if (!text || text === "—" || text === "-" || text === "–") return "";
  return text;
}

export function StayblzCatalogSheet({ built, sire = "", dam = "", links = true }: { built: StayblzBuiltPage; from?: string; sire?: string; dam?: string; links?: boolean }) {
  const found = built.identity === "exact";
  const status = built.status === "blocked" || built.status === "emphasis-unknown" ? built.status : built.emphasisKnown === false ? "emphasis-unknown" : "ok";
  const plain = status === "emphasis-unknown";
  const sheetNote = built.note.replace(/\s*\b\d{4}-\d{2}-\d{2}T[0-9:.Z+-]*/g, " ").replace(/\s+/g, " ").trim();
  const sale = built.sales[0];
  const hip = sale?.hip ?? "";
  const ownNames = [built.header.name, built.title].map((name) => name.trim().toLowerCase()).filter(Boolean);
  const saleUrls = new Set(built.sales.map((sale) => sale.sourceUrl).filter(Boolean));
  const sourceRows: { key: string; url: string; text: string; fetchedAt: string }[] = [];
  const sourceIndex = new Map<string, number>();
  const addSource = (key: string, url: string, text: string, fetchedAt: string) => {
    if (!key || !text) return;
    const existing = sourceIndex.get(key) ?? (url ? sourceIndex.get(url) : undefined);
    if (existing != null) {
      if (text.length > sourceRows[existing].text.length) sourceRows[existing].text = text;
      if (url) sourceIndex.set(url, existing);
      return;
    }
    const index = sourceRows.length;
    sourceIndex.set(key, index);
    if (url && url !== key) sourceIndex.set(url, index);
    sourceRows.push({ key, url, text, fetchedAt });
  };
  for (const row of built.sectionSources) {
    const url = row.sourceUrl || "";
    const head = row.relative.split("·")[0]?.trim().toLowerCase() || "";
    const named = ownNames.some((name) => head.startsWith(name));
    const own = named || (!!url && saleUrls.has(url));
    const section = built.sections.find((item) => item.label === row.section || item.id === row.section);
    const labeled = sourceLabel(row.relative, own);
    const citation = peelSourceDate(section?.source?.citation || "").text;
    const cited = sourceWords(citation);
    const labeledWords = sourceWords(labeled.text);
    let text = labeled.text;
    if (cited && labeledWords && !labeledWords.includes(cited) && !cited.includes(labeledWords)) text = `${text} · ${citation}`;
    const date = catalogDateText(section?.asOf || section?.source?.date || labeled.iso);
    if (date && !text.toLowerCase().endsWith(date.toLowerCase())) text = `${text} · ${date}`;
    addSource(url || text, url, text, "");
  }
  for (const section of built.sections) {
    const source = section.source;
    if (!source) continue;
    const key = source.sourceUrl || source.citation || source.from;
    if (!key || sourceIndex.has(key) || (source.sourceUrl && sourceIndex.has(source.sourceUrl))) continue;
    addSource(key, source.sourceUrl || "", source.citation || source.from, source.fetchedAt || "");
  }
  const mark = (source: StayblzSource) => {
    const at = sourceIndex.get(source.sourceUrl || "") ?? sourceIndex.get(sourceKey(source));
    if (at == null) return null;
    return <sup><a className="sc-hit" href="#catalog-sources">{at + 1}</a></sup>;
  };
  if (status === "blocked") {
    return (
      <article className="sc-built" data-status="blocked">
        <div className="sc-frame gx-glass">
          <div className="sc-paper">
            <header className="sc-id">
              <p className="sc-sheet-mark">
                <Brand />
                <span className="sc-word">STAYBLZ<span className="sc-dot">.</span></span>
              </p>
              <div className="sc-title">
                <h1>{built.title}</h1>
              </div>
            </header>
            <section className="sc-withheld" aria-labelledby="sc-withheld-title">
              <h2 id="sc-withheld-title">This page can't be shown accurately</h2>
              <p>{sheetNote || "The pedigree is withheld. The official catalog is the place to read this horse."}</p>
              {links ? <OfficialActions built={built} allPrimary /> : null}
            </section>
          </div>
        </div>
      </article>
    );
  }
  const profile = built.profiles ?? {};
  const pedigreeNamed = built.bracket.some((row) => row.name.trim());
  const fallbackSire = pedigreeNamed ? "" : (built.header.sire || "").trim() || sire.trim() || (profile.sire || "").trim();
  const fallbackDam = pedigreeNamed ? "" : (built.header.dam || "").trim() || dam.trim() || (profile.dam || "").trim();
  const printed = (built.header.printed ?? []).map((line) => line.trim()).filter(Boolean);
  const idLine = printed.length
    ? printed.join(" · ")
    : [[built.header.color, built.header.sex].filter(Boolean).join(" "), built.header.foaled ? `foaled ${built.header.foaled}` : ""].filter(Boolean).join(" · ");
  return (
    <article className="sc-built" data-status={status}>
      <div className="sc-frame gx-glass">
        <div className="sc-paper">
          <header className={`sc-id${built.header.breed === "QH" ? " is-qh" : ""}`}>
            <p className="sc-sheet-mark">
              <Brand />
              <span className="sc-word">STAYBLZ<span className="sc-dot">.</span></span>
            </p>
            {hip && built.header.breed === "QH" ? (
              <p className="sc-hipno sc-hip-left">
                <span>Hip No.</span>
                <strong>{hip}</strong>
              </p>
            ) : <p className="sc-barn" />}
            {hip ? (
              <p className="sc-hipno">
                <span>Hip No.</span>
                <strong>{hip}</strong>
              </p>
            ) : null}
            <p className="sc-consignor">{sale?.consignor ? `Consigned by ${sale.consignor.replace(/^Consigned by\s+/i, "")}` : ""}</p>
            <div className="sc-title">
              <h1>{built.title}</h1>
              {built.header.bookTitle ? <p className="sc-title-book">{built.header.bookTitle}</p> : null}
            </div>
          </header>
          {sheetNote ? <p className="sc-sheet-note" data-note="true">{sheetNote}</p> : null}
          {plain && links ? <OfficialActions built={built} /> : null}
          {!found && <p className="sc-suggest-flag">Suggested match · Not verified</p>}
          {idLine && !(pedigreeNamed && printed.length) ? <p className="sc-built-id">{idLine}</p> : null}
          {!pedigreeNamed && (fallbackSire || fallbackDam) ? (
            <p className="sc-built-id">{[fallbackSire, fallbackDam].filter(Boolean).join(" × ")}</p>
          ) : null}
          {pedigreeNamed && (
            <>
              <div className="sc-ped-scroll">
                <p className="sc-ped-cue">Swipe sideways for the rest of the pedigree</p>
                <div className="sc-ped" role="group" aria-label="Three-generation pedigree">
                  <div className="sc-subject">
                    <strong>{built.header.name || built.title}</strong>
                    {built.header.registration ? <span className="sc-reg">{built.header.registration}</span> : null}
                    {(built.header.printed ?? []).map((line) => <span key={line}>{line}</span>)}
                  </div>
                  <Brace row="1 / span 8" col={2} />
                  <Cell name={horse(built, "sire")} row="1 / span 4" col={3} href={profile.sire} />
                  <Cell name={horse(built, "dam")} year={horseYear(built, "dam")} row="5 / span 4" col={3} href={profile.dam} />
                  <Brace row="1 / span 4" col={4} />
                  <Brace row="5 / span 4" col={4} />
                  <Cell name={horse(built, "ss")} row="1 / span 2" col={5} />
                  <Cell name={horse(built, "sd")} row="3 / span 2" col={5} />
                  <Cell name={horse(built, "ds")} row="5 / span 2" col={5} />
                  <Cell name={horse(built, "dd")} row="7 / span 2" col={5} />
                  <Brace row="1 / span 2" col={6} />
                  <Brace row="3 / span 2" col={6} />
                  <Brace row="5 / span 2" col={6} />
                  <Brace row="7 / span 2" col={6} />
                  <Cell name={horse(built, "sss")} row="1 / span 1" col={7} />
                  <Cell name={horse(built, "ssd")} row="2 / span 1" col={7} />
                  <Cell name={horse(built, "sds")} row="3 / span 1" col={7} />
                  <Cell name={horse(built, "sdd")} row="4 / span 1" col={7} />
                  <Cell name={horse(built, "dss")} row="5 / span 1" col={7} />
                  <Cell name={horse(built, "dsd")} row="6 / span 1" col={7} />
                  <Cell name={horse(built, "dds")} row="7 / span 1" col={7} />
                  <Cell name={horse(built, "ddd")} row="8 / span 1" col={7} />
                </div>
              </div>
            </>
          )}
          {[...built.sections].sort((a, b) => sectionRank(a) - sectionRank(b)).map((section) => {
            const rawLines = sectionLines(section, built);
            const lines = rawLines.map((line, index) => index === 0 ? {
              ...line,
              text: withoutLabel(line.text, section.label),
              spans: line.spans?.map((span, spanIndex) => spanIndex === 0 ? { ...span, text: withoutLabel(span.text, section.label) } : span),
            } : line);
            const body = section.missing
              ? <p className="sc-missing">{section.missing}</p>
              : lines.map((line, index) => (
                <p key={`${section.id}-${index}`} className={line.kind === "entry" ? "sc-foal" : line.kind === "footer" ? "sc-footline" : "sc-hang"}>
                  <LineBody line={line} plain={plain} />
                  {index === lines.length - 1 ? mark(section.source) : null}
                </p>
              ));
            const meta = <SectionProvenance section={section} links={links} subject={built.header.name || built.title} />;
            if (section.id === "footer") return <div key={section.id} className="sc-footlines">{meta}{body}</div>;
            if (section.id === "sire" || section.id === "race" || section.id === "produce") {
              return <div key={section.id} className="sc-built-block sc-plain">{meta}{body}</div>;
            }
            return (
              <section key={section.id} className="sc-built-block">
                <h2>{section.label}{section.asOf && !section.asOfLabel ? ` · as of ${section.asOf}` : ""}{mark(section.source)}</h2>
                {meta}
                {body}
              </section>
            );
          })}
          <ProvenanceLine
            company={readProvenance(built).company}
            sale={readProvenance(built).sale || sale?.sale}
            hip={readProvenance(built).hip || hip}
            sourceDate={sheetCatalogDate(built)}
            url={links ? readProvenance(built).url || sale?.sourceUrl || built.header.source.sourceUrl : ""}
          />
          <section id="catalog-sources" className="sc-sources">
            <h2>Sources</h2>
            <ol>
              {sourceRows.map((row) => (
                <li key={row.key}>
                  {links && row.url ? <a className="sc-hit" href={row.url}>{row.text}</a> : row.text}
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
      {built.sales.length > 0 && (
        <section className="sc-built-sales gx-glass" aria-labelledby="built-sales">
          <h2 id="built-sales">Sales history</h2>
          {built.sales.map((row) => {
            const consignor = saleBit(row.consignor);
            const covering = saleBit(row.inFoalTo);
            const bits = [
              saleBit(row.sale) || "Sale",
              saleBit(row.hip) ? `Hip ${saleBit(row.hip)}` : "",
              shownDate(saleBit(row.date)),
              saleBit(row.price),
              saleBit(row.buyer),
              consignor ? `Consignor ${consignor}` : "",
              covering ? `In foal to ${covering}` : "",
            ].filter(Boolean);
            return (
              <p key={`${row.hip}-${row.sale}-${row.sourceUrl}`}>
                {bits.join(" · ")}
                {links && row.sourceUrl ? <>{bits.length ? " · " : ""}<a className="sc-hit" href={row.sourceUrl} target="_blank" rel="noreferrer">Source</a></> : null}
              </p>
            );
          })}
        </section>
      )}
      <CatalogLegend />
    </article>
  );
}

function saleKey(sale: StayblzBuiltPage["sales"][number]): string {
  return sale.hipId || `${sale.sale}|${sale.hip}|${sale.date}|${sale.sourceUrl}`;
}

function CatalogBuiltChrome({
  built,
  name,
  from,
  hipId,
  view,
  onView,
}: {
  built: StayblzBuiltPage;
  name: string;
  from: string;
  hipId: string;
  view: "stayblz" | "pdf";
  onView: (view: "stayblz" | "pdf") => void;
}) {
  const navigate = useNavigate();
  const sales = catalogSaleChoices(built);
  const newest = sales[0];
  const current = built.sales.find((sale) => (hipId && sale.hipId === hipId) || (!hipId && saleKey(sale) === saleKey(built.sales[0]))) ?? built.sales[0];
  const official = officialCatalogLinks(built)[0]?.url || current?.sourceUrl || built.officialCatalogUrl || "";
  const pdfHip = hipId || current?.hipId || built.hipId || "";
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [pdfState, setPdfState] = useState<"idle" | "loading" | "ready" | "missing">("idle");
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (view !== "pdf") return;
    if (!pdfHip) {
      setBytes(null);
      setPdfState("missing");
      return;
    }
    const controller = new AbortController();
    setPdfState("loading");
    setBytes(null);
    setExpanded(false);
    loadBuiltCatalogPdf(pdfHip, controller.signal)
      .then((next) => {
        if (controller.signal.aborted) return;
        setBytes(next);
        setPdfState("ready");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && (error.status === 404 || error.status === 400 || error.status === 403)) setPdfState("missing");
        else setPdfState("missing");
      });
    return () => controller.abort();
  }, [view, pdfHip]);

  function openSale(sale: StayblzBuiltPage["sales"][number]) {
    if (!sale.hipId || sale.hipId === pdfHip) return;
    const query = new URLSearchParams();
    const horse = name || built.header.name || built.title;
    if (horse) query.set("name", horse);
    query.set("hipId", sale.hipId);
    if (from) query.set("from", from);
    navigate(`/auction/catalog/built?${query}`);
  }

  return (
    <div className="sc-built-chrome">
      {sales.length > 1 && (
        <section className="sc-sale-switch gx-glass" aria-label="Catalog sales">
          <p className="sc-micro">Sale</p>
          <div className="sc-sale-pills">
            {sales.map((sale) => {
              const on = current ? saleKey(sale) === saleKey(current) : false;
              const recent = newest ? saleKey(sale) === saleKey(newest) : false;
              return (
                <button
                  key={saleKey(sale)}
                  type="button"
                  className={`sc-sale-pill${on ? " is-on" : ""}`}
                  aria-pressed={on}
                  disabled={!sale.hipId && !on}
                  onClick={() => openSale(sale)}
                >
                  <span>{catalogSaleLabel(sale)}</span>
                  {recent ? <span className="sc-micro">Most recent</span> : null}
                </button>
              );
            })}
          </div>
        </section>
      )}
      <div className="sc-view-toggle gx-glass" role="tablist" aria-label="Catalog view">
        <button type="button" role="tab" aria-selected={view === "stayblz"} className={view === "stayblz" ? "is-on" : ""} onClick={() => onView("stayblz")}>Stayblz View</button>
        <button type="button" role="tab" aria-selected={view === "pdf"} className={view === "pdf" ? "is-on" : ""} onClick={() => onView("pdf")}>Original PDF</button>
      </div>
      {view === "pdf" && (
        <section className="sc-pdf-panel gx-glass" aria-label="Original PDF">
          {pdfState === "loading" && <p className="sc-lookup-status" role="status">Loading original PDF…</p>}
          {pdfState === "ready" && bytes ? (
            <CatalogPdfReader bytes={bytes} label={`${built.title} catalog PDF`} onExpand={() => setExpanded(true)} />
          ) : null}
          {pdfState === "missing" && (
            <div className="sc-pdf-fallback">
              <p>The original PDF isn't available here right now.</p>
              {official ? (
                <a className="sc-tap is-quiet" href={official} target="_blank" rel="noreferrer">Open official PDF</a>
              ) : (
                <OfficialActions built={built} />
              )}
            </div>
          )}
          {expanded && bytes ? <CatalogPdfFullscreen title={`${built.title} catalog PDF`} bytes={bytes} onClose={() => setExpanded(false)} /> : null}
        </section>
      )}
    </div>
  );
}

export default function StayblzCatalogRoute() {
  const location = useLocation();
  const [params] = useSearchParams();
  const { flags, ready, failed, retry } = useFeatureGate();
  const from = params.get("from") || "/";
  const seeded = (location.state as { built?: StayblzBuiltPage } | null)?.built;
  const name = params.get("name") || "";
  const hipId = params.get("hipId") || "";
  const on = catalogScreensOn(flags);
  const [built, setBuilt] = useState<StayblzBuiltPage | null>(seeded ?? null);
  const [choose, setChoose] = useState<CatalogChoice[]>([]);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [slow, setSlow] = useState(false);
  const [view, setView] = useState<"stayblz" | "pdf">("stayblz");

  useEffect(() => {
    if (!ready || failed || !on || seeded || (name.length < 2 && !hipId)) return;
    const query = new URLSearchParams();
    if (name) query.set("name", name);
    if (hipId) query.set("hipId", hipId);
    for (const key of ["sire", "dam", "year"] as const) {
      const value = params.get(key);
      if (value) query.set(key, value);
    }
    const controller = new AbortController();
    setBuilt(null);
    setChoose([]);
    setMissing(false);
    setError("");
    setSlow(false);
    setView("stayblz");
    const hint = window.setTimeout(() => setSlow(true), 8000);
    loadBuiltCatalog(query, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setBuilt(result.built);
        setChoose(result.choose);
        setMissing(result.missing && result.choose.length === 0);
        setError(result.error);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "This catalog page could not be loaded.");
      });
    return () => {
      window.clearTimeout(hint);
      controller.abort();
    };
  }, [ready, failed, on, seeded, name, hipId, params, attempt]);

  if (!ready) {
    return (
      <div className="sc-page sc-built-page">
        <CatalogWait detail={name ? `Looking up ${name}.` : "Opening sale catalogs."} />
      </div>
    );
  }

  if (failed) {
    return (
      <div className="sc-page sc-built-page">
        <CatalogGiveUp message="Stayblz couldn't check catalog pages. This usually clears when you try again." onRetry={retry} />
      </div>
    );
  }

  if (!seeded && name.length < 2 && !hipId) {
    if (!on) {
      return (
        <div className="sc-page sc-built-page">
          <section className="sc-lookup gx-glass">
            <h1>Sale catalogs</h1>
            <p>Sale catalogs aren't available on this account yet.</p>
          </section>
        </div>
      );
    }
    return <CatalogLanding />;
  }

  if (!on) {
    return (
      <div className="sc-page sc-built-page">
        <section className="sc-lookup gx-glass">
          <h1>Sale catalogs</h1>
          <p>Sale catalogs aren't available on this account yet.</p>
        </section>
      </div>
    );
  }

  return (
    <div className="sc-page sc-built-page">
      {built ? (
        <>
          <CatalogBuiltChrome built={built} name={name} from={from} hipId={hipId || built.hipId || ""} view={view} onView={setView} />
          {view === "stayblz" ? <StayblzCatalogSheet built={built} from={from} sire={params.get("sire") || ""} dam={params.get("dam") || ""} /> : null}
        </>
      ) : choose.length ? (
        <HorseChooser name={name} choices={choose} from={from} />
      ) : error ? (
        <CatalogGiveUp message={error} onRetry={() => setAttempt((n) => n + 1)} />
      ) : missing ? (
        <section className="sc-lookup gx-glass">
          <h1>Sale catalog</h1>
          <p>That catalog page isn't on file.</p>
          <Link className="sc-tap" to="/auction/catalog/built">Search catalog pages</Link>
          <div className="sc-official">
            {THOROUGHBRED_HOUSES.map((sale) => (
              <a key={sale.name} className="sc-tap is-quiet" href={sale.href} target="_blank" rel="noreferrer">{sale.name}</a>
            ))}
          </div>
        </section>
      ) : (
        <CatalogWait slow={slow} detail={name ? `Looking up ${name}.` : ""} />
      )}
    </div>
  );
}
