import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useWorkspace } from "../../workspace";
import {
  STATUSES,
  dollars,
  downloadWorkbook,
  shortlistApi,
  type ItemStatus,
  type ShortlistItem,
  type WorkbookDetail,
} from "./shortlistApi";
import "./shortlist.css";

const TIERS = ["Under $15k", "$15k–$30k", "$30k–$50k", "$50k+", "No price on file"];
const TABS = [
  { id: "shortlist", label: "Sale-Day Shortlist" },
  { id: "order", label: "By Session & Hip Order" },
  { id: "price", label: "Price Breakdown & Comps" },
  { id: "sources", label: "Incentives & Sources" },
] as const;

function hipOrder(a: ShortlistItem, b: ShortlistItem) {
  const session = a.sessionLabel.localeCompare(b.sessionLabel, undefined, { numeric: true });
  if (session) return session;
  return a.hipNumber.localeCompare(b.hipNumber, undefined, { numeric: true });
}

export default function WorkbookPage() {
  const { workbookId = "" } = useParams();
  const { active } = useWorkspace();
  const stableId = active?.id;
  const [data, setData] = useState<WorkbookDetail | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("shortlist");
  const [statusFilter, setStatusFilter] = useState("");
  const [tierFilter, setTierFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [sessionFilter, setSessionFilter] = useState("");
  const [adding, setAdding] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    shortlistApi.get(workbookId, stableId).then(setData).catch((reason) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "That workbook didn't load.");
    });
    return () => controller.abort();
  }, [workbookId, stableId]);

  const items = data?.items ?? [];
  const filtered = items.filter((item) => {
    if (statusFilter && item.status !== statusFilter) return false;
    if (tierFilter && (item.estPriceTier || "No price on file") !== tierFilter) return false;
    if (tagFilter && !item.incentiveBadges.includes(tagFilter)) return false;
    return true;
  });
  const ordered = useMemo(() => [...items].sort(hipOrder), [items]);
  const sessions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of ordered) {
      const name = item.sessionLabel || "Session not on file";
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts.entries()];
  }, [ordered]);

  function replace(item: ShortlistItem) {
    setData((current) => current ? { ...current, items: current.items.map((row) => row.id === item.id ? item : row) } : current);
  }

  async function save(item: ShortlistItem, patch: Record<string, unknown>) {
    const previous = items.find((row) => row.id === item.id);
    replace(item);
    try {
      const saved = await shortlistApi.patchItem(workbookId, item.id, patch, stableId);
      replace(saved.item);
      const fresh = await shortlistApi.get(workbookId, stableId);
      setData(fresh);
    } catch (reason) {
      if (previous) replace(previous);
      setError(reason instanceof Error ? reason.message : "That hip didn't save.");
    }
  }

  if (!data && !error) return <div className="sl-page"><p role="status">Loading workbook…</p></div>;
  if (!data) return <div className="sl-page"><p className="form-error" role="alert">{error}</p><Link to="/auctions">All auctions</Link></div>;
  const kpis = data.kpis;
  const range = kpis.sumEstLowCents || kpis.sumEstHighCents ? `${dollars(kpis.sumEstLowCents)}–${dollars(kpis.sumEstHighCents)}` : "No estimate on file";

  return (
    <div className="sl-page">
      <p className="auc-back"><Link to={data.workbook.auctionId ? `/auctions/${encodeURIComponent(data.workbook.auctionId)}` : "/auctions"}>Back to the sale</Link></p>
      <header className="page-head">
        <p className="eyebrow">Sale-Day Shortlist</p>
        <h1>{data.workbook.title}</h1>
        <p className="sub">{data.workbook.buyerProfileLabel} · {data.workbook.priceDisplay}</p>
      </header>
      <div className="sl-actions">
        <button type="button" className="btn btn-quiet" onClick={() => setAdding(true)}>Add Hip</button>
        <button type="button" className="btn btn-primary" disabled={exporting} onClick={() => {
          setExporting(true);
          downloadWorkbook(workbookId, stableId).catch((reason) => setError(reason instanceof Error ? reason.message : "The file didn't download.")).finally(() => setExporting(false));
        }}>{exporting ? "Preparing…" : "Export .xlsx"}</button>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="sl-tabs" role="tablist" aria-label="Workbook">
        {TABS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className={tab === item.id ? "is-on" : undefined} onClick={() => setTab(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      {tab === "shortlist" && (
        <section role="tabpanel">
          <dl className="sl-kpis">
            <div><dt>Total Picks</dt><dd>{kpis.totalPicks}</dd></div>
            <div><dt>Must See</dt><dd>{kpis.mustSeeCount}</dd></div>
            <div><dt>Bid</dt><dd>{kpis.bidCount}</dd></div>
            <div><dt>Bought</dt><dd>{kpis.boughtCount}</dd></div>
            <div><dt>Est. Range</dt><dd>{range}</dd></div>
            <div><dt>Total Hammer Spent</dt><dd>{dollars(kpis.totalHammerSpentCents)}</dd></div>
          </dl>
          <div className="sl-pills" aria-label="Filters">
            <button type="button" className={!statusFilter && !tierFilter && !tagFilter ? "is-on" : undefined} onClick={() => { setStatusFilter(""); setTierFilter(""); setTagFilter(""); }}>All</button>
            {STATUSES.map((status) => (
              <button key={status.id} type="button" className={statusFilter === status.id ? "is-on" : undefined} onClick={() => setStatusFilter(statusFilter === status.id ? "" : status.id)}>{status.label}</button>
            ))}
            {TIERS.map((tier) => (
              <button key={tier} type="button" className={tierFilter === tier ? "is-on" : undefined} onClick={() => setTierFilter(tierFilter === tier ? "" : tier)}>{tier}</button>
            ))}
            {(kpis.incentiveCounts ?? []).map((row) => (
              <button key={row.name} type="button" className={tagFilter === row.name ? "is-on" : undefined} onClick={() => setTagFilter(tagFilter === row.name ? "" : row.name)}>{row.name}</button>
            ))}
          </div>
          {filtered.length === 0 && <p className="auc-empty">No hips on this shortlist yet.</p>}
          <ul className="sl-hips">
            {filtered.map((item) => (
              <HipCard key={item.id} item={item} onSave={(next, patch) => void save(next, patch)} onRemove={async () => {
                setData((current) => current ? { ...current, items: current.items.filter((row) => row.id !== item.id) } : current);
                try { await shortlistApi.removeItem(workbookId, item.id, stableId); setData(await shortlistApi.get(workbookId, stableId)); }
                catch (reason) { setError(reason instanceof Error ? reason.message : "That hip didn't come off."); setData(await shortlistApi.get(workbookId, stableId)); }
              }} />
            ))}
          </ul>
        </section>
      )}
      {tab === "order" && (
        <section role="tabpanel">
          <div className="sl-pills">
            <button type="button" className={!sessionFilter ? "is-on" : undefined} onClick={() => setSessionFilter("")}>All sessions</button>
            {sessions.map(([name, count]) => (
              <button key={name} type="button" className={sessionFilter === name ? "is-on" : undefined} onClick={() => setSessionFilter(sessionFilter === name ? "" : name)}>
                {name} <span>{count}</span>
              </button>
            ))}
          </div>
          <ol className="sl-order">
            {ordered.filter((item) => !sessionFilter || (item.sessionLabel || "Session not on file") === sessionFilter).map((item) => (
              <li key={item.id}>
                <span>{item.sessionLabel || "Session not on file"}</span>
                <strong>Hip {item.hipNumber || "—"}</strong>
                <span>{item.horseName || "Name not on file"}</span>
                <span>{item.consignorBarn || "Barn not on file"}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {tab === "price" && (
        <section role="tabpanel">
          <table className="sl-table">
            <caption className="sl-kicker">Recorded price tiers</caption>
            <thead><tr><th>Tier</th><th>Hips</th></tr></thead>
            <tbody>
              {TIERS.map((tier) => (
                <tr key={tier}><td>{tier}</td><td>{(kpis.tierBreakdown ?? []).find((row) => row.tier === tier)?.count ?? 0}</td></tr>
              ))}
              <tr><td>Total</td><td>{kpis.totalPicks}</td></tr>
            </tbody>
          </table>
          <ul className="sl-notes">
            {items.map((item) => (
              <li key={item.id}>
                <strong>Hip {item.hipNumber || "—"} {item.horseName}</strong>
                <p>{item.pricingRationale || "No price note is on file."}</p>
                <p>Estimate {dollars(item.estPriceLowCents)}–{dollars(item.estPriceHighCents)} · Hammer {dollars(item.actualHammerCents)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {tab === "sources" && (
        <section role="tabpanel">
          <ul className="sl-notes">
            {(kpis.incentiveCounts ?? []).length === 0 && <li>No incentive is named on these hips.</li>}
            {(kpis.incentiveCounts ?? []).map((row) => (
              <li key={row.name}><strong>{row.name}</strong><p>{row.count} {row.count === 1 ? "hip" : "hips"} already name this on the catalog or were typed on the hip.</p></li>
            ))}
          </ul>
          <article className="gx-glass sl-method">
            <h2>Where this came from</h2>
            <p>A hip copied from the catalog keeps the name, sex, sire, dam, barn, and catalog link already stored for that sale. A hammer is filled in only from a recorded sold price. Estimated prices stay blank. Past performances stay blank. Stayblz does not add a horse or a price that is not already on file.</p>
            <p>A hip you add yourself is marked as added by hand. Its price stays blank until you type a max bid or a hammer.</p>
          </article>
        </section>
      )}
      {adding && (
        <AddHip onClose={() => setAdding(false)} onAdd={async (body) => {
          await shortlistApi.addItem(workbookId, body, stableId);
          setData(await shortlistApi.get(workbookId, stableId));
          setAdding(false);
        }} />
      )}
    </div>
  );
}

function HipCard({ item, onSave, onRemove }: { item: ShortlistItem; onSave: (next: ShortlistItem, patch: Record<string, unknown>) => void; onRemove: () => void }) {
  const [statusOpen, setStatusOpen] = useState(false);
  const [maxBid, setMaxBid] = useState(item.maxBidCents == null ? "" : String(item.maxBidCents / 100));
  const [hammer, setHammer] = useState(item.actualHammerCents == null ? "" : String(item.actualHammerCents / 100));
  const [notes, setNotes] = useState(item.saleDayNotes);
  const pending = useRef<number | undefined>(undefined);
  const latest = useRef(item);
  latest.current = item;
  function queue(nextMax: string, nextHammer: string, nextNotes: string) {
    window.clearTimeout(pending.current);
    pending.current = window.setTimeout(() => {
      const current = latest.current;
      const maxBidCents = nextMax.trim() === "" ? null : Math.round(Number(nextMax) * 100);
      const actualHammerCents = nextHammer.trim() === "" ? null : Math.round(Number(nextHammer) * 100);
      if ((maxBidCents != null && !Number.isFinite(maxBidCents)) || (actualHammerCents != null && !Number.isFinite(actualHammerCents))) return;
      const patch: Record<string, unknown> = {};
      if (maxBidCents !== current.maxBidCents) patch.maxBidCents = maxBidCents;
      if (actualHammerCents !== current.actualHammerCents) patch.actualHammerCents = actualHammerCents;
      if (nextNotes !== current.saleDayNotes) patch.saleDayNotes = nextNotes;
      if (Object.keys(patch).length) onSave({ ...current, maxBidCents, actualHammerCents, saleDayNotes: nextNotes }, patch);
    }, 400);
  }
  const label = STATUSES.find((status) => status.id === item.status)?.label ?? item.status;
  return (
    <li className="sl-hip gx-glass">
      <header>
        <p className="sl-kicker">Hip {item.hipNumber || "—"}{item.sessionLabel ? ` · ${item.sessionLabel}` : ""}</p>
        <h2>{item.horseName || "Name not on file"}</h2>
        <p>{[item.ageSexColor, item.sire && `by ${item.sire}`, item.dam && `out of ${item.dam}`].filter(Boolean).join(" · ") || "Catalog details not on file"}</p>
      </header>
      <div className="sl-menu">
        <button type="button" aria-haspopup="listbox" aria-expanded={statusOpen} aria-label={`Status: ${label}`} onClick={() => setStatusOpen((open) => !open)}>{label}</button>
        {statusOpen && (
          <ul role="listbox" aria-label="Status">
            {STATUSES.map((status) => (
              <li key={status.id}>
                <button type="button" role="option" aria-selected={item.status === status.id} onClick={() => { setStatusOpen(false); onSave({ ...item, status: status.id as ItemStatus }, { status: status.id }); }}>
                  {status.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="sl-pair">
        <label>Max Bid ($)<input inputMode="decimal" value={maxBid} onChange={(event) => { setMaxBid(event.target.value); queue(event.target.value, hammer, notes); }} /></label>
        <label>Actual Hammer ($)<input inputMode="decimal" value={hammer} onChange={(event) => { setHammer(event.target.value); queue(maxBid, event.target.value, notes); }} /></label>
      </div>
      <label className="sl-notes-field">Sale-Day / Vet Notes
        <textarea value={notes} onChange={(event) => { setNotes(event.target.value); queue(maxBid, hammer, event.target.value); }} rows={3} />
      </label>
      <p className="sl-fit">{item.fitSummary}</p>
      <p className="sl-links">
        {item.catalogPageUrl && <a href={item.catalogPageUrl} target="_blank" rel="noreferrer">Catalog PDF</a>}
        {item.equibaseUrl && <a href={item.equibaseUrl} target="_blank" rel="noreferrer">Equibase</a>}
        {!item.catalogPageUrl && !item.equibaseUrl && <span>No catalog or Equibase link on file</span>}
      </p>
      <button type="button" className="btn btn-quiet" onClick={onRemove}>Remove hip</button>
    </li>
  );
}

function AddHip({ onClose, onAdd }: { onClose: () => void; onAdd: (body: Record<string, unknown>) => Promise<void> }) {
  const [hipNumber, setHipNumber] = useState("");
  const [horseName, setHorseName] = useState("");
  const [sessionLabel, setSessionLabel] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="sl-backdrop" onMouseDown={onClose}>
      <form className="sl-dialog gx-glass" role="dialog" aria-modal="true" aria-labelledby="sl-add-title" onMouseDown={(event) => event.stopPropagation()} onSubmit={(event) => {
        event.preventDefault();
        setBusy(true);
        onAdd({ hipNumber, horseName, sessionLabel }).catch((reason) => {
          setError(reason instanceof Error ? reason.message : "That hip didn't save.");
          setBusy(false);
        });
      }}>
        <h2 id="sl-add-title">Add Hip</h2>
        <p>Type the hip you walked. Stayblz does not fill in a price.</p>
        <label>Hip number<input value={hipNumber} onChange={(event) => setHipNumber(event.target.value)} /></label>
        <label>Horse name<input value={horseName} onChange={(event) => setHorseName(event.target.value)} /></label>
        <label>Session<input value={sessionLabel} onChange={(event) => setSessionLabel(event.target.value)} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy || (!hipNumber.trim() && !horseName.trim())}>{busy ? "Adding…" : "Add hip"}</button>
        <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
      </form>
    </div>
  );
}
