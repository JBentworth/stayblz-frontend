import { fmtDate } from "../appTime";
import { catalogFigure, pedigreeHasNames, type CatalogAncestor, type HorseCatalogPage } from "./model";

function generatedLabel(value: string): string {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return fmtDate(value) || value;
}

function PedCell({ horse, label }: { horse: CatalogAncestor; label: string }) {
  return (
    <div className={`hcp-ped-cell${horse.name ? "" : " is-empty"}`}>
      <span className="hcp-ped-kicker">{label}</span>
      {horse.name ? (
        <>
          <strong>{horse.name}</strong>
          {(horse.year || horse.sex || horse.color) && (
            <small>{[horse.year, horse.color, horse.sex].filter(Boolean).join(" · ")}</small>
          )}
        </>
      ) : (
        <span className="hcp-blank" aria-hidden="true" />
      )}
    </div>
  );
}

export default function HorseCatalogPageSheet({ page }: { page: HorseCatalogPage }) {
  const facts = [
    page.foalingYear && `Foaled ${page.foalingYear}`,
    page.color,
    page.sex,
    page.bred && `Bred in ${page.bred}`,
  ].filter(Boolean);
  const connections = [page.breeder && `Breeder ${page.breeder}`, page.owner && `Owner ${page.owner}`].filter(Boolean);
  const generated = generatedLabel(page.generatedAt);
  const ped = page.pedigree;

  return (
    <article className="hcp-sheet" aria-label={`${page.name || "Horse"} sales catalog pedigree`}>
      <header className="hcp-mast">
        <p className="hcp-brand">Stayblz Sales Catalog</p>
        {generated ? <p className="hcp-generated">Generated {generated}</p> : null}
      </header>
      <h1 className="hcp-name">{page.name || "Unnamed horse"}</h1>
      {facts.length > 0 ? <p className="hcp-facts">{facts.join(" · ")}</p> : <p className="hcp-pending">Foaling year, color, and sex are not on file yet.</p>}
      {connections.length > 0 ? <p className="hcp-connect">{connections.join(" · ")}</p> : null}

      <section className="hcp-block" aria-labelledby="hcp-pedigree">
        <h2 id="hcp-pedigree">Pedigree</h2>
        {pedigreeHasNames(ped) ? (
          <div className="hcp-ped" role="table" aria-label="Four-generation pedigree">
            <div className="hcp-ped-span is-sire">
              <PedCell horse={ped.sire} label="Sire" />
            </div>
            <div className="hcp-ped-span is-ss">
              <PedCell horse={ped.ss} label="Sire's sire" />
            </div>
            <PedCell horse={ped.sss} label="Sire's sire's sire" />
            <PedCell horse={ped.ssd} label="Sire's sire's dam" />
            <div className="hcp-ped-span is-sd">
              <PedCell horse={ped.sd} label="Sire's dam" />
            </div>
            <PedCell horse={ped.sds} label="Sire's dam's sire" />
            <PedCell horse={ped.sdd} label="Sire's dam's dam" />
            <div className="hcp-ped-span is-dam">
              <PedCell horse={ped.dam} label="Dam" />
            </div>
            <div className="hcp-ped-span is-ds">
              <PedCell horse={ped.ds} label="Dam's sire" />
            </div>
            <PedCell horse={ped.dss} label="Dam's sire's sire" />
            <PedCell horse={ped.dsd} label="Dam's sire's dam" />
            <div className="hcp-ped-span is-dd">
              <PedCell horse={ped.dd} label="Dam's dam" />
            </div>
            <PedCell horse={ped.dds} label="Dam's dam's sire" />
            <PedCell horse={ped.ddd} label="Dam's dam's dam" />
          </div>
        ) : (
          <p className="hcp-pending">Pedigree names are not on file yet.</p>
        )}
      </section>

      <section className="hcp-block" aria-labelledby="hcp-record">
        <h2 id="hcp-record">Race Record</h2>
        {page.raceRecord ? (
          <table className="hcp-table">
            <thead>
              <tr>
                <th scope="col">Starts</th>
                <th scope="col">Wins</th>
                <th scope="col">2nds</th>
                <th scope="col">3rds</th>
                <th scope="col">Earnings</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{catalogFigure(page.raceRecord.starts)}</td>
                <td>{catalogFigure(page.raceRecord.wins)}</td>
                <td>{catalogFigure(page.raceRecord.seconds)}</td>
                <td>{catalogFigure(page.raceRecord.thirds)}</td>
                <td>{page.raceRecord.earnings || "—"}</td>
              </tr>
            </tbody>
          </table>
        ) : (
          <p className="hcp-pending">Race record and earnings are not on file yet.</p>
        )}
      </section>

      <section className="hcp-block" aria-labelledby="hcp-sire">
        <h2 id="hcp-sire">Sire Summary</h2>
        {page.sireSummary ? <p className="hcp-copy">{page.sireSummary}</p> : <p className="hcp-pending">Sire summary is not on file yet.</p>}
      </section>

      <section className="hcp-block" aria-labelledby="hcp-dam">
        <h2 id="hcp-dam">1st Dam{page.firstDamName ? ` — ${page.firstDamName}` : ""}</h2>
        {page.produce.length > 0 ? (
          <ul className="hcp-produce">
            {page.produce.map((foal) => (
              <li key={`${foal.name}-${foal.year}-${foal.sire}`}>
                <strong>{foal.name}</strong>
                <span>{[foal.year, foal.sex, foal.sire && `by ${foal.sire}`].filter(Boolean).join(" · ")}</span>
                {(foal.record || foal.earnings || foal.note) && (
                  <span>{[foal.record, foal.earnings, foal.note].filter(Boolean).join(" · ")}</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="hcp-pending">1st dam produce is not on file yet.</p>
        )}
      </section>

      <section className="hcp-block" aria-labelledby="hcp-sales">
        <h2 id="hcp-sales">Auction / Sales History</h2>
        {page.sales.length > 0 ? (
          <table className="hcp-table hcp-sales">
            <thead>
              <tr>
                <th scope="col">Sale</th>
                <th scope="col">Hip</th>
                <th scope="col">Date</th>
                <th scope="col">Price</th>
                <th scope="col">Buyer</th>
              </tr>
            </thead>
            <tbody>
              {page.sales.map((row, index) => (
                <tr key={`${row.sale}-${row.hip}-${index}`}>
                  <td>{row.sale || "—"}</td>
                  <td>{row.hip || "—"}</td>
                  <td>{row.date || "—"}</td>
                  <td>{row.rna ? "RNA" : row.price || row.status || "—"}</td>
                  <td>{row.buyer || (row.rna ? "RNA" : "—")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="hcp-pending">Auction and sales history is not on file yet.</p>
        )}
      </section>
    </article>
  );
}
