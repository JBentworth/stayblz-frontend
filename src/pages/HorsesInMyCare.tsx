import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { errorMessage, handoffs, schemaPending, when, type CareDetail, type CareHandoff } from "../handoff/api";
import { WatchLiveLink } from "../barn-view/HorseBarnLink";
import "../handoff/handoff.css";

const BARN_KEY = "stayblz.handoff.barnOfficeCard";

function HorseDetail({ handoffId, horseId, onBack, onReturned }: { handoffId: string; horseId: string; onBack: () => void; onReturned: () => void }) {
  const [d, setD] = useState<CareDetail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    handoffs
      .careHorse(handoffId, horseId)
      .then((r) => live && setD(r))
      .catch((err) => live && setError(errorMessage(err, "This horse couldn't be opened.")));
    return () => {
      live = false;
    };
  }, [handoffId, horseId]);

  async function ret() {
    if (!window.confirm("Return this horse to its owner?")) return;
    setBusy(true);
    try {
      await handoffs.returnHorse(handoffId, horseId);
      onReturned();
    } catch (err) {
      setError(errorMessage(err, "The horse couldn't be returned."));
      setBusy(false);
    }
  }

  return (
    <section className="ho-detail" aria-labelledby="ho-detail-title">
      <button type="button" className="ho-link" onClick={onBack}>← Horses in My Care</button>
      {error ? <p className="ho-error" role="alert">{error}</p> : null}
      {!d && !error ? <p className="ho-muted">Loading…</p> : null}
      {d ? (
        <>
          <div className="ho-detail-head">
            {d.horse.photoUrl ? <img src={d.horse.photoUrl} alt={d.horse.name} /> : <span className="ho-thumb" aria-hidden="true" />}
            <div>
              <h1 id="ho-detail-title">{d.horse.name}</h1>
              <p className="ho-muted">{[d.horse.breed, d.horse.sex, d.horse.foaledYear ? `foaled ${d.horse.foaledYear}` : "", d.horse.color].filter(Boolean).join(" · ")}</p>
              <p className="ho-muted">Owner: {d.senderName} · {d.recipientRoleLabel}</p>
            </div>
            <WatchLiveLink horseId={horseId} horseName={d.horse.name} />
            <button type="button" className="ho-btn" disabled={busy} onClick={() => void ret()}>Return horse</button>
          </div>
          {d.horse.photos.length > 1 ? (
            <div className="ho-gallery">{d.horse.photos.map((p) => <img key={p.id} src={p.url} alt={p.caption || d.horse.name} loading="lazy" />)}</div>
          ) : null}
          <div className="ho-detail-grid">
            <section className="ho-card">
              <h2>Profile</h2>
              <dl className="ho-dl">
                <div><dt>Sire</dt><dd>{d.horse.sire || "—"}</dd></div>
                <div><dt>Dam</dt><dd>{d.horse.dam || "—"}</dd></div>
                <div><dt>Status</dt><dd>{d.horse.status || "—"}</dd></div>
                <div><dt>Location</dt><dd>{d.horse.location || "—"}</dd></div>
              </dl>
              <h3>Notes</h3>
              <p>{d.horse.description || "No notes yet."}</p>
              {d.note ? <p className="ho-note">From {d.senderName}: “{d.note}”</p> : null}
            </section>
            <section className="ho-card">
              <h2>Vet records & papers</h2>
              {!d.vetRecords.length && !d.papers.length ? <p className="ho-muted">No vet records on file yet.</p> : null}
              <ul className="ho-records">
                {d.vetRecords.map((r) => (
                  <li key={r.id}><strong>{r.kind}</strong> · {r.date}{r.notes ? <p>{r.notes}</p> : null}{r.nextDue ? <small>Next due {r.nextDue}</small> : null}</li>
                ))}
                {d.papers.map((p) => <li key={p.id}><strong>{p.title}</strong>{p.expiresOn ? <small> · expires {p.expiresOn}</small> : null}</li>)}
              </ul>
            </section>
            <section className="ho-card">
              <h2>Race history</h2>
              {!d.raceHistory.length ? <p className="ho-muted">No race history on file yet.</p> : (
                <ul className="ho-records">
                  {d.raceHistory.map((r) => (
                    <li key={r.id}>{r.date} · {r.track}{r.raceName ? ` · ${r.raceName}` : ""}{r.finish ? ` · finished ${r.finish}${r.fieldSize ? `/${r.fieldSize}` : ""}` : ""}</li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      ) : null}
    </section>
  );
}

/** /horses-in-my-care — post-accept landing for trainers and breeding farms. */
export default function HorsesInMyCare() {
  const [rows, setRows] = useState<CareHandoff[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<{ handoffId: string; horseId: string } | null>(null);
  const [hideBarn, setHideBarn] = useState(() => {
    try {
      return localStorage.getItem(BARN_KEY) === "hidden";
    } catch {
      return false;
    }
  });

  const load = useCallback(async () => {
    try {
      const r = await handoffs.care();
      setRows(r.handoffs);
    } catch (err) {
      setRows([]);
      setError(schemaPending(err) ? "Horse handoffs aren't switched on yet." : errorMessage(err, "Your horses couldn't be loaded."));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (open) {
    return (
      <div className="ho-care">
        <HorseDetail handoffId={open.handoffId} horseId={open.horseId} onBack={() => setOpen(null)} onReturned={() => { setOpen(null); void load(); }} />
      </div>
    );
  }

  const active = (rows ?? []).flatMap((h) => h.horses.filter((x) => !x.returnedAt).map((x) => ({ h, x })));

  return (
    <div className="ho-care">
      <header className="ho-care-head">
        <h1>Horses in My Care</h1>
        <p className="ho-muted">Horses owners sent you for training or breeding farm care.</p>
      </header>
      {error ? <p className="ho-error" role="alert">{error}</p> : null}
      {rows === null ? <p className="ho-muted">Loading…</p> : null}
      {rows && !active.length && !error ? (
        <section className="ho-card"><p>No horses in your care right now.</p><Link className="ho-btn" to="/dashboard">Go to dashboard</Link></section>
      ) : null}
      <ul className="ho-care-grid">
        {active.map(({ h, x }) => (
          <li key={h.id + x.id} className="ho-card ho-care-card">
            {x.photoUrl ? <img src={x.photoUrl} alt={x.name} /> : <span className="ho-thumb" aria-hidden="true" />}
            <div className="ho-care-main">
              <strong>{x.name}</strong>
              <small>From {h.senderName} · {h.recipientRoleLabel}{h.acceptedAt ? ` · accepted ${when(h.acceptedAt)}` : ""}</small>
              <span className={`ho-badge is-${x.handoffStatus?.key ?? "accepted"}`}>{x.handoffStatus?.label ?? "Accepted"}</span>
            </div>
            <div className="ho-actions">
              <button type="button" className="ho-btn ho-primary" onClick={() => setOpen({ handoffId: h.id, horseId: x.id })}>Open profile & records</button>
              <WatchLiveLink horseId={x.id} horseName={x.name} />
              <button
                type="button"
                className="ho-btn"
                onClick={() => {
                  if (!window.confirm(`Return ${x.name} to ${h.senderName}?`)) return;
                  handoffs.returnHorse(h.id, x.id).then(() => load()).catch((err) => setError(errorMessage(err, "The horse couldn't be returned.")));
                }}
              >
                Return horse
              </button>
            </div>
          </li>
        ))}
      </ul>
      {active.length && !hideBarn ? (
        <aside className="ho-barn" aria-label="Barn Office">
          <div>
            <strong>Track billing & expenses for these horses in Barn Office</strong>
            <p className="ho-muted">Optional. Set up day rates, invoices and expenses whenever you're ready.</p>
          </div>
          <div className="ho-actions">
            <Link className="ho-btn" to="/workspace/billing">See Barn Office</Link>
            <button
              type="button"
              className="ho-link"
              onClick={() => {
                setHideBarn(true);
                try {
                  localStorage.setItem(BARN_KEY, "hidden");
                } catch {
                  /* ignore */
                }
              }}
            >
              Not now
            </button>
          </div>
        </aside>
      ) : null}
    </div>
  );
}
