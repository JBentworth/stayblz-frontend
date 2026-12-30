import { catalogPageLabel, type GeneratedCatalogPage } from "../../horses/generatedCatalog";
import Brand from "../Brand";
import "./saleCatalog.css";

function roleName(page: GeneratedCatalogPage, role: string): string {
  return page.bracket.find((row) => row.role === role)?.name ?? "";
}

function LineBody({ spans, forceBold = false }: { spans: GeneratedCatalogPage["sections"][number]["lines"][number]["spans"]; forceBold?: boolean }) {
  return (
    <>
      {spans.map((span, index) => {
        const body = span.italic ? <em>{span.text}</em> : span.text;
        if (span.bold || forceBold) return <strong key={index} className="sc-black" data-bold="true">{body}</strong>;
        return <span key={index} className="sc-roman" data-bold="false">{body}</span>;
      })}
    </>
  );
}

/** Printed sale-book catalog page. Bold stays only where the book is bold, except the sire paragraph. */
export default function GeneratedCatalogSheet({
  page,
  example = false,
}: {
  page: GeneratedCatalogPage;
  example?: boolean;
}) {
  const hip = page.header.hip;
  const sources = [...new Map(page.sections.flatMap((section) => section.lines.map((line) => [line.source.url || line.source.label, line.source] as const)).filter(([key]) => key)).values()];
  const pedigreeNamed = page.bracket.some((row) => row.name.trim());
  return (
    <article className="sc-built" data-kind={page.kind}>
      {example ? <p className="sc-example-note" role="note">Example data</p> : null}
      <p className="sc-kicker">{catalogPageLabel(page.kind)}</p>
      {page.kind === "official_recreation" && page.officialUrl ? (
        <p className="sc-source-link">
          <a href={page.officialUrl} target="_blank" rel="noreferrer">Official catalog PDF</a>
        </p>
      ) : null}
      <div className="sc-frame gx-glass">
        <div className="sc-paper">
          <header className="sc-id">
            <p className="sc-sheet-mark">
              <Brand />
              <span className="sc-word">STAYBLZ<span className="sc-dot">.</span></span>
            </p>
            {page.header.barn ? <p className="sc-barn">Barn {page.header.barn}</p> : <p className="sc-barn" />}
            {hip ? (
              <p className="sc-hipno">
                <span>Hip No.</span>
                <strong>{hip}</strong>
              </p>
            ) : null}
            <p className="sc-consignor">{page.header.consignor ? `Consigned by ${page.header.consignor.replace(/^Consigned by\s+/i, "")}` : ""}</p>
            <div className="sc-title">
              <h1>{page.header.name || page.identity.name}</h1>
            </div>
          </header>
          {page.header.printed.length ? <p className="sc-built-id">{page.header.printed.join(" · ")}</p> : null}
          {pedigreeNamed ? (
            <div className="sc-ped-scroll">
              <p className="sc-ped-cue">Swipe sideways for the rest of the pedigree</p>
              <div className="sc-ped" role="group" aria-label="Pedigree">
                <div className="sc-subject">
                  <strong>{page.header.name || page.identity.name}</strong>
                  {page.header.color || page.header.sex ? <span>{[page.header.color, page.header.sex].filter(Boolean).join(" ")}</span> : null}
                </div>
                <div className="sc-cell" style={{ gridRow: "1 / span 4", gridColumn: 3 }}>{roleName(page, "sire") || page.identity.sire}</div>
                <div className="sc-cell" style={{ gridRow: "5 / span 4", gridColumn: 3 }}>{roleName(page, "dam") || page.identity.dam}</div>
                <div className="sc-cell" style={{ gridRow: "1 / span 2", gridColumn: 5 }}>{roleName(page, "ss") || roleName(page, "sireSire")}</div>
                <div className="sc-cell" style={{ gridRow: "3 / span 2", gridColumn: 5 }}>{roleName(page, "sd") || roleName(page, "sireDam")}</div>
                <div className="sc-cell" style={{ gridRow: "5 / span 2", gridColumn: 5 }}>{roleName(page, "ds") || roleName(page, "damSire")}</div>
                <div className="sc-cell" style={{ gridRow: "7 / span 2", gridColumn: 5 }}>{roleName(page, "dd") || roleName(page, "damDam")}</div>
              </div>
            </div>
          ) : null}
          {page.sections.map((section) => {
            const sire = section.id === "sire";
            const body = section.lines.map((line, index) => (
              <p key={`${section.id}-${index}`} className={line.kind === "entry" || line.indent > 0 ? "sc-foal" : line.kind === "footer" ? "sc-footline" : "sc-hang"}>
                <LineBody spans={line.spans} forceBold={sire} />
              </p>
            ));
            if (section.id === "footer" || section.id === "header") return <div key={section.id} className="sc-footlines">{body}</div>;
            if (sire || section.id === "race" || section.id === "produce") {
              return <div key={section.id} className="sc-built-block sc-plain">{body}</div>;
            }
            return (
              <section key={section.id} className="sc-built-block">
                <h2>{section.label}</h2>
                {body}
              </section>
            );
          })}
          <section className="sc-sources">
            <h2>Sources</h2>
            {sources.length ? (
              <ol>
                {sources.map((source) => (
                  <li key={`${source.label}-${source.url ?? ""}`}>
                    {source.url ? <a className="sc-hit" href={source.url} target="_blank" rel="noreferrer">{source.label || source.url}</a> : source.label}
                  </li>
                ))}
              </ol>
            ) : (
              <p>Sources were stored with this page.</p>
            )}
          </section>
        </div>
      </div>
    </article>
  );
}
