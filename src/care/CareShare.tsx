import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { community, errorText, type HorseDetail } from "../components/community/api";
import { useFeatureGate } from "../features/flags";
import ClaimOwnership from "./ClaimOwnership";
import CareRecords from "./CareRecords";
import TransferOwnership from "./TransferOwnership";
import CareDate from "./CareDate";
import {
  OWNERSHIP_DISCLAIMER,
  SHARE_PERMISSION,
  SHARE_ROLE,
  SHARE_STATUS,
  care,
  careShare,
  claimStatusFromHorse,
  money,
  type CareShare as Share,
  type SharePermission,
  type ShareRole,
} from "./api";
import "./care.css";

const ROLES: ShareRole[] = ["trainer", "vet", "farrier"];

function when(iso: string) {
  const day = iso.slice(0, 10);
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function fieldLabel(field: string) {
  if (field === "arrived_at") return "Arrival";
  if (field === "left_at") return "Departure";
  if (field === "day_rate_cents") return "Day rate";
  if (field === "permission") return "Permission";
  if (field === "status") return "Access";
  return field;
}

function ShareCard({
  horseId,
  share,
  ownerSide,
  onChange,
}: {
  horseId: string;
  share: Share;
  ownerSide: boolean;
  onChange: (next: Share) => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [arrived, setArrived] = useState(share.arrivedAt ?? "");
  const [left, setLeft] = useState(share.leftAt ?? "");
  const [leaving, setLeaving] = useState(false);
  const [endAccess, setEndAccess] = useState<"view" | "end">("view");
  const [removing, setRemoving] = useState(false);
  const [extra, setExtra] = useState("");
  const [extraDate, setExtraDate] = useState("");
  const [extraAmount, setExtraAmount] = useState("");
  const confirmable = share.events.some((event) => event.canConfirm);

  async function saveStay(body: Record<string, unknown>) {
    setBusy("stay");
    setError("");
    try {
      const result = await careShare.stay(horseId, share.id, body);
      onChange(result.share);
      setArrived(result.share.arrivedAt ?? "");
      setLeft(result.share.leftAt ?? "");
      setLeaving(false);
    } catch (e) {
      setError(errorText(e, "The stay couldn't be saved."));
    } finally {
      setBusy("");
    }
  }

  async function confirm() {
    setBusy("confirm");
    setError("");
    try {
      onChange((await careShare.confirm(horseId, share.id)).share);
    } catch (e) {
      setError(errorText(e, "The stay couldn't be confirmed."));
    } finally {
      setBusy("");
    }
  }

  async function addCharge() {
    const amount = Number(extraAmount);
    if (!extra.trim() || !extraDate || !Number.isFinite(amount) || amount < 0) {
      setError("Enter what the charge is for, the date, and the amount.");
      return;
    }
    setBusy("charge");
    setError("");
    try {
      onChange((await careShare.charge(horseId, share.id, { description: extra.trim(), date: extraDate, amountCents: Math.round(amount * 100) })).share);
      setExtra("");
      setExtraAmount("");
    } catch (e) {
      setError(errorText(e, "The charge couldn't be added."));
    } finally {
      setBusy("");
    }
  }

  async function remove() {
    setBusy("remove");
    setError("");
    try {
      await careShare.remove(horseId, share.id);
      onChange({ ...share, status: "ended" });
      setRemoving(false);
    } catch (e) {
      setError(errorText(e, "Access couldn't be removed."));
    } finally {
      setBusy("");
    }
  }

  return (
    <article className="care-card gx-glass care-share-card">
      <header className="care-share-head">
        <div>
          <h3>{share.name}</h3>
          <p>{SHARE_ROLE[share.role]} · {SHARE_PERMISSION[share.permission]} · {SHARE_STATUS[share.status]}</p>
        </div>
        {ownerSide && share.status !== "ended" && !removing && (
          <button type="button" className="cm-btn" onClick={() => setRemoving(true)}>Remove</button>
        )}
      </header>
      {removing && (
        <div className="care-actions">
          <p>Remove {share.name}? They lose this horse immediately.</p>
          <button type="button" className="cm-btn cm-btn-primary" disabled={busy === "remove"} onClick={() => void remove()}>Remove access</button>
          <button type="button" className="cm-btn" onClick={() => setRemoving(false)}>Keep</button>
        </div>
      )}
      {share.status === "invited" && !ownerSide && (
        <button type="button" className="cm-btn cm-btn-primary" onClick={() => void careShare.accept(horseId, share.id).then((r) => onChange(r.share))}>
          Accept
        </button>
      )}
      <section className="care-stay" aria-label="Stay log">
        <h4>Stay</h4>
        <div className="care-row two">
          <CareDate label="Arrived" value={arrived} onChange={setArrived} />
          <CareDate label="Left" value={left} onChange={setLeft} />
        </div>
        <div className="care-actions">
          <button type="button" className="cm-btn cm-btn-primary" disabled={busy === "stay" || share.status === "ended"} onClick={() => void saveStay({ arrivedAt: arrived, leftAt: left })}>
            Save dates
          </button>
          {ownerSide && share.status === "active" && !leaving && (
            <button type="button" className="cm-btn" onClick={() => setLeaving(true)}>Mark left</button>
          )}
        </div>
        {leaving && (
          <div className="care-pick">
            <p className="care-kicker">After they leave</p>
            <div className="care-options" role="group" aria-label="After they leave">
              <button type="button" className={`care-option${endAccess === "view" ? " is-on" : ""}`} aria-pressed={endAccess === "view"} onClick={() => setEndAccess("view")}>
                <strong>Keep view-only</strong>
              </button>
              <button type="button" className={`care-option${endAccess === "end" ? " is-on" : ""}`} aria-pressed={endAccess === "end"} onClick={() => setEndAccess("end")}>
                <strong>End access</strong>
              </button>
            </div>
            <button type="button" className="cm-btn cm-btn-primary" disabled={busy === "stay"} onClick={() => void saveStay({ leftAt: left || new Date().toISOString().slice(0, 10), endAccess })}>
              Save departure
            </button>
          </div>
        )}
        {share.events.length === 0 ? <p className="care-note">No date changes yet.</p> : (
          <ul className="care-audit">
            {share.events.map((event) => (
              <li key={event.id}>
                {fieldLabel(event.field)}: Changed by {event.changedBy} on {when(event.changedAt)}
                {event.confirmedBy ? ` · Confirmed by ${event.confirmedBy}` : event.needsConfirm ? " · Waiting to confirm" : ""}
              </li>
            ))}
          </ul>
        )}
        {confirmable && (
          <button type="button" className="cm-btn cm-btn-primary" disabled={busy === "confirm"} onClick={() => void confirm()}>
            Confirm
          </button>
        )}
      </section>
      <section className="care-bill" aria-label="Running bill">
        <h4>Running bill</h4>
        <p className="care-note">{share.bill.rule}</p>
        <dl>
          <div><dt>Day rate</dt><dd>{share.dayRateCents == null ? "Not set" : money(share.dayRateCents)}</dd></div>
          <div><dt>Days</dt><dd>{share.bill.days}</dd></div>
          <div><dt>Subtotal</dt><dd>{money(share.bill.subtotalCents)}</dd></div>
          <div><dt>Extras</dt><dd>{money(share.bill.extrasCents)}</dd></div>
          <div><dt>Total</dt><dd>{money(share.bill.totalCents)}</dd></div>
        </dl>
        {share.charges.length > 0 && (
          <ul className="care-audit">
            {share.charges.map((charge) => (
              <li key={charge.id}>{when(charge.date)} · {charge.description} · {money(charge.amountCents)}</li>
            ))}
          </ul>
        )}
        {share.status !== "ended" && (
          <div className="care-extra">
            <label className="cm-field">
              <span>Extra charge</span>
              <input value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Poultice" />
            </label>
            <CareDate label="Charge date" value={extraDate} onChange={setExtraDate} />
            <label className="cm-field">
              <span>Amount (USD)</span>
              <input value={extraAmount} inputMode="decimal" onChange={(e) => setExtraAmount(e.target.value)} placeholder="5.00" />
            </label>
            <button type="button" className="cm-btn" disabled={busy === "charge"} onClick={() => void addCharge()}>Add charge</button>
          </div>
        )}
      </section>
      {error && <p className="cm-error" role="alert">{error}</p>}
    </article>
  );
}

/** Care opens on Share. Claim and Transfer sit in one collapsed section. */
export default function CareSharePage() {
  const { horseId = "" } = useParams();
  const { flags } = useFeatureGate();
  const [horse, setHorse] = useState<HorseDetail | null>(null);
  const [error, setError] = useState("");
  const [panel, setPanel] = useState<"share" | "records">("share");
  const [shares, setShares] = useState<Share[] | null>(null);
  const [canInvite, setCanInvite] = useState(false);
  const [rule, setRule] = useState("");
  const [role, setRole] = useState<ShareRole>("trainer");
  const [permission, setPermission] = useState<SharePermission>("add_records");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [memberId, setMemberId] = useState("");
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [arrived, setArrived] = useState("");
  const [rate, setRate] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [inviteNote, setInviteNote] = useState("");
  const [write, setWrite] = useState(false);
  const [viewer, setViewer] = useState<"lead" | "coowner" | "provider" | null>(null);

  useEffect(() => {
    let live = true;
    community.horse(horseId).then((r) => live && setHorse(r.horse)).catch((e) => live && setError(errorText(e, "This horse isn't available.")));
    care.door(horseId).then((row) => {
      if (!live || !row) return;
      if (row.role === "lead" || row.role === "coowner" || row.role === "provider") setViewer(row.role);
      setWrite(row.canWrite === true);
    }).catch(() => undefined);
    careShare.list(horseId).then((body) => {
      if (!live) return;
      setShares(body.shares);
      setCanInvite(body.canInvite);
      setRule(body.rule);
    }).catch((e) => live && setError(errorText(e, "Sharing isn't available.")));
    return () => {
      live = false;
    };
  }, [horseId]);

  useEffect(() => {
    const q = name.trim();
    if (q.length < 2 || memberId) {
      setPeople([]);
      return;
    }
    const timer = window.setTimeout(() => {
      community.people({ q, page: 1 }).then((body) => {
        const rows = (body.people ?? []).slice(0, 5).map((person) => ({ id: person.id, name: person.name }));
        setPeople(rows);
      }).catch(() => setPeople([]));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [name, memberId]);

  async function invite() {
    setBusy(true);
    setFormError("");
    setInviteNote("");
    const dollars = rate.trim() ? Number(rate) : null;
    if (dollars != null && (!Number.isFinite(dollars) || dollars < 0)) {
      setFormError("Check the day rate.");
      setBusy(false);
      return;
    }
    try {
      const result = await careShare.create(horseId, {
        role,
        permission,
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        memberId: memberId || undefined,
        arrivedAt: arrived || undefined,
        dayRateCents: dollars == null ? undefined : Math.round(dollars * 100),
      });
      setShares((cur) => [result.share, ...(cur ?? [])]);
      setName("");
      setEmail("");
      setPhone("");
      setMemberId("");
      setArrived("");
      setRate("");
      setInviteNote(result.suggestedText || `${result.share.name} is invited. They'll see it under Assigned horses.`);
    } catch (e) {
      setFormError(errorText(e, "The invite couldn't be sent."));
    } finally {
      setBusy(false);
    }
  }

  if (!horse && !error) return <div className="cm care-page"><p role="status">Loading…</p></div>;
  if (!horse) {
    return (
      <div className="cm care-page">
        <section className="care-card gx-glass">
          <h1>Care</h1>
          <p className="cm-error" role="alert">{error || "This horse isn't available."}</p>
          <Link className="cm-btn cm-btn-primary" to="/account/horses">Go to My horses</Link>
        </section>
      </div>
    );
  }

  const ownership = claimStatusFromHorse(horse);
  const lead = viewer === "lead" || (viewer == null && horse.mine && horse.role !== "coowner");
  const open = (shares ?? []).filter((share) => share.status !== "ended");

  return (
    <div className="cm care-page">
      <header className="care-head">
        <p className="care-kicker">Care</p>
        <h1>{horse.name}</h1>
      </header>
      <div className="care-tabs" role="group" aria-label="Care sections">
        <button type="button" aria-pressed={panel === "share"} onClick={() => setPanel("share")}>Share</button>
        <button type="button" aria-pressed={panel === "records"} onClick={() => setPanel("records")}>Records</button>
      </div>
      {panel === "records" && (
        <CareRecords
          horseId={horse.id}
          horseName={horse.name}
          readOnly={!write && viewer !== "lead"}
          readOnlyNote={viewer === "coowner" ? "You can read every care record. Adding a record stays with the lead owner or someone who can add records." : undefined}
        />
      )}
      {panel === "share" && (
        <>
          {canInvite && (
            <section className="care-card gx-glass">
              <h2>Share with your trainer, vet or farrier</h2>
              <p className="care-note">No ownership claim is required. This does not transfer the horse.</p>
              <div className="care-options" role="group" aria-label="Role">
                {ROLES.map((item) => (
                  <button key={item} type="button" className={`care-option${role === item ? " is-on" : ""}`} aria-pressed={role === item} onClick={() => setRole(item)}>
                    <strong>{SHARE_ROLE[item]}</strong>
                  </button>
                ))}
              </div>
              <label className="cm-field">
                <span>Name</span>
                <input value={name} onChange={(e) => { setName(e.target.value); setMemberId(""); }} placeholder="Search a member or type a name" />
              </label>
              {people.length > 0 && (
                <ul className="care-people">
                  {people.map((person) => (
                    <li key={person.id}>
                      <button type="button" className="care-person" aria-pressed={memberId === person.id} onClick={() => { setMemberId(person.id); setName(person.name); setPeople([]); }}>
                        <strong>{person.name}</strong>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="care-row two">
                <label className="cm-field"><span>Email</span><input value={email} inputMode="email" onChange={(e) => setEmail(e.target.value)} /></label>
                <label className="cm-field"><span>Phone</span><input value={phone} inputMode="tel" onChange={(e) => setPhone(e.target.value)} /></label>
              </div>
              <div className="care-options" role="group" aria-label="Permission">
                {(["add_records", "view"] as const).map((item) => (
                  <button key={item} type="button" className={`care-option${permission === item ? " is-on" : ""}`} aria-pressed={permission === item} onClick={() => setPermission(item)}>
                    <strong>{SHARE_PERMISSION[item]}</strong>
                  </button>
                ))}
              </div>
              <div className="care-row two">
                <CareDate label="Arrival date" value={arrived} onChange={setArrived} />
                <label className="cm-field">
                  <span>Day rate (USD)</span>
                  <input value={rate} inputMode="decimal" onChange={(e) => setRate(e.target.value)} placeholder="25.00" />
                </label>
              </div>
              <p className="care-note">{rule || "Counts the arrival day, not the departure day. A stay that is still open counts through today."}</p>
              {formError && <p className="cm-error" role="alert">{formError}</p>}
              {inviteNote && <p className="care-note" role="status">{inviteNote}</p>}
              <button type="button" className="cm-btn cm-btn-primary" disabled={busy} onClick={() => void invite()}>Share horse</button>
            </section>
          )}
          <section aria-label="Access list">
            <h2>Who has this horse</h2>
            {shares === null ? <p role="status">Loading…</p> : open.length === 0 ? (
              <div className="care-card gx-glass">
                <p>Nobody else has this horse yet.</p>
                {canInvite && <p className="care-note">Choose a trainer, vet, or farrier above and share the horse.</p>}
              </div>
            ) : open.map((share) => (
              <ShareCard
                key={share.id}
                horseId={horse.id}
                share={share}
                ownerSide={canInvite}
                onChange={(next) => setShares((cur) => (cur ?? []).map((row) => (row.id === next.id ? next : row)))}
              />
            ))}
          </section>
          {(lead || viewer === "coowner") && (
            <details className="care-fold care-card gx-glass">
              <summary>Ownership & papers</summary>
              <p className="care-note">{horse.disclaimer || OWNERSHIP_DISCLAIMER}</p>
              {lead && flags.ownershipStates && (
                <ClaimOwnership
                  horseId={horse.id}
                  horseName={horse.name}
                  breed={horse.breed}
                  status={ownership}
                  confirmed={!!horse.breedConfirmed || horse.breedConfirmStatus === "confirmed" || !!horse.registryDocumented}
                  onBreed={(patch) => setHorse((cur) => (cur ? { ...cur, ...patch } : cur))}
                  onClaimed={(status) => setHorse((cur) => (cur ? { ...cur, ownershipStatus: status } : cur))}
                />
              )}
              {lead && flags.transfers && (
                <TransferOwnership
                  horseId={horse.id}
                  horseName={horse.name}
                  breed={horse.breed}
                  status={ownership}
                  frozen={horse.ownershipFrozen}
                  confirmed={!!horse.breedConfirmed || horse.breedConfirmStatus === "confirmed" || !!horse.registryDocumented}
                  papersUploadedAbove
                  onBreed={(patch) => setHorse((cur) => (cur ? { ...cur, ...patch } : cur))}
                />
              )}
              {!lead && <p className="care-note">Claim and transfer stay with the lead owner. You can still share this horse.</p>}
            </details>
          )}
        </>
      )}
    </div>
  );
}
