import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { catalogBuiltPath } from "./CatalogEntry";
import { api } from "../../api";
import type { StayblzBuiltPage, StayblzSource } from "./saleCatalog";
import "./saleCatalog.css";

function when(iso: string): string {
  const date = new Date(iso);
  if (!iso || Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function horse(built: StayblzBuiltPage, role: string): string {
  return built.bracket.find((row) => row.role === role)?.name ?? "";
}

function horseYear(built: StayblzBuiltPage, role: string): string {
  return built.bracket.find((row) => row.role === role)?.year ?? "";
}

function stackName(name: string, href?: string) {
  if (!name) return null;
  return href ? <Link to={href}>{name}</Link> : name;
}

function stackRest(built: StayblzBuiltPage, roles: string[], lead: boolean) {
  const names = roles.map((role) => horse(built, role)).filter(Boolean);
  if (!names.length) return null;
  return `${lead ? " · " : ""}${names.join(" · ")}`;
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
  return value.replace(/--/g, "\u2011\u2011");
}

function LineBody({ line }: { line: { text: string; spans?: { text: string; bold: boolean; italic?: boolean }[] } }) {
  if (!line.spans?.length) return <>{paint(line.text)}</>;
  return line.spans.map((span, index) => {
    const text = paint(span.text);
    const body = span.italic ? <em>{text}</em> : text;
    return span.bold ? <strong key={index}>{body}</strong> : <span key={index}>{body}</span>;
  });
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

export function StayblzCatalogSheet({ built, from = "/" }: { built: StayblzBuiltPage; from?: string }) {
  const found = built.identity === "exact";
  const sale = built.sales[0];
  const hip = sale?.hip ?? "";
  const described = [built.header.color, built.header.sex].filter(Boolean).join(" ");
  const notes: { key: string; source: StayblzSource }[] = [];
  const noteNo = (source: StayblzSource) => {
    const key = sourceKey(source);
    if (!key) return 0;
    let row = notes.find((item) => item.key === key);
    if (!row) {
      row = { key, source };
      notes.push(row);
    }
    return notes.indexOf(row) + 1;
  };
  const mark = (source: StayblzSource) => {
    const n = noteNo(source);
    if (!n) return null;
    return <sup><a href="#catalog-sources">{n}</a></sup>;
  };
  const profile = built.profiles ?? {};
  return (
    <article className="sc-built">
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
          {!found && <p className="sc-suggest-flag">Suggested match · Not verified</p>}
          {built.note ? <p>{built.note}</p> : null}
          {!built.header.printed?.length && described ? <p className="sc-built-id">{described}{built.header.foaled ? ` · foaled ${built.header.foaled}` : ""}</p> : null}
          {built.bracket.length > 0 && (
            <>
              <div className="sc-stack" aria-label="Three-generation pedigree">
                <p className="sc-ped-subject">
                  <strong>{built.header.name || built.title}</strong>
                  {built.header.registration ? <span className="sc-reg">{built.header.registration}</span> : null}
                  {(built.header.printed ?? []).map((line) => <span key={line}>{line}</span>)}
                </p>
                <p>{stackName(horse(built, "sire"), profile.sire)}{stackRest(built, ["ss", "sss", "ssd"], !!horse(built, "sire"))}</p>
                <p>{stackRest(built, ["sd", "sds", "sdd"], false)}</p>
                <p>{stackName(horse(built, "dam"), profile.dam)}{horseYear(built, "dam") ? ` (${horseYear(built, "dam")})` : ""}{stackRest(built, ["ds", "dss", "dsd"], !!horse(built, "dam"))}</p>
                <p>{stackRest(built, ["dd", "dds", "ddd"], false)}</p>
              </div>
              <div className="sc-ped-scroll">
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
          {built.sections.map((section) => {
            const lines = section.lines?.length ? section.lines : [{ text: section.text, caps: false, kind: "lead" as const }];
            const body = section.missing
              ? <p className="sc-missing">{section.missing}</p>
              : lines.map((line, index) => (
                <p key={`${section.id}-${index}`} className={line.kind === "entry" ? "sc-foal" : line.kind === "footer" ? "sc-footline" : "sc-hang"}>
                  <LineBody line={line} />
                  {section.id === "sire" && index === lines.length - 1 ? mark(section.source) : null}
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
          })}
          <section id="catalog-sources" className="sc-sources">
            <h2>Sources</h2>
            <ol>
              {notes.map((row) => (
                <li key={row.key}>
                  {row.source.sourceUrl ? <a href={row.source.sourceUrl}>{row.source.citation || row.source.from}</a> : (row.source.citation || row.source.from)}
                  {row.source.fetchedAt ? ` · fetched ${when(row.source.fetchedAt)}` : ""}
                </li>
              ))}
            </ol>
            {built.identity === "suggested" && built.sectionSources.length > 0 && (
              <ul>
                {built.sectionSources.map((row) => (
                  <li key={row.section}>{row.section}: {row.relative}</li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
      {built.sales.length > 0 && (
        <section className="sc-built-sales gx-glass" aria-labelledby="built-sales">
          <h2 id="built-sales">Sales history</h2>
          {built.sales.map((row) => (
            <p key={`${row.hip}-${row.sourceUrl}`}>
              <Link to={catalogBuiltPath({ name: built.title, sire: horse(built, "sire"), dam: horse(built, "dam"), year: built.header.foaled }, from)}>{row.sale || "Sale"}</Link>
              {" · "}{[row.hip ? `Hip ${row.hip}` : "", row.date, row.price, row.buyer].filter(Boolean).join(" · ")}
            </p>
          ))}
        </section>
      )}
    </article>
  );
}

export default function StayblzCatalogRoute() {
  const location = useLocation();
  const [params] = useSearchParams();
  const from = params.get("from") || "/";
  const seeded = (location.state as { built?: StayblzBuiltPage } | null)?.built;
  const [built, setBuilt] = useState<StayblzBuiltPage | null>(seeded ?? null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (seeded) return;
    const name = params.get("name") || "";
    if (name.length < 2) {
      setMissing(true);
      return;
    }
    const query = new URLSearchParams({ name });
    for (const key of ["sire", "dam", "year"] as const) {
      const value = params.get(key);
      if (value) query.set(key, value);
    }
    const controller = new AbortController();
    api.get<{ built?: StayblzBuiltPage }>(`/api/catalog/built?${query}`, { signal: controller.signal })
      .then((body) => {
        if (body.built?.title) setBuilt(body.built);
        else setMissing(true);
      })
      .catch(() => setMissing(true));
    return () => controller.abort();
  }, [params, seeded]);
  return (
    <div className="sc-page sc-built-page">
      {built ? <StayblzCatalogSheet built={built} from={from} /> : <p>{missing ? "That catalog page isn't on file." : "Loading sale catalog…"}</p>}
    </div>
  );
}
