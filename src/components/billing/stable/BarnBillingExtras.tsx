import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useFeatures } from "../../../features/flags";
import { useStableBilling } from "./stableBillingApi";
import { displayHorseName } from "../../../nominations/horseName";

type PassThroughLine = { horseName: string; description: string; costCents: number; horseId: string | null };

type LateFeeRow = { invoiceId?: string; number?: string; clientName?: string; amountCents?: number; label?: string };

type DayRateOverride = { scope: string; label: string; rateCents: number };

type PendingWrite =
  | { kind: "day-rate"; title: string; summary: string; confirmLabel: string; dayRateCents: number; layupRateCents: number | null }
  | { kind: "pass-through"; title: string; summary: string; confirmLabel: string; line: PassThroughLine }
  | { kind: "late-fee"; title: string; summary: string; confirmLabel: string }
  | { kind: "apply-late-fees"; title: string; summary: string; confirmLabel: string; rows: LateFeeRow[]; totalCents: number; placement: "separate" | "next_invoice" }
  | { kind: "purse"; title: string; summary: string; confirmLabel: string; horseId: string; raceDate: string; track: string; earningsCents: number; creditBill: boolean }
  | { kind: "recap"; title: string; summary: string; confirmLabel: string; horseId: string; raceDate: string; track: string; finish: string; notes: string; photoName: string; startCosts: { category: string; description: string; amountCents: number }[] }
  | { kind: "care-threshold"; title: string; summary: string; confirmLabel: string; thresholdCents: number }
  | { kind: "care-approve"; title: string; summary: string; confirmLabel: string; approvalId: string };

