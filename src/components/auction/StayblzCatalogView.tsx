import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { api } from "../../api";
import { useAuth } from "../../auth";
import { catalogScreensOn, useFeatureGate } from "../../features/flags";
import Brand from "../Brand";
import CatalogLanding from "./CatalogLanding";
import HorseChooser from "./HorseChooser";
import { CatalogGiveUp, CatalogLegend, CatalogWait, ProvenanceLine } from "./CatalogStatus";
import { CATALOG_RISK_NOTE, catalogCompanyFromUrl, catalogConfidence, catalogHitPath, dollars, followCatalogSearch, loadBuiltCatalog, readProvenance, siblingCatalogLabel, type CatalogChoice, type CatalogSearchHit, type StayblzBuiltPage, type StayblzSource } from "./saleCatalog";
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

function Cell({ name, year, row, col, href, leaders = false }: { name: string; year?: string; row: string; col: number; href?: string; leaders?: boolean }) {
  const body = name ? (
    leaders ? (
      <>
        <span className="sc-book-ped">
          <span>{name}</span>
          {year ? <span className="sc-cell-year">({year})</span> : null}
        </span>
        <span className="sc-ped-leader" aria-hidden="true" />
      </>
    ) : (
      <>
        <span>{name}</span>
        {year ? <span className="sc-cell-year">({year})</span> : null}
      </>
    )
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

function Brace({ row, col, curly = false }: { row: string; col: number; curly?: boolean }) {
  return (
    <div className={`sc-brace${curly ? " is-curly" : ""}`} style={{ gridRow: row, gridColumn: col }} aria-hidden="true">
      <svg viewBox="0 0 20 100" preserveAspectRatio="none">
        <path
          d={curly ? "M16 4 C16 28 6 28 6 50 C6 72 16 72 16 96" : "M0 50 H10 M10 25 V75 M10 25 H20 M10 75 H20"}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
          vectorEffect="non-scaling-stroke"
        />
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

function CatalogTrust({ built }: { built: StayblzBuiltPage }) {
  const score = catalogConfidence(built);
  return (
    <p className="sc-trust">
      {score.level !== "High" ? <span data-confidence={score.level}>Confidence {score.level}. {score.reason}</span> : null}
      <span data-risk="true">{CATALOG_RISK_NOTE}</span>
    </p>
  );
}

function sheetBarn(built: StayblzBuiltPage): string {
  const bag = built as StayblzBuiltPage & { barn?: string; header: StayblzBuiltPage["header"] & { barn?: string } };
  const sale = built.sales[0] as (StayblzBuiltPage["sales"][number] & { barn?: string }) | undefined;
  const raw = (bag.barn || bag.header.barn || sale?.barn || "").replace(/\s+/g, " ").trim();
  if (!raw) return "";
  return /^barn\b/i.test(raw) ? raw : `Barn ${raw}`;
}

export function StayblzCatalogSheet({ built, sire = "", dam = "", links = true, bookLine = false, bookSheet = false }: { built: StayblzBuiltPage; from?: string; sire?: string; dam?: string; links?: boolean; bookLine?: boolean; bookSheet?: boolean }) {
  const found = built.identity === "exact";
  const status = built.status === "blocked" || built.status === "emphasis-unknown" ? built.status : built.emphasisKnown === false ? "emphasis-unknown" : "ok";
  const plain = status === "emphasis-unknown";
  const sheetNote = built.note.replace(/\s*\b\d{4}-\d{2}-\d{2}T[0-9:.Z+-]*/g, " ").replace(/,?\s*see official catalog\.?/gi, ".").replace(/\s+/g, " ").replace(/\.\./g, ".").trim();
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
    let text = labeled.text.replace(/;?\s*[^.;]+ added so the produce record includes this horse\.?/i, "").trim();
    if (built.identity === "suggested" && built.title && text && !/^not available/i.test(text) && !text.toLowerCase().includes(`for ${built.title.toLowerCase()}`)) {
      text = `For ${built.title}: ${text}`;
    }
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
              <p>{sheetNote || "Stayblz could not build this catalog page."}</p>
              <CatalogTrust built={built} />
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
  const bookTitle = (built.header.bookTitle || "").trim();
  const unnamedYearling = bookSheet && !!bookTitle && bookTitle !== (built.header.name || built.title).trim();
  const sheetTitle = unnamedYearling ? bookTitle : (built.title || built.header.name);
  const barn = bookSheet ? sheetBarn(built) : "";
  const provenance = readProvenance(built);
  const sourceUrl = provenance.url || sale?.sourceUrl || built.header.source.sourceUrl;
  const idLine = printed.length
    ? printed.join(" · ")
    : [[built.header.color, built.header.sex].filter(Boolean).join(" "), built.header.foaled ? `foaled ${built.header.foaled}` : ""].filter(Boolean).join(" · ");
  return (
    <article className={`sc-built${bookSheet ? " is-book" : ""}`} data-status={status}>
      <div className="sc-frame gx-glass">
        <div className="sc-paper">
          <header className={`sc-id${built.header.breed === "QH" ? " is-qh" : ""}${bookSheet ? " is-book" : ""}`}>
            {bookSheet ? null : (
              <p className="sc-sheet-mark">
                <Brand />
                <span className="sc-word">STAYBLZ<span className="sc-dot">.</span></span>
              </p>
            )}
            {bookSheet ? (
              hip ? (
                <p className="sc-hipno sc-hip-left">
                  <span>Hip No.</span>
                  <strong>{hip}</strong>
                </p>
              ) : <p className="sc-hipno sc-hip-left" />
            ) : hip && built.header.breed === "QH" ? (
              <p className="sc-hipno sc-hip-left">
                <span>Hip No.</span>
                <strong>{hip}</strong>
              </p>
            ) : <p className="sc-barn" />}
            {bookSheet ? null : hip ? (
              <p className="sc-hipno">
                <span>Hip No.</span>
                <strong>{hip}</strong>
              </p>
            ) : null}
            <p className="sc-consignor">{sale?.consignor ? `Consigned by ${sale.consignor.replace(/^Consigned by\s+/i, "")}` : ""}</p>
            {bookSheet ? <p className="sc-barn">{barn}</p> : null}
            <div className="sc-title">
              <h1>{bookSheet ? sheetTitle : built.title}</h1>
              {!bookSheet && built.header.bookTitle ? <p className="sc-title-book">{built.header.bookTitle}</p> : null}
            </div>
          </header>
          {!bookSheet && sheetNote ? <p className="sc-sheet-note" data-note="true">{sheetNote}</p> : null}
          {siblingCatalogLabel(built) && !sheetNote.includes(siblingCatalogLabel(built)) ? <p className="sc-sheet-note" data-sibling="true">{siblingCatalogLabel(built)}</p> : null}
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
                    {bookSheet ? (
                      <span className="sc-book-ped">
                        {unnamedYearling ? null : <strong>{built.header.name || built.title}</strong>}
                        {built.header.registration ? <span className="sc-reg">{built.header.registration}</span> : null}
                        {(built.header.printed ?? []).map((line) => <span key={line}>{line}</span>)}
                      </span>
                    ) : (
                      <>
                        {unnamedYearling ? null : <strong>{built.header.name || built.title}</strong>}
                        {built.header.registration ? <span className="sc-reg">{built.header.registration}</span> : null}
                        {(built.header.printed ?? []).map((line) => <span key={line}>{line}</span>)}
                      </>
                    )}
                    {bookSheet ? <span className="sc-ped-leader" aria-hidden="true" /> : null}
                  </div>
                  <Brace row="1 / span 8" col={2} curly={bookSheet} />
                  <Cell name={horse(built, "sire")} row="1 / span 4" col={3} href={profile.sire} leaders={bookSheet} />
                  <Cell name={horse(built, "dam")} year={horseYear(built, "dam")} row="5 / span 4" col={3} href={profile.dam} leaders={bookSheet} />
                  <Brace row="1 / span 4" col={4} curly={bookSheet} />
                  <Brace row="5 / span 4" col={4} curly={bookSheet} />
                  <Cell name={horse(built, "ss")} row="1 / span 2" col={5} leaders={bookSheet} />
                  <Cell name={horse(built, "sd")} row="3 / span 2" col={5} leaders={bookSheet} />
                  <Cell name={horse(built, "ds")} row="5 / span 2" col={5} leaders={bookSheet} />
                  <Cell name={horse(built, "dd")} row="7 / span 2" col={5} leaders={bookSheet} />
                  <Brace row="1 / span 2" col={6} curly={bookSheet} />
                  <Brace row="3 / span 2" col={6} curly={bookSheet} />
                  <Brace row="5 / span 2" col={6} curly={bookSheet} />
                  <Brace row="7 / span 2" col={6} curly={bookSheet} />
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
            company={provenance.company || catalogCompanyFromUrl(sourceUrl)}
            sale={provenance.sale || sale?.sale}
            hip={provenance.hip || hip}
            sourceDate={sheetCatalogDate(built)}
            url=""
            separator={bookLine ? " - " : " · "}
          />
          <CatalogTrust built={built} />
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
  const [paywall, setPaywall] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [slow, setSlow] = useState(false);
  const { user } = useAuth();
  const horseId = params.get("horseId") || "";

  useEffect(() => {
    if (!ready || failed || !on || seeded || (name.length < 2 && !hipId)) return;
    const query = new URLSearchParams();
    if (name) query.set("name", name);
    if (hipId) query.set("hipId", hipId);
    if (horseId) query.set("horseId", horseId);
    for (const key of ["sire", "dam", "year"] as const) {
      const value = params.get(key);
      if (value) query.set(key, value);
    }
    const controller = new AbortController();
    setBuilt(null);
    setChoose([]);
    setMissing(false);
    setError("");
    setPaywall(false);
    setSlow(false);
    const hint = window.setTimeout(() => setSlow(true), 8000);
    loadBuiltCatalog(query, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setBuilt(result.built);
        setChoose(result.choose);
        setMissing(result.missing && result.choose.length === 0);
        setError(result.error);
        setPaywall(result.paywall);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "This catalog page could not be loaded.");
      });
    return () => {
      window.clearTimeout(hint);
      controller.abort();
    };
  }, [ready, failed, on, seeded, name, hipId, horseId, params, attempt]);

  if (!seeded && name.length < 2 && !hipId) {
    if (ready && !failed && !on) {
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
      {built ? <StayblzCatalogSheet built={built} from={from} sire={params.get("sire") || ""} dam={params.get("dam") || ""} links={false} /> : choose.length ? (
        <HorseChooser name={name} choices={choose} from={from} />
      ) : paywall ? (
        <CatalogPaywallCard
          name={name}
          sire={params.get("sire") || ""}
          dam={params.get("dam") || ""}
          year={params.get("year") || ""}
          horseId={horseId}
          signedIn={!!user}
          from={from}
        />
      ) : error ? (
        <CatalogGiveUp message={error} onRetry={() => setAttempt((n) => n + 1)} />
      ) : missing ? (
        <section className="sc-lookup gx-glass">
          <h1>Sale catalog</h1>
          <p>Stayblz could not build this catalog page.</p>
          <Link className="sc-tap" to="/auction/catalog/built">Search catalog pages</Link>
        </section>
      ) : (
        <CatalogWait slow={slow} detail={name ? `Looking up ${name}.` : ""} />
      )}
    </div>
  );
}

function confirmedPaywallHit(hits: CatalogSearchHit[], year: string): CatalogSearchHit | null {
  const confirmed = hits.filter((hit) => hit.identity === "exact");
  const pool = confirmed.length ? confirmed : hits;
  const yearHits = year ? pool.filter((hit) => !hit.foalingYear || hit.foalingYear === year || hit.saleDate.startsWith(year)) : pool;
  const ranked = [...(yearHits.length ? yearHits : pool)].sort((a, b) => (b.saleDate || "").localeCompare(a.saleDate || ""));
  return ranked[0] ?? null;
}

function CatalogPaywallCard({
  name,
  sire,
  dam,
  year,
  horseId,
  signedIn,
  from,
}: {
  name: string;
  sire: string;
  dam: string;
  year: string;
  horseId: string;
  signedIn: boolean;
  from: string;
}) {
  const [hit, setHit] = useState<CatalogSearchHit | null>(null);
  const [looking, setLooking] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLooking(true);
    void (async () => {
      let confirmed: CatalogSearchHit | null = null;
      if (horseId) {
        try {
          const body = await api.get<unknown>(`/api/community/horses/${encodeURIComponent(horseId)}`, { signal: controller.signal });
          const horse = body && typeof body === "object" ? (body as { horse?: Record<string, unknown> }).horse : null;
          const catalog = horse?.catalog && typeof horse.catalog === "object" ? horse.catalog as Record<string, unknown> : null;
          const sale = typeof catalog?.sale === "string" ? catalog.sale : "";
          const hip = catalog?.hip != null ? String(catalog.hip) : "";
          if (sale || hip) {
            confirmed = {
              catalogPageId: "",
              horseId,
              displayName: name,
              hip: hip || "—",
              sale,
              saleDate: "",
              sire,
              dam,
              matchReason: "name",
              source: "stayblz",
              identity: "exact",
            };
          }
        } catch {
          /* The search match below is the fallback when the horse page is not readable. */
        }
      }
      await followCatalogSearch({ name, sire, dam, year }, controller.signal, (found) => {
        if (controller.signal.aborted) return;
        if (found.resolveStatus === "pending") return;
        const searched = confirmedPaywallHit(found.results, year);
        if (confirmed && searched && confirmed.hip !== "—" && searched.hip === confirmed.hip) setHit({ ...searched, sale: confirmed.sale || searched.sale, hip: confirmed.hip });
        else setHit(confirmed ?? searched);
        setLooking(false);
      });
    })().catch(() => {
      if (!controller.signal.aborted) setLooking(false);
    });
    return () => controller.abort();
  }, [name, sire, dam, year, horseId]);

  const sale = hit?.sale || "";
  const hip = hit?.hip && hit.hip !== "—" ? hit.hip : "";
  const price = dollars(hit?.priceCents ?? null, hit?.currency);
  const unlockTo = hit ? catalogHitPath(hit, from) : "";
  const here = `/auction/catalog/built?${new URLSearchParams({ name, sire, dam, year, from }).toString()}`;

  return (
    <section className="sc-lookup gx-glass" aria-labelledby="sc-paywall-title">
      <p className="sc-kicker">Sale catalog</p>
      <h1 id="sc-paywall-title">{name || "Catalog page"}</h1>
      {sale ? <p>{sale}</p> : null}
      {hip ? <p><strong>Hip {hip}</strong></p> : null}
      <p>This page includes the catalog pedigree, race record, sale history, and the sale notes for this hip.</p>
      {looking ? <p role="status">Checking the unlock price…</p> : null}
      {price ? <p>Unlock this catalog page · {price}</p> : <p>You're only charged if the page is found.</p>}
      {!signedIn ? (
        <Link className="sc-tap" to="/login" state={{ destination: here }}>
          Sign in
        </Link>
      ) : unlockTo.startsWith("/auction/catalog/hip/") ? (
        <Link className="sc-tap" to={unlockTo}>
          Unlock{price ? ` · ${price}` : ""}
        </Link>
      ) : (
        <Link className="sc-tap" to="/auction/catalog/built">
          Find this catalog page
        </Link>
      )}
    </section>
  );
}
