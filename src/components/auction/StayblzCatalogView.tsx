import { useLocation } from "react-router-dom";
import type { StayblzBuiltPage, StayblzSource } from "./saleCatalog";
import "./saleCatalog.css";

function when(iso: string): string {
  const date = new Date(iso);
  if (!iso || Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function SourceMark({ source }: { source: StayblzSource }) {
  const fetched = when(source.fetchedAt);
  const label = source.citation || source.from;
  if (!source.sourceUrl && !label) return null;
  const text = [label, fetched ? `fetched ${fetched}` : ""].filter(Boolean).join(" · ");
  if (!source.sourceUrl) return <p className="sc-source-mark">{text}</p>;
  return (
    <a className="sc-source-mark" href={source.sourceUrl} target="_blank" rel="noreferrer">{text}</a>
  );
}

function horse(built: StayblzBuiltPage, role: string): string {
  return built.bracket.find((row) => row.role === role)?.name ?? "";
}

function Bracket({ built }: { built: StayblzBuiltPage }) {
  const cell = (role: string, column: number, span: string) => (
    <div className="sc-br-cell" style={{ gridColumn: column, gridRow: span }} key={role}>{horse(built, role) || "—"}</div>
  );
  const stack = (root: string, left: string, leftA: string, leftB: string, right: string, rightA: string, rightB: string) => (
    <div className="sc-br-stack-side">
      <p className="sc-br-stack-root">{horse(built, root)}</p>
      <div>
        <p>{horse(built, left)}</p>
        <p className="sc-br-stack-greats">{[horse(built, leftA), horse(built, leftB)].filter(Boolean).join(" · ")}</p>
        <p>{horse(built, right)}</p>
        <p className="sc-br-stack-greats">{[horse(built, rightA), horse(built, rightB)].filter(Boolean).join(" · ")}</p>
      </div>
    </div>
  );
  return (
    <>
    <div className="sc-bracket-stack" aria-label="Three-generation pedigree">
      <p className="sc-br-stack-subject">{built.header.name || built.title}</p>
      {stack("sire", "ss", "sss", "ssd", "sd", "sds", "sdd")}
      {stack("dam", "ds", "dss", "dsd", "dd", "dds", "ddd")}
    </div>
    <div className="sc-bracket-scroll">
      <div className="sc-bracket" role="group" aria-label="Three-generation pedigree">
        <div className="sc-br-subject" style={{ gridColumn: 1, gridRow: "1 / span 8" }}>{built.header.name || built.title}</div>
        {cell("sire", 2, "1 / span 4")}
        {cell("dam", 2, "5 / span 4")}
        {cell("ss", 3, "1 / span 2")}
        {cell("sd", 3, "3 / span 2")}
        {cell("ds", 3, "5 / span 2")}
        {cell("dd", 3, "7 / span 2")}
        {cell("sss", 4, "1 / span 1")}
        {cell("ssd", 4, "2 / span 1")}
        {cell("sds", 4, "3 / span 1")}
        {cell("sdd", 4, "4 / span 1")}
        {cell("dss", 4, "5 / span 1")}
        {cell("dsd", 4, "6 / span 1")}
        {cell("dds", 4, "7 / span 1")}
        {cell("ddd", 4, "8 / span 1")}
      </div>
    </div>
    </>
  );
}

function CatalogLine({ text, caps }: { text: string; caps: boolean }) {
  if (!caps) return <p>{text}</p>;
  const name = text.match(/^(.+?)\s+\([cfghr][.,]/i)?.[1] ?? "";
  if (!name) return <p className="is-caps">{text}</p>;
  return <p><strong className="is-caps">{name}</strong>{text.slice(name.length)}</p>;
}

export function StayblzCatalogSheet({ built }: { built: StayblzBuiltPage }) {
  const found = built.identity === "exact";
  const described = [built.header.color, built.header.sex].filter(Boolean).join(" ");
  const foaled = [built.header.foaled ? `Foaled ${built.header.foaled}` : "", built.header.state].filter(Boolean).join(" · ");
  return (
    <article className="sc-built">
      <header className="sc-built-head gx-glass">
        <p className="sc-word">STAYBLZ<span className="sc-dot">.</span></p>
        <p className="sc-suggest-flag">{found ? "Found" : "Suggested match · Not verified"}</p>
        <h1>{built.title}</h1>
        {described ? <p>{described}</p> : null}
        {foaled ? <p>{foaled}</p> : null}
        {built.note ? <p className="sc-find-note">{built.note}</p> : null}
        <SourceMark source={built.header.source} />
      </header>
      {built.bracket.length > 0 && (
        <section className="sc-built-bracket gx-glass" aria-label="Three-generation pedigree">
          <h2>Pedigree</h2>
          <Bracket built={built} />
        </section>
      )}
      {built.sections.map((section) => (
        <section key={section.id} className="sc-built-section gx-glass" aria-labelledby={`built-${section.id}`}>
          <h2 id={`built-${section.id}`}>{section.label}</h2>
          {section.missing ? <p className="sc-missing">{section.missing}</p> : (section.lines?.length ? section.lines : [{ text: section.text, caps: false }]).map((line) => (
            <CatalogLine key={line.text.slice(0, 48)} text={line.text} caps={!!line.caps} />
          ))}
          <SourceMark source={section.source} />
        </section>
      ))}
      {built.sales.length > 0 && (
        <section className="sc-built-sales gx-glass" aria-labelledby="built-sales">
          <h2 id="built-sales">Sales history</h2>
          {built.sales.map((sale) => (
            <p key={`${sale.hip}-${sale.sourceUrl}`}>
              {[sale.sale, sale.hip ? `Hip ${sale.hip}` : "", sale.date, sale.price, sale.buyer, sale.consignor, sale.inFoalTo ? `In foal to ${sale.inFoalTo}` : ""].filter(Boolean).join(" · ")}
            </p>
          ))}
          {built.sales[0]?.sourceUrl ? (
            <SourceMark source={{ sourceUrl: built.sales[0].sourceUrl, fetchedAt: built.sales[0].fetchedAt, from: built.sales[0].sale, citation: built.header.source.citation }} />
          ) : null}
        </section>
      )}
      {built.identity === "suggested" && built.sectionSources.length > 0 && (
        <section className="sc-built-from gx-glass" aria-labelledby="built-from">
          <h2 id="built-from">Where each section came from</h2>
          <ul>
            {built.sectionSources.map((row) => (
              <li key={row.section}>{row.section}: {row.relative}</li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

export default function StayblzCatalogRoute() {
  const location = useLocation();
  const built = (location.state as { built?: StayblzBuiltPage } | null)?.built;
  if (!built?.title || !Array.isArray(built.sections)) {
    return (
      <div className="sc-page">
        <h1>Sale catalog</h1>
        <p>That catalog page isn't on file.</p>
      </div>
    );
  }
  return (
    <div className="sc-page">
      <StayblzCatalogSheet built={built} />
    </div>
  );
}
