import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  FOALING_LOCATION_DEFAULT,
  FOALING_RATE_CHIPS,
  defaultSettleDate,
  dollarsToCents,
  foalingMoney,
  settleDateError,
  settlePreviewText,
  settleQuickPicks,
  type CheckInMare,
  type FoalingStay,
} from "./foalingBillingRules";
import {
  emptyRecipCross,
  newRecipIdempotencyKey,
  recipConflictHelp,
  recipCrossError,
  recipCrossPayload,
  recipHorseFields,
  type DonorMareChoice,
  type RecipCrossDraft,
} from "./foalingRecipRules";
import { reproError } from "./errors";
import { showDay } from "./format";
import FoalingPaidThroughFields from "./FoalingPaidThroughFields";
import FoalingRecipFields from "./FoalingRecipFields";
import ReproSheet from "./ReproSheet";
import type { BarnClient } from "./service";

type Mode =
  | { kind: "new" }
  | { kind: "mare"; mare: CheckInMare }
  | { kind: "stay"; stay: FoalingStay };

export default function FoalingRecipCheckIn({
  mode,
  mares,
  donorMares,
  clients,
  today,
  canSettle,
  busy,
  onClose,
  onSave,
}: {
  mode: Mode;
  mares: CheckInMare[];
  donorMares: DonorMareChoice[];
  clients: BarnClient[];
  today: string;
  canSettle: boolean;
  busy: boolean;
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
}) {
  const stay = mode.kind === "stay" ? mode.stay : null;
  const mare = mode.kind === "mare" ? mode.mare : null;
  const knownName = stay?.horseName || mare?.horseName || "";
  const knownHorseId = stay?.memberHorseId || mare?.memberHorseId || "";
  const [step, setStep] = useState(mode.kind === "new" ? 1 : mode.kind === "stay" ? 4 : 2);
  const [nameOrTag, setNameOrTag] = useState(knownName);
  const [pickedBarn, setPickedBarn] = useState<CheckInMare | null>(mare);
  const [billingClientId, setBillingClientId] = useState(stay?.billingClientId || mare?.billingClientId || "");
  const [locationName, setLocationName] = useState(stay?.locationName || FOALING_LOCATION_DEFAULT);
  const [arrivedOn, setArrivedOn] = useState(stay?.arrivedOn || today);
  const [rateCents, setRateCents] = useState<number | null>(stay?.dayRateCents ?? 3500);
  const [customRate, setCustomRate] = useState("");
  const [notes, setNotes] = useState(stay?.notes || "");
  const [cross, setCross] = useState<RecipCrossDraft>(emptyRecipCross());
  const [alreadyPaid, setAlreadyPaid] = useState<"no" | "yes" | "">("");
  const [settledThrough, setSettledThrough] = useState("");
  const [error, setError] = useState("");
  const [reuseReady, setReuseReady] = useState(false);
  const [reuseHorse, setReuseHorse] = useState(false);
  const [idempotencyKey] = useState(newRecipIdempotencyKey);
  const customCents = dollarsToCents(customRate);
  const dayRateCents = customRate.trim() ? customCents : rateCents;
  const askPaid = !stay && canSettle && !!arrivedOn && arrivedOn < today;
  const firstStep = mode.kind === "new" ? 1 : mode.kind === "stay" ? 4 : 2;
  const lastStep = askPaid ? 5 : 4;
  const shownStep = step - firstStep + 1;
  const totalSteps = lastStep - firstStep + 1;
  const recipName = pickedBarn?.horseName || knownName || nameOrTag.trim() || "this recip";
  const recipHorseId = pickedBarn?.memberHorseId || knownHorseId || null;
  const barnMatches = useMemo(() => {
    const needle = nameOrTag.trim().toLowerCase();
    if (!needle) return mares.slice(0, 6);
    return mares.filter((item) =>
      [item.horseName, item.collarNumber ?? "", item.clientName].some((value) => value.toLowerCase().includes(needle)),
    ).slice(0, 6);
  }, [mares, nameOrTag]);
  const draftStay = {
    arrivedOn,
    billedThrough: stay?.billedThrough ?? null,
    settleFloor: stay?.settleFloor ?? null,
    dayRateCents: dayRateCents ?? 0,
  };
  const paidPicks = settleQuickPicks(draftStay, today);

  const title =
    mode.kind === "stay"
      ? `Mark ${stay?.horseName ?? "mare"} as a recip`
      : mode.kind === "mare"
        ? `Check in ${mare?.horseName ?? "recip"} as a recip`
        : "Add a recip mare";

  const submit = async (settled?: string, reuse = reuseHorse) => {
    const problem = recipCrossError(cross, recipHorseId);
    if (problem) {
      setError(problem);
      return;
    }
    if (!stay && dayRateCents == null) {
      setError("Pick a daily rate, or type one in dollars.");
      return;
    }
    const body: Record<string, unknown> = {
      ...recipCrossPayload(cross),
      idempotencyKey,
    };
    if (stay) {
      body.stayId = stay.id;
      body.memberHorseId = stay.memberHorseId;
    } else if (recipHorseId) {
      body.memberHorseId = recipHorseId;
      body.reuseHorse = true;
    } else {
      Object.assign(body, recipHorseFields(nameOrTag));
      if (reuse) {
        const match = mares.find((item) => item.horseName.trim().toLowerCase() === nameOrTag.trim().toLowerCase()
          || (item.collarNumber && item.collarNumber === nameOrTag.trim().replace(/^#/, "")));
        if (match) body.memberHorseId = match.memberHorseId;
        body.reuseHorse = true;
      }
    }
    if (!stay) {
      body.dayRateCents = dayRateCents;
      body.arrivedOn = arrivedOn;
      body.locationName = locationName.trim() || FOALING_LOCATION_DEFAULT;
      if (notes.trim()) body.notes = notes.trim();
    }
    if (billingClientId) body.billingClientId = billingClientId;
    if (settled) body.settledThrough = settled;
    setError("");
    setReuseReady(false);
    try {
      await onSave(body);
    } catch (reason) {
      const conflict = recipConflictHelp(reason);
      if (conflict) {
        setError(conflict.message);
        setReuseReady(conflict.reuse);
        return;
      }
      setError(reproError(reason, "This recip couldn't be checked in just now."));
    }
  };

  return (
    <ReproSheet title={title} onClose={onClose} wide>
      {totalSteps > 1 ? <p className="fb-step">Step {shownStep} of {totalSteps}</p> : null}
      {step === 1 ? (
        <>
          <p className="fb-help">Type the recip mare’s barn name or tag number. If she is already in the barn, pick her from the list.</p>
          <div className="rp-field">
            <label htmlFor="fb-recip-name">Recip mare name or tag</label>
            <input
              id="fb-recip-name"
              value={nameOrTag}
              onChange={(e) => {
                setNameOrTag(e.target.value);
                setPickedBarn(null);
              }}
              placeholder="Name or tag number"
              autoComplete="off"
            />
          </div>
          {barnMatches.length ? (
            <ul className="fb-pick-list">
              {barnMatches.map((item) => (
                <li key={item.memberHorseId}>
                  <button
                    type="button"
                    className={`fb-pick${pickedBarn?.memberHorseId === item.memberHorseId ? " is-client" : ""}`}
                    onClick={() => {
                      setPickedBarn(item);
                      setNameOrTag(item.horseName);
                      setBillingClientId(item.billingClientId ?? billingClientId);
                      setError("");
                    }}
                  >
                    <span className="fb-avatar is-initial" aria-hidden="true">{item.horseName.trim().charAt(0).toUpperCase() || "M"}</span>
                    <span>
                      <strong>{item.horseName}</strong>
                      <small>
                        {item.ownership === "client" ? "Client mare" : "Barn mare"}
                        {item.collarNumber ? ` · Collar #${item.collarNumber}` : ""}
                      </small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="rp-actions">
            <button type="button" className="rp-btn" onClick={onClose}>Back</button>
            <button
              type="button"
              className="rp-btn is-primary"
              onClick={() => {
                if (!nameOrTag.trim() && !pickedBarn) {
                  setError("Give the recip mare’s barn name or tag.");
                  return;
                }
                setError("");
                setStep(2);
              }}
            >
              Next: who owns the foal
            </button>
          </div>
        </>
      ) : null}
      {step === 2 ? (
        <>
          <p className="fb-help">Who is the client who owns the foal {recipName} is carrying?</p>
          <div className="rp-field">
            <label htmlFor="fb-recip-client">Barn Office client</label>
            <select id="fb-recip-client" value={billingClientId} onChange={(e) => setBillingClientId(e.target.value)}>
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
            <label htmlFor="fb-recip-location">Where is she?</label>
            <input id="fb-recip-location" value={locationName} onChange={(e) => setLocationName(e.target.value)} />
          </div>
          <div className="rp-field">
            <label htmlFor="fb-recip-arrived">Arrival date</label>
            <input id="fb-recip-arrived" type="date" value={arrivedOn} onChange={(e) => setArrivedOn(e.target.value)} />
          </div>
          <div className="rp-actions">
            <button type="button" className="rp-btn" onClick={() => (mode.kind === "new" ? setStep(1) : onClose())}>Back</button>
            <button
              type="button"
              className="rp-btn is-primary"
              onClick={() => {
                if (clients.length && !billingClientId) {
                  setError("Choose the client who owns the foal.");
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
      {step === 3 ? (
        <>
          <p className="fb-help">Set the daily board rate for {recipName}.</p>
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
            <label htmlFor="fb-recip-custom-rate">Or type a custom daily rate</label>
            <input
              id="fb-recip-custom-rate"
              inputMode="decimal"
              value={customRate}
              onChange={(e) => setCustomRate(e.target.value)}
              placeholder="Dollars per day"
            />
          </div>
          <div className="rp-field">
            <label htmlFor="fb-recip-notes">Note (optional)</label>
            <textarea id="fb-recip-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Stall, feeding, or anything the night watch should know" />
          </div>
          <div className="rp-actions">
            <button type="button" className="rp-btn" onClick={() => setStep(2)}>Back</button>
            <button
              type="button"
              className="rp-btn is-primary"
              disabled={dayRateCents == null}
              onClick={() => {
                if (dayRateCents == null) {
                  setError("Pick a daily rate, or type one in dollars.");
                  return;
                }
                setError("");
                setStep(4);
              }}
            >
              Next: the foal she is carrying
            </button>
          </div>
        </>
      ) : null}
      {step === 4 ? (
        <>
          {mode.kind === "stay" ? (
            <>
              <p className="fb-help">{stay?.horseName} is already on foaling board. Tell us which foal she is carrying.</p>
              <div className="rp-field">
                <label htmlFor="fb-recip-stay-client">Client who owns the foal</label>
                <select id="fb-recip-stay-client" value={billingClientId} onChange={(e) => setBillingClientId(e.target.value)}>
                  <option value="">{clients.length ? "Choose the client" : "No Barn Office clients yet"}</option>
                  {clients.map((client) => (
                    <option key={client.id} value={client.id}>{client.name}</option>
                  ))}
                </select>
              </div>
            </>
          ) : null}
          <FoalingRecipFields
            draft={cross}
            donorMares={donorMares}
            excludeHorseId={recipHorseId}
            onChange={setCross}
          />
          <div className="rp-actions">
            <button type="button" className="rp-btn" onClick={() => (mode.kind === "stay" ? onClose() : setStep(3))}>Back</button>
            <button
              type="button"
              className="rp-btn is-primary"
              disabled={busy}
              onClick={() => {
                const problem = recipCrossError(cross, recipHorseId);
                if (problem) {
                  setError(problem);
                  return;
                }
                setError("");
                if (askPaid) {
                  setAlreadyPaid("");
                  setSettledThrough(defaultSettleDate(draftStay, today));
                  setStep(5);
                  return;
                }
                void submit();
              }}
            >
              {askPaid ? "Next: already paid?" : mode.kind === "stay" ? "Save recip details" : "Check in recip mare"}
            </button>
          </div>
        </>
      ) : null}
      {step === 5 ? (
        <>
          <p className="fb-help">
            {recipName} arrived {showDay(arrivedOn)}. Has the owner already paid some of those days outside Stayblz?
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
            <button type="button" className="rp-btn" onClick={() => setStep(4)}>Back</button>
            <button
              type="button"
              className="rp-btn is-primary"
              disabled={busy || !alreadyPaid}
              onClick={() => {
                if (alreadyPaid === "yes") {
                  const problem = settleDateError(draftStay, settledThrough, today);
                  if (problem) {
                    setError(problem);
                    return;
                  }
                }
                void submit(alreadyPaid === "yes" ? settledThrough : undefined);
              }}
            >
              Check in recip mare
            </button>
          </div>
        </>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
      {reuseReady ? (
        <button
          type="button"
          className="rp-btn is-primary"
          disabled={busy}
          onClick={() => {
            setReuseHorse(true);
            void submit(alreadyPaid === "yes" ? settledThrough : undefined, true);
          }}
        >
          Use her again
        </button>
      ) : null}
    </ReproSheet>
  );
}
