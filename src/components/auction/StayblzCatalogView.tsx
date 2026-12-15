import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useFeatureGate, useFeatures } from "../../features/flags";
import CatalogLanding from "./CatalogLanding";
import { CatalogGiveUp, CatalogLegend, CatalogWait, ProvenanceLine } from "./CatalogStatus";
import { catalogUpdatedLabel, loadBuiltCatalog, readProvenance, type StayblzBuiltPage, type StayblzSource } from "./saleCatalog";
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
    <div className="sc-cell" style={{ gridRow: row, gridColumn: col }}>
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

function LineBody({ line }: { line: { text: string; spans?: CatalogSpan[]; runs?: CatalogSpan[] } }) {
  const spans = markSpans(line.spans) ?? markSpans(line.runs);
  if (!spans) return <>{paint(line.text)}</>;
  let previous = "";
  return spans.map((span, index) => {
    const joined = previous && /[A-Za-z]$/.test(previous) && /^\(/.test(span.text) ? ` ${span.text}` : span.text;
    previous = span.text;
    const text = paint(joined);
    const body = span.italic ? <em>{text}</em> : text;
    if (span.bold) return <strong key={index} className="sc-black" data-bold="true">{body}</strong>;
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
  const sireBlock = sire && typeof sire === "object" ? sire : undefined;
  const fromBook = paragraphLines(section.paragraphs?.length ? section.paragraphs : dam?.paragraphs ?? (sireBlock?.runs ? [sireBlock] : undefined));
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

/** Drop a trailing catalog date so the list can print that date once, from fetchedAt. */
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

function saleBit(value: string | undefined): string {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  if (!text || text === "—" || text === "-" || text === "–") return "";
  return text;
}

function isUpdateLine(text: string): boolean {
  return /^update\s*·/i.test(text.replace(/\s+/g, " ").trim());
}

function updateNoteOnly(section: StayblzBuiltPage["sections"][number]): boolean {
  const bits = [
    section.text,
    ...(section.lines ?? []).map((line) => line.text),
    ...(section.paragraphs ?? []).flatMap((paragraph) => (paragraph.runs ?? []).map((run) => run.text)),
  ].map((text) => text.replace(/\s+/g, " ").trim()).filter(Boolean);
  return bits.length > 0 && bits.every((text) => isUpdateLine(text));
}

/** The book prints the whole sire paragraph in bold. Use the longest stored wording, and do not add any. */
function wholeSire(section: StayblzBuiltPage["sections"][number], built: StayblzBuiltPage): MarkedLine {
  const stored = sectionLines(section, built).map((line) => line.text).join(" ").replace(/\s+/g, " ").trim();
  const extra = built.sireParagraph;
  const paragraph = typeof extra === "string" ? extra : (extra?.runs ?? []).map((run) => run.text).join("");
  const full = [section.text, paragraph, stored].map((text) => text.replace(/\s+/g, " ").trim()).sort((a, b) => b.length - a.length)[0] || stored;
  return { text: full, caps: false, kind: "lead", spans: [{ text: full, bold: true }] };
}

function firstDamSection(section: { id: string; label: string }): boolean {
  return section.id === "dam-1" || /^1st\s+dam$/i.test(section.label.trim());
}

function damGeneration(section: StayblzBuiltPage["sections"][number]): boolean {
  return /^dam(?:-\d+)?$/i.test(section.id) || /^\d+(?:st|nd|rd|th)\s+dam$/i.test(section.label);
}

export function StayblzCatalogSheet({ built, sire = "", dam = "" }: { built: StayblzBuiltPage; from?: string; sire?: string; dam?: string }) {
  const blocksOn = useFeatures().catalogSireDamBlocks;
  const found = built.identity === "exact";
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
    const stamp = (value: string) => (/^\d{4}-\d{2}-\d{2}/.test(value.trim()) ? when(value) : "");
    const date = stamp(section?.source?.fetchedAt || "") || stamp(labeled.iso);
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
    if (blocksOn) return null;
    const at = sourceIndex.get(source.sourceUrl || "") ?? sourceIndex.get(sourceKey(source));
    if (at == null) return null;
    return <sup><a className="sc-hit" href="#catalog-sources">{at + 1}</a></sup>;
  };
  const pageUpdated = blocksOn ? catalogUpdatedLabel(built.header.source?.fetchedAt || built.sections.find((section) => section.source?.fetchedAt)?.source.fetchedAt) : "";
  const profile = built.profiles ?? {};
  const pedigreeNamed = built.bracket.some((row) => row.name.trim());
  const fallbackSire = pedigreeNamed ? "" : (built.header.sire || "").trim() || sire.trim() || (profile.sire || "").trim();
  const fallbackDam = pedigreeNamed ? "" : (built.header.dam || "").trim() || dam.trim() || (profile.dam || "").trim();
  const printed = (built.header.printed ?? []).map((line) => line.trim()).filter(Boolean);
  const idLine = printed.length
    ? printed.join(" · ")
    : [[built.header.color, built.header.sex].filter(Boolean).join(" "), built.header.foaled ? `foaled ${built.header.foaled}` : ""].filter(Boolean).join(" · ");
  return (
    <article className="sc-built">
      {blocksOn ? (
        <p className="sc-sheet-meta">
          <span className="sc-match">{found ? "Found" : "Suggested"}</span>
          {pageUpdated ? <span className="sc-fresh">{pageUpdated}</span> : null}
        </p>
      ) : null}
      <div className="sc-frame gx-glass">
        <div className="sc-paper">
          <header className={`sc-id${built.header.breed === "QH" ? " is-qh" : ""}`}>
            <p className="sc-sheet-mark"><span className="sc-word">STAYBLZ<span className="sc-dot">.</span></span></p>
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
          {!blocksOn && !found ? <p className="sc-suggest-flag">Suggested match · Not verified</p> : null}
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
          {(() => {
            const host = blocksOn ? built.sections.find((section) => firstDamSection(section)) : undefined;
            const seenUpdates = new Set<string>();
            const saleUpdates = host
              ? built.sections.flatMap((section) => {
                  if (firstDamSection(section) || section.id === "footer") return [];
                  if (section.id !== "produce" && !damGeneration(section)) return [];
                  return sectionLines(section, built).filter((line) => isUpdateLine(line.text));
                }).filter((line) => {
                  const key = line.text.replace(/\s+/g, " ").trim();
                  if (seenUpdates.has(key)) return false;
                  seenUpdates.add(key);
                  return true;
                })
              : [];
            return [...built.sections].sort((a, b) => sectionRank(a) - sectionRank(b)).map((section) => {
            if (blocksOn && damGeneration(section) && updateNoteOnly(section)) return null;
            const rawLines = section.id === "sire" ? [wholeSire(section, built)] : sectionLines(section, built);
            const prepared = rawLines.map((line, index) => index === 0 ? {
              ...line,
              text: withoutLabel(line.text, section.label),
              spans: line.spans?.map((span, spanIndex) => spanIndex === 0 ? { ...span, text: withoutLabel(span.text, section.label) } : span),
            } : line);
            const kept = host && section.id === "produce" ? prepared.filter((line) => !isUpdateLine(line.text)) : prepared;
            if (host && section.id === "produce" && !kept.length && !section.missing) return null;
            const lines = host && firstDamSection(section) ? [...kept, ...saleUpdates] : kept;
            const body = section.missing
              ? <p className="sc-missing">{section.missing}</p>
              : lines.map((line, index) => (
                <p key={`${section.id}-${index}`} className={line.kind === "entry" ? "sc-foal" : line.kind === "footer" ? "sc-footline" : "sc-hang"}>
                  <LineBody line={line} />
                  {index === lines.length - 1 ? mark(section.source) : null}
                </p>
              ));
            if (section.id === "footer") return <div key={section.id} className="sc-footlines">{body}</div>;
            if (section.id === "sire" || section.id === "race" || section.id === "produce") {
              return <div key={section.id} className="sc-built-block sc-plain">{body}</div>;
            }
            return (
              <section key={section.id} className="sc-built-block">
                <h2>{section.label}{section.asOf ? ` · as of ${section.asOf}` : ""}{mark(section.source)}</h2>
                {body}
              </section>
            );
          });
          })()}
          <ProvenanceLine
            company={readProvenance(built).company}
            sale={readProvenance(built).sale || sale?.sale}
            hip={readProvenance(built).hip || hip}
            sourceDate={readProvenance(built).sourceDate || sale?.fetchedAt || built.header.source.fetchedAt}
            url={readProvenance(built).url || sale?.sourceUrl || built.header.source.sourceUrl}
          />
          {!blocksOn && (
            <section id="catalog-sources" className="sc-sources">
              <h2>Sources</h2>
              <ol>
                {sourceRows.map((row) => (
                  <li key={row.key}>
                    {row.url ? <a className="sc-hit" href={row.url}>{row.text}</a> : row.text}
                  </li>
                ))}
              </ol>
            </section>
          )}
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
                {row.sourceUrl ? <>{bits.length ? " · " : ""}<a className="sc-hit" href={row.sourceUrl} target="_blank" rel="noreferrer">Source</a></> : null}
              </p>
            );
          })}
        </section>
      )}
      <CatalogLegend />
    </article>
  );
}

