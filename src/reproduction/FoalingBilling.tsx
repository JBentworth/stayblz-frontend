import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../api";
import { zoneDateInput } from "../appTime";
import { stablePhotoUrl } from "../components/stablePhoto";
import { useReproApi } from "./api";
import { isSchemaPending, reproError } from "./errors";
import {
  FOALING_LOCATION_DEFAULT,
  FOALING_RATE_CHIPS,
  MANY_UNBILLED_DAYS,
  activeStays,
  billPreviewThrough,
  billThroughToast,
  categoryLabel,
  chargeStatusLabel,
  checkInMaresFrom,
  centsToDollarInput,
  coveredThroughFieldLabel,
  defaultSettleDate,
  departToast,
  dollarsToCents,
  endOfLastMonth,
  firstUnbilledDay,
  foalingDayRange,
  leftoverAfterPaidThrough,
  mareInitial,
  matchesMareQuery,
  parseBillResult,
  parseCharges,
  parseOverview,
  parseSettleResult,
  settleDateError,
  settlePreviewText,
  settleQuickPicks,
  settleToast,
  unbilledBoardTotal,
  unbilledPillLabel,
  foalingMoney,
  type CheckInMare,
  type FoalingCharge,
  type FoalingPreset,
  type FoalingStay,
} from "./foalingBillingRules";
import { isMareSex, showDay } from "./format";
import { donorMaresFrom } from "./foalingRecipRules";
import FoalingPaidThroughFields from "./FoalingPaidThroughFields";
import FoalingRecipCheckIn from "./FoalingRecipCheckIn";
import { FoalingRecipActions, FoalingRecipBanner, FoalingRecipEditSheet } from "./FoalingRecipCard";
import ReproSheet from "./ReproSheet";
import SchemaNotice from "./SchemaNotice";
import type { Mare } from "./types";
import type { BarnHorse } from "../barnInventory";
import type { BarnClient } from "./service";

type Sheet =
  | { kind: "check-in" }
  | { kind: "recip-new" }
  | { kind: "recip-mare"; mare: CheckInMare }
  | { kind: "recip-stay"; stay: FoalingStay }
  | { kind: "recip-edit"; stay: FoalingStay }
  | { kind: "service"; stay: FoalingStay }
  | { kind: "bill"; stay: FoalingStay }
  | { kind: "settle"; stay: FoalingStay }
  | { kind: "depart"; stay: FoalingStay }
  | null;

