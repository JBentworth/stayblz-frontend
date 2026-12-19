import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth";
import AiLaunch from "../../ai/AiLaunch";
import { horseName, resultPhrase, textOf } from "./format";
import { CatalogEntry } from "./CatalogEntry";
import { pickFromHip, readLightPicks, writeLightPicks, type LightPick } from "./lightShortlist";
import { ResultBadge } from "./parts";
import type { SaleHip } from "./types";
import "./shortlist.css";

type SortKey = "hip" | "sire" | "price";

function pedigree(row: { sire?: string | null; dam?: string | null; damsire?: string | null }) {
  const sire = textOf(row.sire);
  const dam = textOf(row.dam);
  const damsire = textOf(row.damsire);
  const line = [sire, dam].filter(Boolean).join(" × ");
  return damsire ? `${line || "Parentage not on file"} o/o ${damsire}` : line;
}

function asPickView(pick: LightPick): SaleHip {
  return {
    id: pick.id,
    hip: pick.hip,
    horse_name: pick.horseName,
    color: pick.color,
    foaling_year: pick.year ? Number(pick.year) : null,
    sire: pick.sire,
    dam: pick.dam,
    damsire: pick.damsire,
    consignor: pick.consignor,
    session: pick.session,
    barn: pick.barn,
    catalog_url: pick.catalogUrl,
    status: pick.status,
    price: pick.price,
  };
}

