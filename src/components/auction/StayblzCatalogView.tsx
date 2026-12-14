import { useLocation } from "react-router-dom";
import type { StayblzBuiltPage, StayblzSource } from "./saleCatalog";
import "./saleCatalog.css";

function when(iso: string): string {
  const date = new Date(iso);
  if (!iso || Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function SourceMark({ source }: { source: StayblzSource }) {
  if (!source.sourceUrl) return null;
  const fetched = when(source.fetchedAt);
  return (
    <a className="sc-source-mark" href={source.sourceUrl} target="_blank" rel="noreferrer">
      Source{source.from ? ` · ${source.from}` : ""}{fetched ? ` · ${fetched}` : ""}
    </a>
  );
}

export function StayblzCatalogSheet({ built }: { built: StayblzBuiltPage }) {
  const found = built.identity === "exact";
  const sire = built.bracket.find((row) => row.role === "sire");
  const dam = built.bracket.find((row) => row.role === "dam");
  const sireSide = built.bracket.filter((row) => row.role.startsWith("sire-"));
  const damSide = built.bracket.filter((row) => row.role.startsWith("dam-"));
  const header = [built.header.color, built.header.sex].filter(Boolean).join(" ");
  const foaled = [built.header.foaled ? `Foaled ${built.header.foaled}` : "", built.header.state].filter(Boolean).join(" · ");
  return (
    <article className="sc-built">
      <header className="sc-built-head gx-glass">
        <p className="sc-word">STAYBLZ<span className="sc-dot">.</span></p>
        <p className="sc-suggest-flag">{found ? "Found" : "Suggested match · Not verified"}</p>
        <h1>{built.title}</h1>
        {header ? <p>{header}</p> : null}
        {foaled ? <p>{foaled}</p> : null}
        {built.note ? <p className="sc-find-note">{built.note}</p> : null}
        <SourceMark source={built.header.source} />
      </header>
      {built.bracket.length > 0 && (
        <section className="sc-built-bracket gx-glass" aria-label="Three-generation pedigree">
          <h2>Pedigree</h2>
          <p className="sc-bracket-subject">{built.header.name || built.title}</p>
          <div className="sc-bracket-cols">
            <div>
              <p className="sc-bracket-root">{sire?.name || "Sire"}</p>
              {sireSide.map((row) => <p key={row.role}>{row.name}</p>)}
            </div>
            <div>
              <p className="sc-bracket-root">{dam?.name || "Dam"}</p>
              {damSide.map((row) => <p key={row.role}>{row.name}</p>)}
            </div>
          </div>
        </section>
      )}
      {built.sections.map((section) => (
        <section key={section.id} className="sc-built-section gx-glass" aria-labelledby={`built-${section.id}`}>
          <h2 id={`built-${section.id}`}>{section.label}</h2>
          <p>{section.text}</p>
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
            <SourceMark source={{ sourceUrl: built.sales[0].sourceUrl, fetchedAt: built.sales[0].fetchedAt, from: built.sales[0].sale }} />
          ) : null}
        </section>
      )}
      {built.identity === "suggested" && built.sectionSources.length > 0 && (
        <section className="sc-built-from gx-glass" aria-labelledby="built-from">
          <h2 id="built-from">Where each section came from</h2>
          <ul>
            {built.sectionSources.map((row) => (
              <li key={`${row.section}-${row.relative}`}>{row.section}: {row.relative}</li>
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