export default function FoalingBilling({
  stableId,
  staff,
  mares,
  barn,
}: {
  stableId: string;
  staff: boolean;
  mares: Mare[];
  barn: BarnHorse[];
}) {
  const api = useReproApi(stableId);
  const today = zoneDateInput();
  const [schema, setSchema] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [stays, setStays] = useState<FoalingStay[]>([]);
  const [charges, setCharges] = useState<FoalingCharge[]>([]);
  const [presets, setPresets] = useState<FoalingPreset[]>([]);
  const [canSettle, setCanSettle] = useState(false);
  const [canCheckInRecip, setCanCheckInRecip] = useState(false);
  const [clients, setClients] = useState<BarnClient[]>([]);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [toast, setToast] = useState("");
  const [chargeHorse, setChargeHorse] = useState("all");
  const [busy, setBusy] = useState(false);

  const load = () => {
    if (!stableId || !staff) {
      setLoading(false);
      return;
    }
    setError("");
    setLoading(true);
    Promise.all([
      api.foalingOverview(),
      api.foalingClients().catch(() => ({ clients: [] as BarnClient[] })),
    ])
      .then(([overviewBody, clientBody]) => {
        const overview = parseOverview(overviewBody);
        setSchema(false);
        setStays(overview.stays);
        setCharges(overview.charges);
        setPresets(overview.presets);
        setCanSettle(overview.canSettle);
        setCanCheckInRecip(overview.canCheckInRecip);
        setClients(clientBody.clients ?? []);
      })
      .catch((reason) => {
        if (isSchemaPending(reason)) setSchema(true);
        else setError(reproError(reason, "Foaling board couldn't be loaded just now."));
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [stableId, staff, api]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const boarders = activeStays(stays);
  const unbilledTotal = unbilledBoardTotal(stays);
  const checkInMares = useMemo(
    () =>
      checkInMaresFrom({
        barn,
        mares,
        stays,
        isMare: isMareSex,
        photoFor: (horseId, version) => (version ? stablePhotoUrl(horseId, version) : null),
      }),
    [barn, mares, stays],
  );
  const donorMares = useMemo(
    () => donorMaresFrom({ barn, mares, isMare: isMareSex }),
    [barn, mares],
  );
  const visibleCharges = charges.filter((charge) => chargeHorse === "all" || charge.horseId === chargeHorse);
  const chargeMares = useMemo(() => {
    const map = new Map<string, string>();
    for (const stay of stays) map.set(stay.memberHorseId, stay.horseName);
    for (const charge of charges) {
      if (charge.horseId) map.set(charge.horseId, charge.horseName);
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [stays, charges]);

  const refreshCharges = async (memberHorseId?: string) => {
    const body = await api.foalingCharges(memberHorseId);
    const next = parseCharges(body);
    if (!memberHorseId) setCharges(next);
    else {
      setCharges((current) => [...next, ...current.filter((charge) => charge.horseId !== memberHorseId)]);
    }
  };

  if (!staff) {
    return (
      <section className="rp-alert" role="status">
        <h2>Foaling Billing</h2>
        <p>Only this barn's owner and managers can check mares in, log services, and send board days to Barn Office.</p>
      </section>
    );
  }

  return (
    <div className="fb-page">
      {schema ? (
        <SchemaNotice message="Foaling board stays are not on this database yet. Barn staff should run the Apply reproduction migration workflow in stayblz-backend, then reload this page." />
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
      {schema ? null : (
        <>
          <section className="fb-summary gx-glass" aria-label="Foaling board at a glance">
            <div className="fb-kpis">
              <article className="fb-kpi">
                <span>Active foaling boarders</span>
                <strong>{loading ? "…" : boarders.length}</strong>
              </article>
              <article className="fb-kpi">
                <span>Unbilled board total</span>
                <strong>{loading ? "…" : foalingMoney(unbilledTotal)}</strong>
              </article>
            </div>
            <button type="button" className="rp-btn is-primary fb-checkin" onClick={() => setSheet({ kind: "check-in" })}>
              + Check In Client Mare
            </button>
            <Link className="fb-office" to="/workspace/billing">
              Open Barn Office Invoices →
            </Link>
          </section>

          <section className="fb-section" aria-labelledby="fb-boarders-title">
            <h2 id="fb-boarders-title">Mares on foaling board</h2>
            <p className="fb-help">
              Tap a mare to log a service, bill her days, or check her out.
              {canSettle ? " If her owner already paid outside Stayblz, mark those days paid." : ""}
              {" "}Everything billed here goes to Barn Office.
            </p>
            {loading ? <p className="rp-muted" role="status">Loading foaling board…</p> : null}
            {!loading && boarders.length === 0 ? (
              <div className="fb-empty gx-glass">
                <p>No client mares are on foaling board yet.</p>
                <p className="rp-muted">Tap Check In Client Mare when a mare arrives at {FOALING_LOCATION_DEFAULT}.</p>
              </div>
            ) : null}
            <ul className="fb-cards">
              {boarders.map((stay) => (
                <li key={stay.id} className="fb-card gx-glass">
                  <div className="fb-card-top">
                    <MareAvatar name={stay.horseName} photoUrl={stay.photoUrl} />
                    <div className="fb-card-id">
                      <h3>{stay.horseName}</h3>
                      <p className="fb-meta">
                        {stay.collarNumber ? <span>Collar #{stay.collarNumber}</span> : null}
                        <span className="fb-client">{stay.clientName || "No client yet"}</span>
                      </p>
                      {canCheckInRecip ? <FoalingRecipBanner stay={stay} /> : null}
                    </div>
                    <span className={`rp-pill ${stay.unbilledDays > 0 ? "is-warn" : "is-ok"}`}>
                      {unbilledPillLabel(stay, foalingMoney)}
                    </span>
                  </div>
                  <dl className="fb-facts">
                    <div><dt>Location</dt><dd>{stay.locationName || FOALING_LOCATION_DEFAULT}</dd></div>
                    <div><dt>Arrived</dt><dd>{showDay(stay.arrivedOn)}</dd></div>
                    <div><dt>Daily rate</dt><dd>{foalingMoney(stay.dayRateCents)}/day</dd></div>
                    {coveredThroughFieldLabel(stay, canSettle) ? (
                      <div><dt>{coveredThroughFieldLabel(stay, canSettle)}</dt><dd>{showDay(stay.billedThrough)}</dd></div>
                    ) : null}
                  </dl>
                  {stay.notes ? <p className="fb-note">{stay.notes}</p> : null}
                  <div className="fb-actions">
                    <button type="button" className="rp-btn is-primary" onClick={() => setSheet({ kind: "service", stay })}>
                      + Log Service
                    </button>
                    <button
                      type="button"
                      className="rp-btn"
                      disabled={stay.unbilledDays <= 0 || busy}
                      onClick={() => setSheet({ kind: "bill", stay })}
                    >
                      Bill Days
                    </button>
                    <button type="button" className="rp-btn" onClick={() => setSheet({ kind: "depart", stay })}>
                      Check Out Mare
                    </button>
                  </div>
                  {canSettle ? (
                    <button type="button" className="rp-btn fb-settle" onClick={() => setSheet({ kind: "settle", stay })}>
                      Already paid through…
                    </button>
                  ) : null}
                  <FoalingRecipActions
                    stay={stay}
                    canCheckInRecip={canCheckInRecip}
                    busy={busy}
                    onEdit={() => setSheet({ kind: "recip-edit", stay })}
                    onMark={() => setSheet({ kind: "recip-stay", stay })}
                    onUndo={async () => {
                      setBusy(true);
                      try {
                        await api.undoFoalingRecip(stay.id);
                        setToast(`${stay.horseName} is no longer listed as a recip.`);
                        load();
                      } catch (reason) {
                        setError(reproError(reason, "The recip mark couldn't be undone just now."));
                      } finally {
                        setBusy(false);
                      }
                    }}
                  />
                </li>
              ))}
            </ul>
          </section>

          <section className="fb-section" aria-labelledby="fb-charges-title">
            <div className="fb-charges-head">
              <h2 id="fb-charges-title">Recent charges</h2>
              <div className="rp-field">
                <label htmlFor="fb-charge-mare">Show charges for</label>
                <select
                  id="fb-charge-mare"
                  value={chargeHorse}
                  onChange={(e) => {
                    const next = e.target.value;
                    setChargeHorse(next);
                    void refreshCharges(next === "all" ? undefined : next).catch(() => undefined);
                  }}
                >
                  <option value="all">All mares</option>
                  {chargeMares.map(([id, name]) => (
                    <option key={id} value={id}>{name}</option>
                  ))}
                </select>
              </div>
            </div>
            {!loading && visibleCharges.length === 0 ? (
              <p className="rp-muted">No board or service charges yet.</p>
            ) : (
              <ul className="fb-charges">
                {visibleCharges.map((charge) => (
                  <li key={charge.id} className="fb-charge">
                    <div>
                      <strong>{charge.horseName}</strong>
                      <p className="rp-muted">{charge.description}</p>
                    </div>
                    <div className="fb-charge-side">
                      <span className="rp-pill">{categoryLabel(charge.category)}</span>
                      <span>{showDay(charge.serviceOn)}</span>
                      <strong>{foalingMoney(charge.amountCents)}</strong>
                      <span className={`rp-pill ${chargeStatusLabel(charge.status) === "Invoiced" ? "is-ok" : "is-warn"}`}>
                        {chargeStatusLabel(charge.status)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {sheet?.kind === "check-in" ? (
        <CheckInSheet
          mares={checkInMares}
          clients={clients}
          today={today}
          canSettle={canSettle}
          canCheckInRecip={canCheckInRecip}
          busy={busy}
          onClose={() => setSheet(null)}
          onAddRecip={() => setSheet({ kind: "recip-new" })}
          onMarkRecip={(mare) => setSheet({ kind: "recip-mare", mare })}
          onSave={async (body) => {
            setBusy(true);
            try {
              const payload = { ...body };
              delete payload.horseName;
              await api.startFoalingStay(payload);
              setSheet(null);
              setToast(`${String(body.horseName ?? "Mare")} is checked in for foaling board.`);
              load();
            } finally {
              setBusy(false);
            }
          }}
        />
      ) : null}
      {sheet?.kind === "recip-new" || sheet?.kind === "recip-mare" || sheet?.kind === "recip-stay" ? (
        <FoalingRecipCheckIn
          mode={
            sheet.kind === "recip-mare"
              ? { kind: "mare", mare: sheet.mare }
              : sheet.kind === "recip-stay"
                ? { kind: "stay", stay: sheet.stay }
                : { kind: "new" }
          }
          mares={checkInMares}
          donorMares={donorMares}
          clients={clients}
          today={today}
          canSettle={canSettle}
          busy={busy}
          onClose={() => setSheet(sheet.kind === "recip-stay" ? null : { kind: "check-in" })}
          onPickFromBarn={() => setSheet({ kind: "check-in" })}
          onSave={async (body) => {
            setBusy(true);
            try {
              await api.checkInFoalingRecip(body);
              const name = String(
                sheet.kind === "recip-stay"
                  ? sheet.stay.horseName
                  : sheet.kind === "recip-mare"
                    ? sheet.mare.horseName
                    : body.horseName ?? body.tagNumber ?? "Recip mare",
              );
              setSheet(null);
              setToast(
                sheet.kind === "recip-stay"
                  ? `${name} is marked as a recip.`
                  : `${name} is checked in as a recip.`,
              );
              load();
            } finally {
              setBusy(false);
            }
          }}
        />
      ) : null}
      {sheet?.kind === "recip-edit" ? (
        <FoalingRecipEditSheet
          stay={sheet.stay}
          donorMares={donorMares}
          busy={busy}
          onClose={() => setSheet(null)}
          onSave={async (body) => {
            setBusy(true);
            try {
              await api.patchFoalingRecip(sheet.stay.id, body);
              setSheet(null);
              setToast(`Saved the foal ${sheet.stay.horseName} is carrying.`);
              load();
            } finally {
              setBusy(false);
            }
          }}
        />
      ) : null}
      {sheet?.kind === "service" ? (
        <ServiceSheet
          stay={sheet.stay}
          presets={presets}
          today={today}
          busy={busy}
          onClose={() => setSheet(null)}
          onSave={async (body) => {
            setBusy(true);
            try {
              await api.logFoalingService(body);
              setSheet(null);
              setToast(`Saved ${String(body.label ?? body.description ?? "service")} for ${sheet.stay.horseName}.`);
              load();
            } finally {
              setBusy(false);
            }
          }}
        />
      ) : null}
      {sheet?.kind === "bill" ? (
        <BillSheet
          stay={sheet.stay}
          today={today}
          canSettle={canSettle}
          busy={busy}
          onClose={() => setSheet(null)}
          onMarkPaid={() => setSheet({ kind: "settle", stay: sheet.stay })}
          onConfirm={async (throughDate) => {
            setBusy(true);
            try {
              const preview = billPreviewThrough(sheet.stay, throughDate, today);
              const result = parseBillResult(await api.billFoalingStay(sheet.stay.id, { throughDate }));
              setSheet(null);
              setToast(billThroughToast(result.days, result.charge?.amountCents ?? preview.cents, foalingMoney));
              load();
            } finally {
              setBusy(false);
            }
          }}
        />
      ) : null}
      {sheet?.kind === "settle" ? (
        <SettleSheet
          stay={sheet.stay}
          today={today}
          busy={busy}
          onClose={() => setSheet(null)}
          onSave={async (throughDate) => {
            setBusy(true);
            try {
              const result = parseSettleResult(await api.settleFoalingStay(sheet.stay.id, {
                throughDate,
                expectedBilledThrough: sheet.stay.billedThrough,
              }));
              const leftover = leftoverAfterPaidThrough(result.stay ?? sheet.stay, throughDate, today);
              setSheet(null);
              setToast(settleToast(throughDate, leftover.days, leftover.cents, foalingMoney));
              load();
            } catch (reason) {
              if (reason instanceof ApiError && reason.status === 409) {
                setSheet(null);
                setToast("This stay changed somewhere else. The board was reloaded.");
                load();
                return;
              }
              throw reason;
            } finally {
              setBusy(false);
            }
          }}
        />
      ) : null}
      {sheet?.kind === "depart" ? (
        <DepartSheet
          stay={sheet.stay}
          today={today}
          busy={busy}
          onClose={() => setSheet(null)}
          onConfirm={async (departedOn, billRemaining) => {
            setBusy(true);
            try {
              const result = parseBillResult(await api.departFoalingStay(sheet.stay.id, { departedOn, billRemaining }));
              setSheet(null);
              setToast(departToast(sheet.stay.horseName, result.billed, result.days, result.charge?.amountCents ?? 0, foalingMoney));
              load();
            } finally {
              setBusy(false);
            }
          }}
        />
      ) : null}

      {toast ? <div className="fb-toast gx-glass" role="status">{toast}</div> : null}
    </div>
  );
}

function MareAvatar({ name, photoUrl }: { name: string; photoUrl: string | null }) {
  const [failed, setFailed] = useState(false);
  if (photoUrl && !failed) {
    return <img className="fb-avatar" src={photoUrl} alt="" onError={() => setFailed(true)} />;
  }
  return <span className="fb-avatar is-initial" aria-hidden="true">{mareInitial(name)}</span>;
}

function CheckInSheet({
  mares,
  clients,
  today,
  canSettle,
  canCheckInRecip,
  busy,
  onClose,
  onAddRecip,
  onMarkRecip,
  onSave,
}: {
  mares: CheckInMare[];
  clients: BarnClient[];
  today: string;
  canSettle: boolean;
  canCheckInRecip: boolean;
  busy: boolean;
  onClose: () => void;
  onAddRecip: () => void;
  onMarkRecip: (mare: CheckInMare) => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
}) {
  const [step, setStep] = useState(1);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<CheckInMare | null>(null);
  const [askRecip, setAskRecip] = useState(false);
  const [billingClientId, setBillingClientId] = useState("");
  const [locationName, setLocationName] = useState(FOALING_LOCATION_DEFAULT);
  const [arrivedOn, setArrivedOn] = useState(today);
  const [rateCents, setRateCents] = useState<number | null>(3500);
  const [customRate, setCustomRate] = useState("");
  const [notes, setNotes] = useState("");
  const [alreadyPaid, setAlreadyPaid] = useState<"no" | "yes" | "">("");
  const [settledThrough, setSettledThrough] = useState("");
  const [error, setError] = useState("");
  const visible = mares.filter((mare) => matchesMareQuery(mare, query));
  const customCents = dollarsToCents(customRate);
  const dayRateCents = customRate.trim() ? customCents : rateCents;
  const askPaid = canSettle && !!arrivedOn && arrivedOn < today;
  const totalSteps = askPaid ? 4 : 3;
  const draftStay = {
    arrivedOn,
    billedThrough: null as string | null,
    settleFloor: null as string | null,
    dayRateCents: dayRateCents ?? 0,
  };
  const paidPicks = settleQuickPicks(draftStay, today);

  const pickMare = (mare: CheckInMare) => {
    setPicked(mare);
    setBillingClientId(mare.billingClientId ?? "");
    setAskRecip(canCheckInRecip);
    setStep(canCheckInRecip ? 1 : 2);
    setError("");
  };

  return (
    <ReproSheet title="Check In Client Mare" onClose={onClose} wide>
      <p className="fb-step">Step {step} of {totalSteps}</p>
      {step === 1 && askRecip && picked ? (
        <>
          <p className="fb-help">Is {picked.horseName} carrying her own foal, or is she a recip carrying another mare’s foal?</p>
          <div className="fb-choice" role="group" aria-label="Is she a recip">
            <button
              type="button"
              className="rp-btn is-primary"
              onClick={() => {
                setAskRecip(false);
                setStep(2);
                setError("");
              }}
            >
              She is carrying her own foal
            </button>
            <button type="button" className="rp-btn" onClick={() => onMarkRecip(picked)}>
              She is a recip carrying a foal
            </button>
          </div>
          <div className="rp-actions">
            <button
              type="button"
              className="rp-btn"
              onClick={() => {
                setAskRecip(false);
                setPicked(null);
                setError("");
              }}
            >
              Back
            </button>
          </div>
        </>
      ) : null}
      {step === 1 && !askRecip ? (
        <>
          <p className="fb-help">First, pick the mare who just arrived. Client mares are listed first.</p>
          {canCheckInRecip ? (
            <button type="button" className="rp-btn is-primary fb-add-recip" onClick={onAddRecip}>
              Add a recip mare
            </button>
          ) : null}
          <div className="rp-field">
            <label htmlFor="fb-mare-search">Find a mare</label>
            <input
              id="fb-mare-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Name, collar, or client"
              autoComplete="off"
            />
          </div>
          {visible.length === 0 ? <p className="rp-muted">No mares match that search, or every mare is already checked in.</p> : null}
          <ul className="fb-pick-list">
            {visible.map((mare) => (
              <li key={mare.memberHorseId}>
                <button type="button" className={`fb-pick${mare.ownership === "client" ? " is-client" : ""}`} onClick={() => pickMare(mare)}>
                  <MareAvatar name={mare.horseName} photoUrl={mare.photoUrl} />
                  <span>
                    <strong>{mare.horseName}</strong>
                    <small>
                      {mare.ownership === "client" ? "Client mare" : "Barn mare"}
                      {mare.collarNumber ? ` · Collar #${mare.collarNumber}` : ""}
                      {mare.clientName ? ` · ${mare.clientName}` : ""}
                    </small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {step === 2 && picked ? (
        <>
          <p className="fb-help">Who is the client, and where is {picked.horseName} staying?</p>
          <div className="rp-field">
            <label htmlFor="fb-client">Barn Office client</label>
            <select id="fb-client" value={billingClientId} onChange={(e) => setBillingClientId(e.target.value)}>
              <option value="">{clients.length ? "Choose the client" : "No Barn Office clients yet"}</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>{client.name}</option>
              ))}
            </select>
          </div>
          {!clients.length ? (
            <p className="rp-muted">
              Add the client in <Link to="/workspace/billing/clients">Barn Office Clients</Link> so invoices go to the right person. You can still check her in now.
            </p>
          ) : null}
          <div className="rp-field">
            <label htmlFor="fb-location">Where is she?</label>
            <input id="fb-location" value={locationName} onChange={(e) => setLocationName(e.target.value)} />
          </div>
          <div className="rp-field">
            <label htmlFor="fb-arrived">Arrival date</label>
            <input id="fb-arrived" type="date" value={arrivedOn} onChange={(e) => setArrivedOn(e.target.value)} />
          </div>
          <div className="rp-actions">
            <button
              type="button"
              className="rp-btn"
              onClick={() => {
                if (canCheckInRecip && picked) {
                  setAskRecip(true);
                  setStep(1);
                  return;
                }
                setStep(1);
              }}
            >
              Back
            </button>
            <button
              type="button"
              className="rp-btn is-primary"
              onClick={() => {
                if (clients.length && !billingClientId) {
                  setError("Choose the client who will be billed.");
                  return;
                }
                if (!locationName.trim()) {
                  setError("Tell us where she is staying.");
                  return;
                }
                if (!arrivedOn) {
                  setError("Pick the arrival date.");
                  return;
                }
                setError("");
                setStep(3);
              }}
            >
              Next: set the daily rate
            </button>
          </div>
        </>
      ) : null}
      {step === 3 && picked ? (
        <>
          <p className="fb-help">Set the daily board rate for {picked.horseName}. You can change this later if needed.</p>
          <div className="fb-rates" role="group" aria-label="Quick daily rates">
            {FOALING_RATE_CHIPS.map((cents) => (
              <button
                key={cents}
                type="button"
                className={`rp-chip${rateCents === cents && !customRate.trim() ? " is-on" : ""}`}
                onClick={() => {
                  setRateCents(cents);
                  setCustomRate("");
                }}
              >
                {foalingMoney(cents)}/day
              </button>
            ))}
          </div>
          <div className="rp-field">
            <label htmlFor="fb-custom-rate">Or type a custom daily rate</label>
            <input
              id="fb-custom-rate"
              inputMode="decimal"
              value={customRate}
              onChange={(e) => setCustomRate(e.target.value)}
              placeholder="Dollars per day"
            />
          </div>
          <div className="rp-field">
            <label htmlFor="fb-notes">Note (optional)</label>
            <textarea id="fb-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Stall, feeding, or anything the night watch should know" />
          </div>
          <div className="rp-actions">
            <button type="button" className="rp-btn" onClick={() => setStep(2)}>Back</button>
            <button
              type="button"
              className="rp-btn is-primary"
              disabled={busy || dayRateCents == null}
              onClick={() => {
                if (dayRateCents == null) {
                  setError("Pick a daily rate, or type one in dollars.");
                  return;
                }
                setError("");
                if (askPaid) {
                  setAlreadyPaid("");
                  setSettledThrough(defaultSettleDate(draftStay, today));
                  setStep(4);
                  return;
                }
                void onSave({
                  memberHorseId: picked.memberHorseId,
                  dayRateCents,
                  billingClientId: billingClientId || undefined,
                  arrivedOn,
                  locationName: locationName.trim() || FOALING_LOCATION_DEFAULT,
                  notes: notes.trim() || undefined,
                  reproMareId: picked.reproMareId || undefined,
                  horseName: picked.horseName,
                }).catch((reason) => setError(reproError(reason, "This mare couldn't be checked in just now.")));
              }}
            >
              {askPaid ? "Next: already paid?" : "Start Foaling Board"}
            </button>
          </div>
        </>
      ) : null}
      {step === 4 && picked ? (
        <>
          <p className="fb-help">
            {picked.horseName} arrived {showDay(arrivedOn)}. Has her owner already paid some of those days outside Stayblz?
          </p>
          <div className="fb-choice" role="group" aria-label="Already paid">
            <button
              type="button"
              className={`rp-btn${alreadyPaid === "no" ? " is-primary" : ""}`}
              onClick={() => {
                setAlreadyPaid("no");
                setError("");
              }}
            >
              No, bill from arrival
            </button>
            <button
              type="button"
              className={`rp-btn${alreadyPaid === "yes" ? " is-primary" : ""}`}
              onClick={() => {
                setAlreadyPaid("yes");
                setSettledThrough((current) => current || defaultSettleDate(draftStay, today));
                setError("");
              }}
            >
              Yes, already paid through…
            </button>
          </div>
          {alreadyPaid === "yes" ? (
            <FoalingPaidThroughFields
              stay={draftStay}
              today={today}
              value={settledThrough}
              picks={paidPicks}
              onChange={setSettledThrough}
            />
          ) : null}
          {alreadyPaid === "yes" && settledThrough && !settleDateError(draftStay, settledThrough, today) ? (
            <p className="fb-preview">{settlePreviewText(draftStay, settledThrough, today, foalingMoney)}</p>
          ) : null}
          {alreadyPaid === "no" ? (
            <p className="fb-preview">All days from {showDay(arrivedOn)} will show as unbilled until you bill them.</p>
          ) : null}
          <div className="rp-actions">
            <button type="button" className="rp-btn" onClick={() => setStep(3)}>Back</button>
            <button
              type="button"
              className="rp-btn is-primary"
              disabled={busy || dayRateCents == null || !alreadyPaid}
              onClick={() => {
                if (dayRateCents == null) {
                  setError("Pick a daily rate, or type one in dollars.");
                  return;
                }
                if (alreadyPaid === "yes") {
                  const problem = settleDateError(draftStay, settledThrough, today);
                  if (problem) {
                    setError(problem);
                    return;
                  }
                }
                setError("");
                void onSave({
                  memberHorseId: picked.memberHorseId,
                  dayRateCents,
                  billingClientId: billingClientId || undefined,
                  arrivedOn,
                  locationName: locationName.trim() || FOALING_LOCATION_DEFAULT,
                  notes: notes.trim() || undefined,
                  reproMareId: picked.reproMareId || undefined,
                  horseName: picked.horseName,
                  settledThrough: alreadyPaid === "yes" ? settledThrough : undefined,
                }).catch((reason) => setError(reproError(reason, "This mare couldn't be checked in just now.")));
              }}
            >
              Start Foaling Board
            </button>
          </div>
        </>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
    </ReproSheet>
  );
}

function ServiceSheet({
  stay,
  presets,
  today,
  busy,
  onClose,
  onSave,
}: {
  stay: FoalingStay;
  presets: FoalingPreset[];
  today: string;
  busy: boolean;
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
}) {
  const tiles = presets.length ? presets : [];
  const [preset, setPreset] = useState<FoalingPreset | null>(null);
  const [amount, setAmount] = useState("");
  const [serviceOn, setServiceOn] = useState(today);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const choose = (item: FoalingPreset) => {
    setPreset(item);
    setAmount(centsToDollarInput(item.unitCents));
    setNote(item.custom ? "" : item.description || item.label);
    setError("");
  };

  return (
    <ReproSheet title={`Log a service for ${stay.horseName}`} onClose={onClose} wide>
      {!preset ? (
        <>
          <p className="fb-help">Tap the service you just did. You can change the price on the next screen.</p>
          <div className="fb-presets">
            {tiles.map((item) => (
              <button key={item.id} type="button" className="fb-preset" onClick={() => choose(item)}>
                <strong>{item.label}</strong>
                <span>{item.unitCents == null ? "Type the price" : foalingMoney(item.unitCents)}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <p className="fb-help">Check the price, date, and note, then save the charge for {stay.clientName || "this client"}.</p>
          <div className="rp-field">
            <label htmlFor="fb-service-amount">Price in dollars</label>
            <input id="fb-service-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="rp-field">
            <label htmlFor="fb-service-on">Service date</label>
            <input id="fb-service-on" type="date" value={serviceOn} onChange={(e) => setServiceOn(e.target.value)} />
          </div>
          <div className="rp-field">
            <label htmlFor="fb-service-note">{preset.custom ? "What was the service?" : "Note"}</label>
            <input id="fb-service-note" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div className="rp-actions">
            <button type="button" className="rp-btn" onClick={() => setPreset(null)}>Back</button>
            <button
              type="button"
              className="rp-btn is-primary"
              disabled={busy}
              onClick={() => {
                const amountCents = dollarsToCents(amount);
                const label = note.trim() || preset.label;
                if (amountCents == null) {
                  setError("Type the price in dollars.");
                  return;
                }
                if (preset.custom && !note.trim()) {
                  setError("Tell us what the custom service was.");
                  return;
                }
                setError("");
                void onSave({
                  memberHorseId: stay.memberHorseId,
                  presetId: preset.id,
                  category: preset.category,
                  description: label,
                  label,
                  amountCents,
                  unitCents: amountCents,
                  quantity: 1,
                  serviceOn,
                  billingClientId: stay.billingClientId || undefined,
                  boardingStayId: stay.id,
                }).catch((reason) => setError(reproError(reason, "This charge couldn't be saved just now.")));
              }}
            >
              Save Charge
            </button>
          </div>
        </>
      )}
      {error ? <p role="alert">{error}</p> : null}
    </ReproSheet>
  );
}

function SettleSheet({
  stay,
  today,
  busy,
  onClose,
  onSave,
}: {
  stay: FoalingStay;
  today: string;
  busy: boolean;
  onClose: () => void;
  onSave: (throughDate: string | null) => Promise<void>;
}) {
  const [throughDate, setThroughDate] = useState(defaultSettleDate(stay, today));
  const [error, setError] = useState("");
  const picks = settleQuickPicks(stay, today);
  const problem = settleDateError(stay, throughDate, today);
  const preview = !problem ? settlePreviewText(stay, throughDate, today, foalingMoney) : "";
  const canClear = !!stay.billedThrough && !stay.settleFloor;
  const coveredLabel = coveredThroughFieldLabel(stay, true);

  return (
    <ReproSheet title={`Already paid through for ${stay.horseName}`} onClose={onClose}>
      <p className="fb-help">
        Use this when her owner already paid outside Stayblz. Stayblz will mark those days paid and will not create a charge.
      </p>
      {coveredLabel ? <p className="rp-muted">Currently {coveredLabel.toLowerCase()} {showDay(stay.billedThrough)}.</p> : null}
      {stay.settleFloor ? (
        <p className="rp-muted">Days already billed in Stayblz go through {showDay(stay.settleFloor)}. The date can't go before that.</p>
      ) : null}
      <FoalingPaidThroughFields stay={stay} today={today} value={throughDate} picks={picks} onChange={setThroughDate} />
      {preview ? <p className="fb-preview">{preview}</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      <div className="rp-actions">
        <button type="button" className="rp-btn" onClick={onClose}>Not now</button>
        <button
          type="button"
          className="rp-btn is-primary"
          disabled={busy || !!problem || !throughDate}
          onClick={() => {
            const nextProblem = settleDateError(stay, throughDate, today);
            if (nextProblem) {
              setError(nextProblem);
              return;
            }
            setError("");
            void onSave(throughDate).catch((reason) => setError(reproError(reason, "Those paid days couldn't be saved just now.")));
          }}
        >
          Save paid-through date
        </button>
      </div>
      {canClear ? (
        <button
          type="button"
          className="rp-btn fb-clear"
          disabled={busy}
          onClick={() => {
            setError("");
            void onSave(null).catch((reason) => setError(reproError(reason, "The paid-through date couldn't be cleared just now.")));
          }}
        >
          Clear paid-through date
        </button>
      ) : null}
    </ReproSheet>
  );
}

function BillSheet({
  stay,
  today,
  canSettle,
  busy,
  onClose,
  onMarkPaid,
  onConfirm,
}: {
  stay: FoalingStay;
  today: string;
  canSettle: boolean;
  busy: boolean;
  onClose: () => void;
  onMarkPaid: () => void;
  onConfirm: (throughDate: string) => Promise<void>;
}) {
  const firstDay = firstUnbilledDay(stay);
  const lastMonth = endOfLastMonth(today);
  const lastMonthOk = !!lastMonth && lastMonth >= firstDay && lastMonth <= today;
  const [throughDate, setThroughDate] = useState(today);
  const [error, setError] = useState("");
  const preview = billPreviewThrough(stay, throughDate, today);
  const dayWord = preview.days === 1 ? "1 day" : `${preview.days} days`;
  const manyDays = stay.unbilledDays > MANY_UNBILLED_DAYS;

  return (
    <ReproSheet title={`Bill days for ${stay.horseName}`} onClose={onClose}>
      {canSettle && manyDays ? (
        <div className="fb-warn">
          <p>
            {stay.horseName} has {stay.unbilledDays} unbilled days. If her owner already paid some of those days, mark them paid first so you don't bill months by accident.
          </p>
          <button type="button" className="rp-btn" onClick={onMarkPaid}>Already paid through…</button>
        </div>
      ) : null}
      <p className="fb-help">Pick the last day to bill. The default is today. Monthly board can stop at the end of last month.</p>
      <div className="fb-rates" role="group" aria-label="Bill-through quick picks">
        <button
          type="button"
          className={`rp-chip${throughDate === today ? " is-on" : ""}`}
          onClick={() => setThroughDate(today)}
        >
          Today
        </button>
        {lastMonthOk ? (
          <button
            type="button"
            className={`rp-chip${throughDate === lastMonth ? " is-on" : ""}`}
            onClick={() => setThroughDate(lastMonth)}
          >
            End of last month
          </button>
        ) : null}
      </div>
      <div className="rp-field">
        <label htmlFor="fb-bill-through">Bill through</label>
        <input
          id="fb-bill-through"
          type="date"
          value={throughDate}
          min={firstDay}
          max={today}
          onChange={(e) => setThroughDate(e.target.value)}
        />
      </div>
      <p className="fb-help">
        This will add <strong>{dayWord}</strong> of foaling board for {stay.horseName} — <strong>{foalingMoney(preview.cents)}</strong> — to Barn Office billing.
      </p>
      <p className="rp-muted">
        {preview.start && preview.end
          ? `${foalingDayRange(preview.start, preview.end)} at ${foalingMoney(stay.dayRateCents)}/day.`
          : "No days to bill for that date."}
      </p>
      {error ? <p role="alert">{error}</p> : null}
      <div className="rp-actions">
        <button type="button" className="rp-btn" onClick={onClose}>Not now</button>
        <button
          type="button"
          className="rp-btn is-primary"
          disabled={busy || preview.days <= 0 || !throughDate}
          onClick={() => {
            setError("");
            void onConfirm(throughDate).catch((reason) => setError(reproError(reason, "Those days couldn't be billed just now.")));
          }}
        >
          Yes, bill these days
        </button>
      </div>
    </ReproSheet>
  );
}

function DepartSheet({
  stay,
  today,
  busy,
  onClose,
  onConfirm,
}: {
  stay: FoalingStay;
  today: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: (departedOn: string, billRemaining: boolean) => Promise<void>;
}) {
  const [departedOn, setDepartedOn] = useState(today);
  const [billRemaining, setBillRemaining] = useState(true);
  const [error, setError] = useState("");
  return (
    <ReproSheet title={`Check Out ${stay.horseName}`} onClose={onClose}>
      <p className="fb-help">Pick the day she leaves. Remaining board days can go to Barn Office automatically.</p>
      <div className="rp-field">
        <label htmlFor="fb-departed">Departure date</label>
        <input id="fb-departed" type="date" value={departedOn} min={stay.arrivedOn} onChange={(e) => setDepartedOn(e.target.value)} />
      </div>
      <label className="fb-check">
        <input type="checkbox" checked={billRemaining} onChange={(e) => setBillRemaining(e.target.checked)} />
        Bill remaining days automatically
      </label>
      {billRemaining && stay.unbilledDays > 0 ? (
        <p className="rp-muted">This will add {stay.unbilledDays === 1 ? "1 day" : `${stay.unbilledDays} days`} ({foalingMoney(stay.unbilledBoardCents)}) if she leaves today.</p>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
      <div className="rp-actions">
        <button type="button" className="rp-btn" onClick={onClose}>Keep her here</button>
        <button
          type="button"
          className="rp-btn is-primary"
          disabled={busy || !departedOn}
          onClick={() => {
            setError("");
            void onConfirm(departedOn, billRemaining).catch((reason) => setError(reproError(reason, "This mare couldn't be checked out just now.")));
          }}
        >
          Check Out Mare
        </button>
      </div>
    </ReproSheet>
  );
}