export function LightCatalog({
  saleId,
  hips,
  catalogUrl,
  listedCount,
  searching,
  onUpgrade,
  onPicksChange,
}: {
  saleId: string;
  hips: SaleHip[];
  catalogUrl?: string | null;
  listedCount?: number | null;
  searching?: boolean;
  onUpgrade: () => void;
  onPicksChange?: (ids: string[]) => void;
}) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [picks, setPicks] = useState<LightPick[]>([]);
  const [onlyStars, setOnlyStars] = useState(false);
  const [sex, setSex] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState<SortKey>("hip");
  const [open, setOpen] = useState<SaleHip | null>(null);

  useEffect(() => {
    const next = readLightPicks(saleId, userId);
    setPicks(next);
    onPicksChange?.(next.map((row) => row.id));
    setOnlyStars(false);
    setSex("");
    setStatus("");
  }, [saleId, userId, onPicksChange]);

  function toggle(hip: SaleHip) {
    const next = picks.some((row) => row.id === hip.id) ? picks.filter((row) => row.id !== hip.id) : [...picks, pickFromHip(hip)];
    setPicks(next);
    writeLightPicks(saleId, userId, next);
    onPicksChange?.(next.map((row) => row.id));
  }

  const sexes = useMemo(() => [...new Set(hips.map((hip) => textOf(hip.sex)).filter(Boolean))], [hips]);
  const statuses = useMemo(() => [...new Set(hips.map((hip) => textOf(hip.status)).filter(Boolean))], [hips]);
  const starred = new Set(picks.map((row) => row.id));
  const live = new Map(hips.map((hip) => [hip.id, hip]));
  const source = (onlyStars ? picks.map(asPickView) : hips).map((hip) => {
    const fresh = live.get(hip.id);
    return fresh ? { ...hip, sex: fresh.sex, color: fresh.color || hip.color, foaling_year: fresh.foaling_year ?? hip.foaling_year } : hip;
  });
  const shown = [...source]
    .filter((hip) => !sex || textOf(hip.sex).toLowerCase() === sex.toLowerCase())
    .filter((hip) => !status || textOf(hip.status).toLowerCase() === status.toLowerCase())
    .sort((a, b) => {
      if (sort === "sire") return textOf(a.sire).localeCompare(textOf(b.sire));
      if (sort === "price") return (b.price ?? -1) - (a.price ?? -1);
      return textOf(a.hip).localeCompare(textOf(b.hip), undefined, { numeric: true });
    });
  const pdf = catalogUrl && /\.pdf($|\?)/i.test(catalogUrl) ? catalogUrl : "";

  return (
    <section className="lc" aria-label="Light Sale-Day Shortlist">
      <div className="lc-layout">
        <div className="lc-main">
          <p className="sl-kicker">Light Sale-Day Shortlist</p>
          <div className="sl-pills" aria-label="Catalog filters">
            <button type="button" className={!onlyStars && !sex && !status ? "is-on" : undefined} onClick={() => { setOnlyStars(false); setSex(""); setStatus(""); }}>All hips</button>
            <button type="button" className={onlyStars ? "is-on" : undefined} onClick={() => setOnlyStars((value) => !value)}>Light Shortlist ({picks.length})</button>
            {sexes.map((item) => (
              <button key={item} type="button" className={sex === item ? "is-on" : undefined} onClick={() => setSex(sex === item ? "" : item)}>{item}</button>
            ))}
            {statuses.map((item) => (
              <button key={item} type="button" className={status === item ? "is-on" : undefined} onClick={() => setStatus(status === item ? "" : item)}>{item}</button>
            ))}
          </div>
          <div className="sl-pills" aria-label="Sort">
            <button type="button" className={sort === "hip" ? "is-on" : undefined} onClick={() => setSort("hip")}>Hip #</button>
            <button type="button" className={sort === "sire" ? "is-on" : undefined} onClick={() => setSort("sire")}>Sire</button>
            <button type="button" className={sort === "price" ? "is-on" : undefined} onClick={() => setSort("price")}>Hammer Price</button>
          </div>
          {shown.length === 0 && onlyStars && <p className="auc-empty">Star a hip to keep it on your light shortlist for this sale.</p>}
          {shown.length === 0 && !onlyStars && hips.length > 0 && <p className="auc-empty">Nothing in this page of the catalog matches that filter. Clear the sex or status chip to see the hips on this page.</p>}
          {shown.length === 0 && !onlyStars && hips.length === 0 && searching && (
            <p className="auc-empty">No hip on this sale matches that search. Try the hip number, horse, sire, dam, or consignor. Sample horses are not shown.</p>
          )}
          {shown.length === 0 && !onlyStars && hips.length === 0 && !searching && (
            <p className="auc-empty">
              {listedCount && listedCount > 0
                ? `This sale lists ${listedCount.toLocaleString("en-US")} horses. The hip rows are not on Stayblz yet, so this catalog stays empty until those hips are published.`
                : "No hip rows are published for this sale yet. Sample horses are not shown."}
            </p>
          )}
          {shown.length > 0 && (
            <div className="auc-table-wrap">
              <table className="auc-table lc-table">
                <caption className="auc-sr">Light shortlist hips</caption>
                <thead>
                  <tr>
                    <th scope="col">Save</th>
                    <th scope="col">Hip</th>
                    <th scope="col">Horse / Foal</th>
                    <th scope="col">Sire × Dam</th>
                    <th scope="col">Consignor</th>
                    <th scope="col">Session / Day</th>
                    <th scope="col">Catalog Page</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((hip) => {
                    const name = horseName(hip.horse_name);
                    const on = starred.has(hip.id);
                    return (
                      <tr key={hip.id}>
                        <td>
                          <button type="button" className="lc-star" aria-pressed={on} onClick={() => toggle(hip)}>{on ? "Starred" : "Star"}</button>
                        </td>
                        <td>
                          <button type="button" className="lc-open" onClick={() => setOpen(hip)}>Hip {textOf(hip.hip) || "—"}</button>
                        </td>
                        <td>
                          <button type="button" className="lc-name" onClick={() => setOpen(hip)}>{name}</button>
                          <small>{[textOf(hip.sex), textOf(hip.color), hip.foaling_year ? String(hip.foaling_year) : ""].filter(Boolean).join(" · ")}</small>
                        </td>
                        <td>{pedigree(hip) || "—"}</td>
                        <td>{textOf(hip.consignor) || "—"}{textOf(hip.barn) ? ` · Barn ${textOf(hip.barn)}` : ""}</td>
                        <td>{textOf(hip.session) || "—"}</td>
                        <td>
                          <button type="button" className="lc-name" onClick={() => setOpen(hip)}>View in Stayblz</button>
                          <CatalogEntry
                            show={hip.catalog}
                            horse={{ name: textOf(hip.horse_name) || "Hip", sire: textOf(hip.sire), dam: textOf(hip.dam), year: hip.foaling_year }}
                            from={`/auctions/${saleId}`}
                            label={`Hip ${textOf(hip.hip) || "—"}`}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {!hips.length && pdf && (
            <div className="lc-pdf gx-glass">
              <p className="sl-kicker">Sale catalog</p>
              <p>This sale published one catalog file. The hips are not broken out on Stayblz yet.</p>
              <iframe title="Sale catalog" src={pdf} />
              <a className="lc-out" href={pdf} target="_blank" rel="noreferrer">Open original PDF</a>
            </div>
          )}
        </div>
        <aside className="lc-upgrade gx-glass">
          <p className="sl-kicker">Free on this page</p>
          <ul>
            <li>Look up hip, horse, sire, dam, and consignor</li>
            <li>Star hips into a light shortlist for this sale</li>
            <li>Open the catalog page when the sale published one</li>
          </ul>
          <p className="sl-kicker">Full workbook · $49</p>
          <ul>
            <li>Multi-tab .xlsx you can print or take to the ring</li>
            <li>Session and hip order for the barns</li>
            <li>Max bid and hammer columns</li>
            <li>Pedigree from the catalog. A performance line is filled in only when the catalog printed one.</li>
          </ul>
          {user ? (
            <button type="button" className="btn btn-primary" onClick={onUpgrade}>Build Full Shortlist ($49)</button>
          ) : (
            <Link className="btn btn-primary" to="/login" state={{ destination: `/auctions/${encodeURIComponent(saleId)}` }}>Build Full Shortlist ($49)</Link>
          )}
        </aside>
      </div>
      {open && (
        <div className="sl-backdrop" onMouseDown={() => setOpen(null)}>
          <div className="sl-dialog gx-glass" role="dialog" aria-modal="true" aria-labelledby="lc-hip-title" onMouseDown={(event) => event.stopPropagation()}>
            <p className="sl-kicker">Hip {textOf(open.hip) || "—"}</p>
            <h2 id="lc-hip-title">{horseName(open.horse_name)}</h2>
            <p>{[textOf(open.sex), textOf(open.color), open.foaling_year ? String(open.foaling_year) : ""].filter(Boolean).join(" · ") || "Age and sex are not on file."}</p>
            <p>{pedigree(open) || "Parentage is not on this catalog row."}</p>
            <p>{textOf(open.consignor) || "Consignor not on file"}{textOf(open.session) ? ` · ${textOf(open.session)}` : ""}{textOf(open.barn) ? ` · Barn ${textOf(open.barn)}` : ""}</p>
            {textOf(open.status) ? <ResultBadge status={open.status} price={open.price} currency={open.currency} buyer={open.buyer} /> : <p>{resultPhrase(open.status) || "No sale result is on file."}</p>}
            {open.catalog_url && <iframe title="Catalog page" src={open.catalog_url} className="lc-frame" />}
            {open.catalog_url && (
              <a className="lc-out" href={open.catalog_url} target="_blank" rel="noreferrer">Open original PDF</a>
            )}
            <button type="button" className="lc-star" aria-pressed={starred.has(open.id)} onClick={() => toggle(open)}>{starred.has(open.id) ? "Starred" : "Star"}</button>
            <AiLaunch
              tool="sale-hip"
              label="Analyze Hip with AI"
              prefill={{
                hip: textOf(open.hip),
                horse: horseName(open.horse_name),
                sire: textOf(open.sire),
                dam: textOf(open.dam),
                consignor: textOf(open.consignor),
                year: open.foaling_year ? String(open.foaling_year) : "",
                sex: textOf(open.sex),
                source: "sale-catalog",
              }}
            />
            <button type="button" className="btn btn-quiet" onClick={() => setOpen(null)}>Close</button>
          </div>
        </div>
      )}
    </section>
  );
}