export default function StayblzCatalogRoute() {
  const location = useLocation();
  const [params] = useSearchParams();
  const { flags, ready } = useFeatureGate();
  const from = params.get("from") || "/";
  const seeded = (location.state as { built?: StayblzBuiltPage } | null)?.built;
  const name = params.get("name") || "";
  const on = flags.catalogAnyHorse || flags.catalogLookup;
  const [built, setBuilt] = useState<StayblzBuiltPage | null>(seeded ?? null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!ready || !on || seeded || name.length < 2) return;
    const query = new URLSearchParams({ name });
    for (const key of ["sire", "dam", "year"] as const) {
      const value = params.get(key);
      if (value) query.set(key, value);
    }
    const controller = new AbortController();
    setBuilt(null);
    setMissing(false);
    setError("");
    setSlow(false);
    const hint = window.setTimeout(() => setSlow(true), 8000);
    loadBuiltCatalog(query, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setBuilt(result.built);
        setMissing(result.missing);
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
  }, [ready, on, seeded, name, params, attempt]);

  if (!seeded && name.length < 2) {
    if (!ready) {
      return (
        <div className="sc-page sc-built-page">
          <CatalogWait detail="Opening sale catalogs." />
        </div>
      );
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
    return <CatalogLanding />;
  }

  if (!ready) {
    return (
      <div className="sc-page sc-built-page">
        <CatalogWait detail={name ? `Looking up ${name}.` : ""} />
      </div>
    );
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
      {built ? <StayblzCatalogSheet built={built} from={from} sire={params.get("sire") || ""} dam={params.get("dam") || ""} /> : error ? (
        <CatalogGiveUp message={error} onRetry={() => setAttempt((n) => n + 1)} />
      ) : missing ? (
        <section className="sc-lookup gx-glass">
          <h1>Sale catalog</h1>
          <p>That catalog page isn't on file.</p>
          <Link className="sc-tap" to="/auction/catalog/built">Search catalog pages</Link>
        </section>
      ) : (
        <CatalogWait slow={slow} detail={name ? `Looking up ${name}.` : ""} />
      )}
    </div>
  );
}
