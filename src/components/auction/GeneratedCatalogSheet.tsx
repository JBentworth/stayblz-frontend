import { catalogPageLabel, type GeneratedCatalogPage } from "../../horses/generatedCatalog";
import Brand from "../Brand";
import "./saleCatalog.css";

function roleName(page: GeneratedCatalogPage, ...roles: string[]): string {
  for (const role of roles) {
    const name = page.bracket.find((row) => row.role === role)?.name ?? "";
    if (name) return name;
  }
  return "";
}

function roleYear(page: GeneratedCatalogPage, ...roles: string[]): string {
  for (const role of roles) {
    const year = page.bracket.find((row) => row.role === role)?.year ?? "";
    if (year) return year;
  }
  return "";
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

function Cell({ name, year, row, col }: { name: string; year?: string; row: string; col: number }) {
  return (
    <div className="sc-cell" style={{ gridRow: row, gridColumn: col }}>
      <span>{name}</span>
      {year ? <span className="sc-cell-year">({year})</span> : null}
    </div>
  );
}

function LineBody({ spans }: { spans: GeneratedCatalogPage["sections"][number]["lines"][number]["spans"] }) {
  return (
    <>
      {spans.map((span, index) => {
        const body = span.italic ? <em>{span.text}</em> : span.text;
        if (span.bold) return <strong key={index} className="sc-black" data-bold="true">{body}</strong>;
        return <span key={index} className="sc-roman" data-bold="false">{body}</span>;
      })}
    </>
  );
}

/** Printed sale-book catalog page. Bold stays only where the book is bold. */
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
        <div className="sc-paper" data-catalog-paper="true">
          <header className="sc-id">
            <p className="sc-sheet-mark">
              <Brand />
              <span className="sc-word">STAYBLZ<span className="sc-dot">.</span></span>
            </p>
            {page.header.barn ? <p className="sc-barn" data-catalog-line="">{`Barn ${page.header.barn}`}</p> : <p className="sc-barn" />}
            {hip ? (
              <p className="sc-hipno">
                <span>Hip No.</span>
                <strong data-catalog-line="">{hip}</strong>
              </p>
            ) : null}
            <p className="sc-consignor" data-catalog-line="">{page.header.consignor ? `Consigned by ${page.header.consignor.replace(/^Consigned by\s+/i, "")}` : ""}</p>
            <div className="sc-title">
              <h1 data-catalog-line="">{page.header.name || page.identity.name}</h1>
            </div>
          </header>
          {page.header.printed.length ? <p className="sc-built-id" data-catalog-line="">{page.header.printed.join(" ")}</p> : null}
          {pedigreeNamed ? (
            <div className="sc-ped-scroll">
              <p className="sc-ped-cue">Swipe sideways for the rest of the pedigree</p>
              <div className="sc-ped" role="group" aria-label="Four-generation pedigree">
                <div className="sc-subject">
                  <strong>{page.header.name || page.identity.name}</strong>
                  {page.header.color || page.header.sex ? <span>{[page.header.color, page.header.sex].filter(Boolean).join(" ")}</span> : null}
                </div>
                <Brace row="1 / span 8" col={2} />
                <Cell name={roleName(page, "sire") || page.identity.sire} row="1 / span 4" col={3} />
                <Cell name={roleName(page, "dam") || page.identity.dam} year={roleYear(page, "dam")} row="5 / span 4" col={3} />
                <Brace row="1 / span 4" col={4} />
                <Brace row="5 / span 4" col={4} />
                <Cell name={roleName(page, "ss", "sireSire")} row="1 / span 2" col={5} />
                <Cell name={roleName(page, "sd", "sireDam")} row="3 / span 2" col={5} />
                <Cell name={roleName(page, "ds", "damSire")} row="5 / span 2" col={5} />
                <Cell name={roleName(page, "dd", "damDam")} row="7 / span 2" col={5} />
                <Brace row="1 / span 2" col={6} />
                <Brace row="3 / span 2" col={6} />
                <Brace row="5 / span 2" col={6} />
                <Brace row="7 / span 2" col={6} />
                <Cell name={roleName(page, "sss", "sireSireSire")} row="1" col={7} />
                <Cell name={roleName(page, "ssd", "sireSireDam")} row="2" col={7} />
                <Cell name={roleName(page, "sds", "sireDamSire")} row="3" col={7} />
                <Cell name={roleName(page, "sdd", "sireDamDam")} row="4" col={7} />
                <Cell name={roleName(page, "dss", "damSireSire")} row="5" col={7} />
                <Cell name={roleName(page, "dsd", "damSireDam")} row="6" col={7} />
                <Cell name={roleName(page, "dds", "damDamSire")} row="7" col={7} />
                <Cell name={roleName(page, "ddd", "damDamDam")} row="8" col={7} />
              </div>
            </div>
          ) : null}
          {page.sections.map((section) => {
            const body = section.lines.map((line, index) => (
              <p
                key={`${section.id}-${index}`}
                className={line.kind === "entry" || line.indent > 0 ? "sc-foal" : line.kind === "footer" ? "sc-footline" : "sc-hang"}
                data-indent={line.indent || undefined}
                data-catalog-line=""
              >
                <LineBody spans={line.spans} />
              </p>
            ));
            if (section.id === "footer") return <div key={section.id} className="sc-footlines">{body}</div>;
            return (
              <section key={section.id} className="sc-built-block sc-plain">
                {section.label ? <h2 data-catalog-line="">{section.label}</h2> : null}
                {body}
              </section>
            );
          })}
        </div>
      </div>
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
    </article>
  );
}