function money(cents: number) {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function dollarsFromCents(cents: number | null | undefined) {
  if (cents == null || !Number.isFinite(cents)) return "";
  return (cents / 100).toFixed(cents % 100 === 0 ? 0 : 2);
}

function readOverrides(rates: { overrides?: { scope?: string; label?: string; rateCents?: number; rate_cents?: number }[] } | null): DayRateOverride[] {
  if (!Array.isArray(rates?.overrides)) return [];
  return rates.overrides.flatMap((row) => {
    const rateCents = typeof row.rateCents === "number" ? row.rateCents : typeof row.rate_cents === "number" ? row.rate_cents : null;
    const label = typeof row.label === "string" ? row.label.trim() : "";
    if (rateCents == null || !label) return [];
    return [{ scope: typeof row.scope === "string" && row.scope ? row.scope : "override", label, rateCents }];
  });
}

function scopeLabel(scope: string) {
  if (scope === "service") return "Service";
  if (scope === "horse") return "Horse";
  if (scope === "owner") return "Owner";
  return "Override";
}

/** Day rates, pass-through bills, and late fees. Writes wait for a confirm card. */
export default function BarnBillingExtras() {
  const billing = useStableBilling();
  const flags = useFeatures();
  const [dayRate, setDayRate] = useState("");
  const [layupRate, setLayupRate] = useState("");
  const [bill, setBill] = useState("");
  const [horses, setHorses] = useState<{ id: string; name: string }[]>([]);
  const [purseHorseId, setPurseHorseId] = useState("");
  const [purseDate, setPurseDate] = useState("");
  const [purseTrack, setPurseTrack] = useState("");
  const [purseEarnings, setPurseEarnings] = useState("");
  const [creditBill, setCreditBill] = useState(true);
  const [recapFinish, setRecapFinish] = useState("");
  const [recapNotes, setRecapNotes] = useState("");
  const [recapPhoto, setRecapPhoto] = useState("");
  const [entryFee, setEntryFee] = useState("");
  const [jockeyFee, setJockeyFee] = useState("");
  const [careThreshold, setCareThreshold] = useState("");
  const [careApprovals, setCareApprovals] = useState<{ id: string; horseName: string; description: string; costCents: number; status: string }[]>([]);
  const [overrides, setOverrides] = useState<DayRateOverride[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState<PendingWrite | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    billing
      .dayRates()
      .then((data) => {
        setNote(data.explanation);
        if (data.rates) {
          setDayRate(dollarsFromCents(data.rates.day_rate_cents));
          setLayupRate(dollarsFromCents(data.rates.layup_rate_cents));
          setOverrides(readOverrides(data.rates));
        }
      })
      .catch(() => undefined);
    billing.lateFees().then((data) => setNote((current) => current || data.explanation)).catch(() => undefined);
    billing.horses().then((data) => {
      const list = data.horses.map((horse) => ({ id: horse.id, name: horse.name }));
      setHorses(list);
      setPurseHorseId((current) => current || list[0]?.id || "");
    }).catch(() => setHorses([]));
    billing.careApprovals().then((data) => {
      setCareThreshold(dollarsFromCents(data.thresholdCents));
      setCareApprovals(data.approvals.filter((row) => row.status === "pending"));
    }).catch(() => setCareApprovals([]));
  }, [billing]);

  async function confirmWrite() {
    if (!pending || busy) return;
    setBusy(true);
    setError("");
    try {
      if (pending.kind === "day-rate") {
        await billing.saveDayRates({ dayRateCents: pending.dayRateCents, layupRateCents: pending.layupRateCents });
        setNote("Default day rates saved. Service, horse, and owner rates can still differ.");
      } else if (pending.kind === "pass-through") {
        const line = pending.line;
        await billing.savePassThrough({
          horseId: line.horseId,
          horseName: line.horseName,
          description: line.description,
          costCents: line.costCents,
          category: "vet",
          markupBps: 0,
        });
        setNote(pending.summary || "Pass-through charge saved.");
      } else if (pending.kind === "late-fee") {
        await billing.saveLateFees({ kind: "flat", amountCents: 2500, graceDays: 5, standingRule: false });
        setNote("Late-fee rule saved. Fees still wait for approval.");
      } else if (pending.kind === "apply-late-fees") {
        await billing.applyLateFees({ acceptedAmountCents: pending.totalCents, acceptedCount: pending.rows.length, placement: pending.placement });
        setNote(pending.placement === "next_invoice" ? "Approved late fees were added to each client's next draft invoice." : "Approved late fees were added as their own invoices.");
      } else if (pending.kind === "purse") {
        const saved = await billing.savePurse({
          horseId: pending.horseId,
          raceDate: pending.raceDate,
          track: pending.track,
          earningsCents: pending.earningsCents,
          creditBill: pending.creditBill,
        });
        setNote(saved.credited ? "Purse start saved and each owner's net was credited to the bill." : "Purse start saved. The bill was not credited.");
      } else if (pending.kind === "recap") {
        const saved = await billing.saveRaceRecap({
          horseId: pending.horseId,
          raceDate: pending.raceDate,
          track: pending.track,
          finish: pending.finish,
          notes: pending.notes,
          photoName: pending.photoName,
          startCosts: pending.startCosts,
        });
        const emailed = saved.delivery?.emailed.length ?? 0;
        const texted = saved.delivery?.texted.length ?? 0;
        const sent = [emailed ? `emailed ${emailed} owner${emailed === 1 ? "" : "s"}` : "", texted ? `texted ${texted} owner${texted === 1 ? "" : "s"}` : ""].filter(Boolean).join(" and ");
        setNote(sent ? `Race recap saved. Start costs are unbilled charges. The recap ${sent}.` : "Race recap saved. Start costs are unbilled charges.");
      } else if (pending.kind === "care-threshold") {
        await billing.saveCareThreshold(pending.thresholdCents);
        setNote("Vet and farrier approval threshold saved.");
      } else if (pending.kind === "care-approve") {
        await billing.approveCareBill(pending.approvalId);
        setCareApprovals((current) => current.filter((row) => row.id !== pending.approvalId));
        setNote("Owner approval saved. The bill is now an unbilled charge.");
      }
      setPending(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That didn't save.");
    } finally {
      setBusy(false);
    }
  }

  function previewDayRate() {
    setError("");
    const amount = Number(dayRate);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a default day rate in dollars.");
      return;
    }
    let layupRateCents: number | null = null;
    if (layupRate.trim()) {
      const layup = Number(layupRate);
      if (!Number.isFinite(layup) || layup < 0) {
        setError("Enter a lay-up day rate in dollars, or leave it blank to use the default.");
        return;
      }
      layupRateCents = Math.round(layup * 100);
    }
    const dayRateCents = Math.round(amount * 100);
    const layupCopy = layupRateCents == null ? "Laid-up days use the same default." : `Laid-up days bill ${money(layupRateCents)}.`;
    setPending({
      kind: "day-rate",
      title: "Save these default day rates?",
      summary: `The default barn day rate becomes ${money(dayRateCents)}. ${layupCopy} A service, horse, or owner can still use a different rate. Nothing is saved until you confirm.`,
      confirmLabel: "Save default rates",
      dayRateCents,
      layupRateCents,
    });
  }

  async function previewLateFeeApply(placement: "separate" | "next_invoice") {
    setError("");
    try {
      const preview = await billing.previewLateFees();
      const rows = Array.isArray(preview.rows) ? preview.rows : [];
      const totalCents = rows.reduce((sum, row) => sum + (typeof row.amountCents === "number" ? row.amountCents : 0), 0);
      const where = placement === "next_invoice" ? "each client's next draft invoice" : "their own invoices";
      setPending({
        kind: "apply-late-fees",
        title: "Approve late fees?",
        summary:
          rows.length === 0
            ? "No overdue invoices need a late fee right now. Nothing is saved until you confirm."
            : `${rows.length} invoice${rows.length === 1 ? "" : "s"} · ${money(totalCents)} total. Approved late fees go on ${where}. Nothing is saved until you confirm.`,
        confirmLabel: "Approve late fees",
        rows,
        totalCents,
        placement,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Late fees couldn't be previewed.");
    }
  }

  async function previewPassThrough() {
    setError("");
    try {
      const read = await billing.readPassThrough(bill);
      const line = read.lines[0];
      if (!line) throw new Error("Add a horse name and an amount.");
      setPending({
        kind: "pass-through",
        title: "Save this pass-through bill?",
        summary: `${line.horseName}: ${line.description} ${money(line.costCents)}. Nothing is saved until you confirm.`,
        confirmLabel: "Save pass-through bill",
        line,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That bill couldn't be read.");
    }
  }

  async function previewPurse() {
    setError("");
    try {
      const earningsCents = Math.round(Number(purseEarnings) * 100);
      if (!purseHorseId) throw new Error("Pick a horse.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(purseDate)) throw new Error("Use the race date, like 2026-12-01.");
      if (!Number.isFinite(earningsCents) || earningsCents < 0) throw new Error("Enter this horse's earnings.");
      const preview = await billing.previewPurse({ horseId: purseHorseId, earningsCents });
      setPending({
        kind: "purse",
        title: "Save this purse split?",
        summary: `${preview.note} ${creditBill ? "Each owner's net will be credited to the bill." : "The bill will not be credited."} Nothing is saved until you confirm.`,
        confirmLabel: creditBill ? "Save and credit the bill" : "Save purse start",
        horseId: purseHorseId,
        raceDate: purseDate,
        track: purseTrack,
        earningsCents,
        creditBill,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That purse split couldn't be previewed.");
    }
  }

  async function previewRecap() {
    setError("");
    try {
      if (!purseHorseId) throw new Error("Pick a horse.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(purseDate)) throw new Error("Use the race date, like 2026-12-01.");
      const startCosts = [
        { category: "race_fees", description: "Entry fee", amountCents: Math.round(Number(entryFee) * 100) },
        { category: "jockey", description: "Jockey fee", amountCents: Math.round(Number(jockeyFee) * 100) },
      ].filter((row) => Number.isInteger(row.amountCents) && row.amountCents > 0);
      const preview = await billing.previewRaceRecap({
        horseId: purseHorseId,
        raceDate: purseDate,
        track: purseTrack,
        finish: recapFinish,
        notes: recapNotes,
        photoName: recapPhoto,
        startCosts,
      });
      setPending({
        kind: "recap",
        title: "Save this race recap?",
        summary: preview.note,
        confirmLabel: "Save race recap",
        horseId: purseHorseId,
        raceDate: purseDate,
        track: purseTrack,
        finish: recapFinish,
        notes: recapNotes,
        photoName: recapPhoto,
        startCosts,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That race recap couldn't be previewed.");
    }
  }

  return (
    <section className="bl-card gx-glass barn-extras" aria-labelledby="barn-extras-h">
      <h2 id="barn-extras-h">Day rates, bills, and late fees</h2>
      <p className="bl-muted">
        {note || "The default day rate is the barn fallback. Laid-up days can use a lower rate. A service, horse, or owner can have a different rate."}
      </p>
      <div className="bl-form">
        <div className="barn-extras-rates">
          <label className="bl-field">
            Default day rate ($)
            <input value={dayRate} onChange={(e) => setDayRate(e.target.value)} inputMode="decimal" placeholder="95" />
          </label>
          <label className="bl-field">
            Lay-up day rate ($)
            <input value={layupRate} onChange={(e) => setLayupRate(e.target.value)} inputMode="decimal" placeholder="Same as default" />
          </label>
          <button type="button" className="btn btn-primary" onClick={previewDayRate}>
            Save default rates
          </button>
        </div>
        <p className="bl-hint">Leave the lay-up rate blank to bill laid-up days at the default day rate. Days a horse is shipped out, claimed, or sold are not billed.</p>
        <div className="barn-extras-overrides">
          <h3>Other day rates</h3>
          {overrides.length === 0 ? (
            <p className="bl-muted">No service, horse, or owner day rates are saved yet. Those rates will list here and override the default when they exist.</p>
          ) : (
            <ul className="bl-list">
              {overrides.map((row) => (
                <li key={`${row.scope}-${row.label}`}>
                  <span className="bl-list-main">
                    <strong>{row.label}</strong>
                    <small>
                      {scopeLabel(row.scope)} · {money(row.rateCents)}
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <label className="bl-field">
          Vet, farrier, or shipping bill
          <textarea value={bill} onChange={(e) => setBill(e.target.value)} rows={3} placeholder="Golden Gate exam $120" />
        </label>
        <div className="bl-actions">
          <button type="button" className="btn btn-quiet" onClick={() => void previewPassThrough()}>
            Save pass-through bill
          </button>
        </div>
        <div className="bl-actions">
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() =>
              setPending({
                kind: "late-fee",
                title: "Save this late-fee rule?",
                summary: "A $25.00 late fee after 5 days. Fees still wait for approval. Nothing is saved until you confirm.",
                confirmLabel: "Save late-fee rule",
              })
            }
          >
            Save $25 late fee after 5 days
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => void previewLateFeeApply("separate")}
          >
            Approve late fees on their own invoices
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => void previewLateFeeApply("next_invoice")}>
            Add late fees to the next invoice
          </button>
          <Link className="btn btn-quiet" to="/workspace/billing/statements">
            Owner statements
          </Link>
        </div>
        {flags.barnRacingBooks ? (
          <div className="barn-extras-purse">
            <h3>Purse ledger</h3>
            <p className="bl-hint">Enter this horse's earnings from the chart. The trainer percent defaults to 10%. Stayblz race results store the race purse, not each horse's earnings.</p>
            <label className="bl-field">
              Horse
              <select value={purseHorseId} onChange={(e) => setPurseHorseId(e.target.value)}>
                {horses.map((horse) => (
                  <option key={horse.id} value={horse.id}>{displayHorseName(horse.name)}</option>
                ))}
              </select>
            </label>
            <label className="bl-field">
              Race date
              <input value={purseDate} onChange={(e) => setPurseDate(e.target.value)} placeholder="2026-12-01" />
            </label>
            <label className="bl-field">
              Track
              <input value={purseTrack} onChange={(e) => setPurseTrack(e.target.value)} placeholder="Golden Gate" />
            </label>
            <label className="bl-field">
              Horse earnings ($)
              <input value={purseEarnings} onChange={(e) => setPurseEarnings(e.target.value)} inputMode="decimal" placeholder="1000" />
            </label>
            <label className="bl-field">
              <input type="checkbox" checked={creditBill} onChange={(e) => setCreditBill(e.target.checked)} />
              Credit each owner's net to the bill
            </label>
            <button type="button" className="btn btn-quiet" onClick={() => void previewPurse()}>
              Preview purse split
            </button>
            <h3>Race recap</h3>
            <p className="bl-hint">Save the finish, notes, and start costs. Start costs become unbilled charges after you confirm.</p>
            <label className="bl-field">
              Finish
              <input value={recapFinish} onChange={(e) => setRecapFinish(e.target.value)} placeholder="2nd" />
            </label>
            <label className="bl-field">
              Notes
              <input value={recapNotes} onChange={(e) => setRecapNotes(e.target.value)} placeholder="Good trip" />
            </label>
            <label className="bl-field">
              Photo name
              <input value={recapPhoto} onChange={(e) => setRecapPhoto(e.target.value)} placeholder="finish.jpg" />
            </label>
            <label className="bl-field">
              Entry fee ($)
              <input value={entryFee} onChange={(e) => setEntryFee(e.target.value)} inputMode="decimal" placeholder="250" />
            </label>
            <label className="bl-field">
              Jockey fee ($)
              <input value={jockeyFee} onChange={(e) => setJockeyFee(e.target.value)} inputMode="decimal" placeholder="150" />
            </label>
            <button type="button" className="btn btn-quiet" onClick={() => void previewRecap()}>
              Preview race recap
            </button>
          </div>
        ) : null}
        <div className="barn-extras-care">
          <h3>Vet and farrier approval</h3>
          <p className="bl-hint">Bills over this amount wait for owner approval. Leave it blank or 0 to save bills as usual.</p>
          <label className="bl-field">
            Approval threshold ($)
            <input value={careThreshold} onChange={(e) => setCareThreshold(e.target.value)} inputMode="decimal" placeholder="200" />
          </label>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => {
              const thresholdCents = Math.round(Number(careThreshold || "0") * 100);
              if (!Number.isFinite(thresholdCents) || thresholdCents < 0) {
                setError("Enter the approval amount.");
                return;
              }
              setPending({
                kind: "care-threshold",
                title: "Save this approval threshold?",
                summary: thresholdCents ? `Vet and farrier bills over ${money(thresholdCents)} wait for owner approval.` : "Vet and farrier bills save as usual.",
                confirmLabel: "Save approval threshold",
                thresholdCents,
              });
            }}
          >
            Save approval threshold
          </button>
          {careApprovals.length ? (
            <ul className="bl-list">
              {careApprovals.map((row) => (
                <li key={row.id}>
                  <span className="bl-list-main">
                    <strong>{row.horseName || "Horse"}</strong>
                    <small>{row.description} · {money(row.costCents)}</small>
                  </span>
                  <button
                    type="button"
                    className="btn btn-quiet"
                    onClick={() =>
                      setPending({
                        kind: "care-approve",
                        title: "Approve this bill?",
                        summary: `${row.horseName || "Horse"}: ${row.description} ${money(row.costCents)}. The charge is saved after you confirm.`,
                        confirmLabel: "Approve bill",
                        approvalId: row.id,
                      })
                    }
                  >
                    Approve bill
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="bl-muted">No vet or farrier bills are waiting for approval.</p>
          )}
        </div>
      </div>
      {pending && (
        <div className="anna-card" role="group" aria-label="Confirm barn billing change">
          <strong>{pending.title}</strong>
          <p>{pending.summary}</p>
          {pending.kind === "apply-late-fees" && pending.rows.length > 0 ? (
            <ul className="bl-list">
              {pending.rows.map((row, index) => (
                <li key={row.invoiceId ?? `${row.number ?? "fee"}-${index}`}>
                  <span className="bl-list-main">
                    <strong>{row.number || row.label || "Invoice"}</strong>
                    <small>
                      {row.clientName || "Client"}
                      {typeof row.amountCents === "number" ? ` · ${money(row.amountCents)}` : ""}
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {pending.kind === "apply-late-fees" && pending.rows.length > 0 ? <p>Total late fees: {money(pending.totalCents)}</p> : null}
          <div className="anna-actions">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void confirmWrite()}>
              {pending.confirmLabel}
            </button>
            <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => setPending(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {error && <p className="bl-error" role="alert">{error}</p>}
    </section>
  );
}
