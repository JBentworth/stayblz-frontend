import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { ApiError } from "../api";
import { useAuth } from "../auth";
import { community } from "../components/community/api";
import Modal from "../components/Modal";
import DialogHead from "../components/ui/DialogHead";
import { fmtDay, zoneDateInput } from "../appTime";
import { createRental, loadBoard, loadRental, recordPayment, updateRental } from "./api";
import { balanceLine, centsToDollars, dollarsToCents, methodLabel, moneyCents, periodLabel, stallWord } from "./money";
import type { PaymentMethod, StallBoard, StallPerson, StallRental } from "./types";
import "./stall-rentals.css";

type View = "landlord" | "renter";

function personOf(user: { id: string; displayName?: string; username?: string } | null): StallPerson {
  return { id: user?.id ?? "", name: user?.displayName || user?.username || "You" };
}

function rentalTitle(rental: StallRental, view: View) {
  if (view === "landlord") return rental.renter.name;
  const barn = rental.barnName.trim();
  if (barn && barn !== rental.renter.name && barn !== rental.landlord.name) return barn;
  return rental.landlord.name ? `Landlord: ${rental.landlord.name}` : "Landlord";
}

function renterSubtitle(rental: StallRental) {
  const title = rentalTitle(rental, "renter");
  const labeled = rental.landlord.name ? `Landlord: ${rental.landlord.name}` : "";
  if (labeled && title !== labeled) return labeled;
  return "";
}

export default function StallRentalsPage() {
  const { user } = useAuth();
  const me = personOf(user);
  const [params, setParams] = useSearchParams();
  const view: View = params.get("view") === "renter" ? "renter" : "landlord";
  const selectedId = params.get("rental") ?? "";
  const [board, setBoard] = useState<StallBoard | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [adding, setAdding] = useState(false);
  const [paying, setPaying] = useState<StallRental | null>(null);
  const [detail, setDetail] = useState<StallRental | null>(null);

  const load = useCallback(async () => {
    if (!me.id) return;
    try {
      const next = await loadBoard(me);
      setBoard(next);
      setError("");
    } catch (reason) {
      const missing =
        reason instanceof ApiError &&
        (reason.status === 404 || reason.status === 501 || reason.code === "route_not_found");
      const pending =
        reason instanceof ApiError &&
        (reason.status === 503 || reason.code === "stall_rentals_unavailable" || reason.code === "schema_pending");
      setError(
        pending
          ? "Stall rentals aren't ready yet."
          : missing
            ? "Stall rentals aren't available yet."
            : reason instanceof Error
              ? reason.message
              : "Stall rentals couldn't be loaded.",
      );
    }
  }, [me.id, me.name]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const page = document.querySelector<HTMLElement>(".sr-page");
    if (!page) return;
    let frame = 0;
    const gap = 12;
    const blocks = () => [...page.querySelectorAll<HTMLElement>("h1, h2, h3, p, button, strong, small, .sr-kicker, .sr-chip, .sr-balance, .sr-line, .sr-summary dt, .sr-summary dd, .sr-rental, .sr-card, .sr-detail")];
    const headerEdge = () => {
      const header = document.querySelector(".gx-header");
      if (!header) return 0;
      const edge = Math.ceil(header.getBoundingClientRect().bottom);
      document.documentElement.style.setProperty("--sr-header-edge", `${edge}px`);
      return edge;
    };
    const shortEnough = (height: number, edge: number) => height > 2 && height < window.innerHeight - edge - gap - 8;
    const clearEdge = () => {
      const edge = headerEdge();
      if (!edge) return;
      page.style.paddingBottom = "";
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max <= 1) return;
      const shift = max - window.scrollY;
      const nodes = blocks();
      const crosses = (delta: number) => nodes.some((el) => {
        const rect = el.getBoundingClientRect();
        const top = rect.top - shift - delta;
        const bottom = rect.bottom - shift - delta;
        return shortEnough(rect.height, edge) && top < edge + gap && bottom > edge;
      });
      if (!crosses(0)) return;
      const base = parseFloat(getComputedStyle(page).paddingBottom) || 0;
      const shell = document.querySelector(".gx-shell");
      const tab = shell ? parseFloat(getComputedStyle(shell).getPropertyValue("--gx-tabbar-space")) || 0 : 0;
      const minPad = tab + 16;
      for (let cut = 2; cut <= Math.max(0, base - minPad); cut += 2) {
        if (!crosses(-cut)) {
          page.style.paddingBottom = `${base - cut}px`;
          return;
        }
      }
      for (let extra = 2; extra <= 280; extra += 2) {
        if (!crosses(extra)) {
          page.style.paddingBottom = `${base + extra}px`;
          return;
        }
      }
    };
    let settling = false;
    let settlePasses = 0;
    const sliced = (rect: DOMRect, edge: number) => shortEnough(rect.height, edge) && rect.top < edge - 0.5 && rect.bottom > edge + 0.5;
    const settle = () => {
      if (settling) return;
      const edge = headerEdge();
      if (!edge) return;
      settling = true;
      try {
        for (let step = 0; step < 8; step += 1) {
          const hit = blocks().find((el) => sliced(el.getBoundingClientRect(), edge))
            ?? blocks().find((el) => {
              const rect = el.getBoundingClientRect();
              return shortEnough(rect.height, edge) && rect.top >= edge - 0.5 && rect.top < edge + gap && rect.bottom > edge + gap;
            });
          if (!hit) break;
          const rect = hit.getBoundingClientRect();
          const visible = rect.bottom - edge;
          const max = document.documentElement.scrollHeight - window.innerHeight;
          const hideDelta = rect.bottom - edge;
          const cut = sliced(rect, edge);
          const reveal = !cut || visible >= 36 || visible >= rect.height / 2 || window.scrollY + hideDelta > max + 1;
          const delta = reveal ? rect.top - (edge + gap) : hideDelta;
          const before = window.scrollY;
          window.scrollBy(0, delta);
          if (Math.abs(window.scrollY - before) < 0.5) {
            if (!reveal) window.scrollBy(0, rect.top - (edge + gap));
            break;
          }
        }
      } finally {
        settling = false;
      }
      const edgeNow = headerEdge();
      const stillTight = blocks().some((el) => {
        const rect = el.getBoundingClientRect();
        return sliced(rect, edgeNow) || (shortEnough(rect.height, edgeNow) && rect.top >= edgeNow - 0.5 && rect.top < edgeNow + gap && rect.bottom > edgeNow + gap);
      });
      if (settlePasses < 8 && stillTight) {
        settlePasses += 1;
        window.clearTimeout(settleTimer);
        settleTimer = window.setTimeout(settle, 40);
      } else {
        settlePasses = 0;
      }
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(clearEdge);
    };
    let settleTimer = 0;
    const onScroll = () => {
      headerEdge();
      if (settling) return;
      settlePasses = 0;
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(settle, 90);
    };
    const onScrollEnd = () => {
      if (!settling) settle();
    };
    schedule();
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("scrollend", onScrollEnd);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(settleTimer);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("scrollend", onScrollEnd);
      page.style.paddingBottom = "";
      document.documentElement.style.removeProperty("--sr-header-edge");
    };
  }, [board, detail, view, selectedId, adding, paying]);

  const list = view === "landlord" ? board?.asLandlord ?? [] : board?.asRenter ?? [];
  const selected = detail && detail.id === selectedId ? detail : list.find((row) => row.id === selectedId) ?? null;

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let live = true;
    loadRental(selectedId)
      .then((next) => {
        if (live) setDetail(next);
      })
      .catch(() => {
        if (live) setDetail(null);
      });
    return () => {
      live = false;
    };
  }, [selectedId, board]);

  useEffect(() => {
    if (!board) return;
    if (selectedId && list.some((row) => row.id === selectedId)) return;
    if (!selectedId && list.length === 1) {
      const next = new URLSearchParams(params);
      next.set("rental", list[0].id);
      setParams(next, { replace: true });
    }
  }, [board, list, params, selectedId, setParams]);

  const totals = useMemo(() => {
    const monthly = list.reduce((sum, row) => sum + row.monthlyChargeCents, 0);
    const balance = list.reduce((sum, row) => sum + row.balanceCents, 0);
    const stalls = list.reduce((sum, row) => sum + row.stallCount, 0);
    return { monthly, balance, stalls };
  }, [list]);

  function setView(nextView: View) {
    const next = new URLSearchParams();
    next.set("view", nextView);
    setParams(next);
  }

  function openRental(id: string) {
    const next = new URLSearchParams(params);
    next.set("view", view);
    next.set("rental", id);
    setParams(next);
  }

  async function refresh(rental?: StallRental) {
    await load();
    if (rental) openRental(rental.id);
  }

  return (
    <div className="sr-page">
      <header className="sr-head">
        <span className="sr-kicker">My barn</span>
        <h1>Stall rentals</h1>
        <p>Track stalls you rent out or rent from another member. Record payments here. Stayblz does not collect the money.</p>
      </header>

      <div className="sr-tabs" role="tablist" aria-label="Stall rental views">
        <button type="button" role="tab" aria-selected={view === "landlord"} onClick={() => setView("landlord")}>
          As landlord
        </button>
        <button type="button" role="tab" aria-selected={view === "renter"} onClick={() => setView("renter")}>
          As renter
        </button>
      </div>

      {error && (
        <section className="sr-card gx-glass">
          <p className="sr-error" role="alert">{error}</p>
          <button type="button" className="btn" onClick={() => void load()}>Try again</button>
        </section>
      )}

      {!board && !error && <p className="sr-muted">Loading stall rentals…</p>}

      {board && (
        <>
          <section className="sr-card gx-glass">
            <dl className="sr-summary">
              <div>
                <dt>{view === "landlord" ? "Rentals" : "Barns"}</dt>
                <dd>{list.length}</dd>
              </div>
              <div>
                <dt>Stalls</dt>
                <dd>{totals.stalls}</dd>
              </div>
              <div>
                <dt>{view === "landlord" ? "Due each month" : "You owe each month"}</dt>
                <dd>{moneyCents(totals.monthly)}</dd>
              </div>
            </dl>
          </section>

          <div className="sr-toolbar">
            <p className="sr-muted">
              {view === "landlord"
                ? "Each rental keeps its own stall count and monthly price."
                : "These are the stalls you rent. The same ledger is on the landlord's side."}
            </p>
            {view === "landlord" && (
              <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
                Add a rental
              </button>
            )}
          </div>

          {list.length === 0 ? (
            <section className="sr-empty gx-glass">
              <h2>{view === "landlord" ? "No stall rentals yet" : "You are not renting stalls yet"}</h2>
              <p className="sr-muted">
                {view === "landlord"
                  ? "Add the member who rents stalls from you, how many stalls, and the monthly price for that rental."
                  : "When a landlord adds you, the stalls, monthly amount, payments, and balance show here."}
              </p>
            </section>
          ) : (
            <div className="sr-list">
              {list.map((rental) => (
                <button
                  key={rental.id}
                  type="button"
                  className="sr-rental gx-glass"
                  aria-current={selected?.id === rental.id ? "true" : undefined}
                  onClick={() => openRental(rental.id)}
                >
                  <div className="sr-rental-top">
                    <h2>{rentalTitle(rental, view)}</h2>
                    <span className={`sr-balance${rental.balanceCents > 0 ? " is-due" : ""}`}>{balanceLine(rental.balanceCents, view)}</span>
                  </div>
                  {(view === "landlord" || renterSubtitle(rental)) && (
                    <p className="sr-muted">
                      {view === "landlord" ? `${stallWord(rental.stallCount)} rented` : renterSubtitle(rental)}
                    </p>
                  )}
                  <div className="sr-meta">
                    <span className="sr-chip">{stallWord(rental.stallCount)}</span>
                    <span className="sr-chip">{moneyCents(rental.monthlyPricePerStallCents)} / stall</span>
                    <span className="sr-chip">{moneyCents(rental.monthlyChargeCents)} / month</span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {selected && (
            <RentalDetail
              rental={selected}
              view={view}
              onPay={() => setPaying(selected)}
              onSaved={async (next) => {
                setNotice("Rental saved.");
                await refresh(next);
              }}
            />
          )}
        </>
      )}

      {notice && <p className="sr-note" role="status">{notice}</p>}

      {adding && (
        <AddRentalDialog
          onClose={() => setAdding(false)}
          onCreated={async (rental) => {
            setAdding(false);
            setNotice("Rental added.");
            const next = new URLSearchParams();
            next.set("view", "landlord");
            next.set("rental", rental.id);
            setParams(next);
            await load();
          }}
        />
      )}

      {paying && (
        <RecordPaymentDialog
          rental={paying}
          onClose={() => setPaying(null)}
          onSaved={async (rental) => {
            setPaying(null);
            setNotice("Payment recorded. Both sides see this ledger.");
            await refresh(rental);
          }}
        />
      )}
    </div>
  );
}

function RentalDetail({
  rental,
  view,
  onPay,
  onSaved,
}: {
  rental: StallRental;
  view: View;
  onPay: () => void;
  onSaved: (rental: StallRental) => Promise<void>;
}) {
  const [stallCount, setStallCount] = useState(String(rental.stallCount));
  const [price, setPrice] = useState(centsToDollars(rental.monthlyPricePerStallCents));
  const [barnName, setBarnName] = useState(rental.barnName);
  const [note, setNote] = useState(rental.note);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    setEditing(false);
    setStallCount(String(rental.stallCount));
    setPrice(centsToDollars(rental.monthlyPricePerStallCents));
    setBarnName(rental.barnName);
    setNote(rental.note);
    setError("");
  }, [rental]);

  async function save(event: FormEvent) {
    event.preventDefault();
    const count = Number(stallCount);
    const cents = dollarsToCents(price);
    if (!Number.isInteger(count) || count < 1) {
      setError("Enter how many stalls.");
      return;
    }
    if (cents === null) {
      setError("Enter the monthly price per stall.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const next = await updateRental(rental.id, {
        stallCount: count,
        monthlyPricePerStallCents: cents,
        barnName: barnName.trim(),
        note: note.trim(),
      });
      await onSaved(next);
      setEditing(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The rental couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="sr-detail gx-glass" aria-labelledby="sr-detail-title">
      <h2 id="sr-detail-title">Ledger</h2>

      <div className="sr-actions">
        <button type="button" className="btn btn-primary sr-pay" onClick={onPay}>Record a payment</button>
        {view === "landlord" && !editing && (
          <button type="button" className="btn" onClick={() => setEditing(true)}>Edit rental</button>
        )}
      </div>

      {view === "landlord" && editing && (
        <form className="sr-fields" onSubmit={(event) => void save(event)}>
          <label>
            Stalls
            <input inputMode="numeric" value={stallCount} onChange={(event) => setStallCount(event.target.value)} />
          </label>
          <label>
            Monthly price per stall
            <input inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} />
          </label>
          <label>
            Renter name
            <input value={barnName} onChange={(event) => setBarnName(event.target.value)} />
          </label>
          <label>
            Note
            <input value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
          <div className="sr-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save rental"}</button>
            <button type="button" className="btn" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </form>
      )}
      {error && <p className="sr-error" role="alert">{error}</p>}

      <div className="sr-ledger">
        <h3>Monthly charges</h3>
        {rental.charges.length === 0 ? (
          <p className="sr-muted">No monthly charges on this ledger yet.</p>
        ) : (
          rental.charges.map((row) => (
            <div className="sr-line" key={row.id}>
              <div>
                <strong>{periodLabel(row.period)}</strong>
                <div><small>{stallWord(row.stallCount)} at {moneyCents(row.monthlyPricePerStallCents)}</small></div>
              </div>
              <span>{moneyCents(row.amountCents)}</span>
            </div>
          ))
        )}
      </div>

      <div className="sr-ledger">
        <h3>Payments</h3>
        {rental.payments.length === 0 ? (
          <p className="sr-muted">No payments recorded yet. Either of you can record one after money changes hands.</p>
        ) : (
          rental.payments.map((row) => (
            <div className="sr-line" key={row.id}>
              <div>
                <strong>{moneyCents(row.amountCents)}</strong>
                <div>
                  <small>
                    {[fmtDay(row.paidOn) || row.paidOn, methodLabel(row.method), row.recordedBy.name && row.recordedBy.name !== "Member" ? `Recorded by ${row.recordedBy.name}` : "", row.direction === "landlord_to_renter" ? "Returned to renter" : "", row.note]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

function AddRentalDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (rental: StallRental) => Promise<void> }) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<{ id: string; name: string }[]>([]);
  const [renter, setRenter] = useState<{ id: string; name: string } | null>(null);
  const [stallCount, setStallCount] = useState("1");
  const [price, setPrice] = useState("");
  const [barnName, setBarnName] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) {
      setHits([]);
      return;
    }
    const handle = window.setTimeout(() => {
      community.search(text).then((result) => {
        setHits(result.people.filter((person) => !person.me).map((person) => ({ id: person.id, name: person.name })));
      }).catch(() => setHits([]));
    }, 200);
    return () => window.clearTimeout(handle);
  }, [query]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const count = Number(stallCount);
    const cents = dollarsToCents(price);
    if (!renter) {
      setError("Choose the member who rents the stalls.");
      return;
    }
    if (!Number.isInteger(count) || count < 1) {
      setError("Enter how many stalls.");
      return;
    }
    if (cents === null) {
      setError("Enter the monthly price per stall for this rental.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const rental = await createRental({
        renterId: renter.id,
        renterName: renter.name,
        stallCount: count,
        monthlyPricePerStallCents: cents,
        barnName: barnName.trim() || renter.name,
        note: note.trim(),
      });
      await onCreated(rental);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The rental couldn't be added.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose} label="Add a stall rental" className="modal-sm">
      <DialogHead kicker="Landlord" title="Add a rental" onClose={onClose} />
      <form className="sr-dialog" onSubmit={(event) => void submit(event)}>
        <label className="sr-search">
          Find the renter
          <input value={renter ? renter.name : query} onChange={(event) => { setRenter(null); setQuery(event.target.value); }} placeholder="Member name" />
        </label>
        {!renter && hits.length > 0 && (
          <div className="sr-hits">
            {hits.map((hit) => (
              <button key={hit.id} type="button" onClick={() => { setRenter(hit); setQuery(hit.name); setBarnName((current) => current || hit.name); }}>
                {hit.name}
              </button>
            ))}
          </div>
        )}
        <label>
          Stalls
          <input inputMode="numeric" value={stallCount} onChange={(event) => setStallCount(event.target.value)} />
        </label>
        <label>
          Monthly price per stall
          <input inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="Varies by rental" />
        </label>
        <label>
          Renter name
          <input value={barnName} onChange={(event) => setBarnName(event.target.value)} />
        </label>
        <label>
          Note
          <input value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        {error && <p className="sr-error" role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Adding…" : "Add rental"}</button>
      </form>
    </Modal>
  );
}

function RecordPaymentDialog({
  rental,
  onClose,
  onSaved,
}: {
  rental: StallRental;
  onClose: () => void;
  onSaved: (rental: StallRental) => Promise<void>;
}) {
  const [amount, setAmount] = useState(centsToDollars(rental.balanceCents > 0 ? rental.balanceCents : rental.monthlyChargeCents));
  const [paidOn, setPaidOn] = useState(zoneDateInput());
  const [method, setMethod] = useState<PaymentMethod>("check");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    const cents = dollarsToCents(amount);
    if (cents === null || cents <= 0) {
      setError("Enter the amount that was paid.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) {
      setError("Enter the date the payment was made.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const next = await recordPayment(rental.id, { amountCents: cents, paidOn, method, note: note.trim() });
      await onSaved(next);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The payment couldn't be recorded.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose} label="Record a stall payment" className="modal-sm">
      <DialogHead title="Record a payment" onClose={onClose} />
      <form className="sr-dialog" onSubmit={(event) => void submit(event)}>
        <p className="sr-muted">Record money already paid between {rental.landlord.name} and {rental.renter.name}. Stayblz does not collect a card payment.</p>
        <label>
          Amount
          <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
        </label>
        <label>
          Date paid
          <input type="date" value={paidOn} onChange={(event) => setPaidOn(event.target.value)} />
        </label>
        <fieldset className="sr-methods">
          <legend>How it was paid</legend>
          {(["check", "cash", "transfer", "other"] as PaymentMethod[]).map((value) => (
            <button
              key={value}
              type="button"
              className="sr-chip"
              aria-pressed={method === value}
              onClick={() => setMethod(value)}
            >
              {methodLabel(value)}
            </button>
          ))}
        </fieldset>
        <label>
          Note
          <input value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        {error && <p className="sr-error" role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Record payment"}</button>
      </form>
    </Modal>
  );
}
