import { useEffect, useState, type FormEvent } from "react";
import { SEX_LABELS, errorText, type HorseDetail } from "../components/community/api";
import { lockedBreed } from "../care/api";
import { useFeatures } from "../features/flags";
import PhotoTiles from "./PhotoTiles";
import { REG_ANGLES, patchRegistrationPhotos, useRegistrationPhotos } from "./registrationPhotoStore";
import {
  AQHA_RUSH_USD,
  AQHA_MEMBERSHIP_USD,
  AQHA_SHIPPING,
  aqhaPrices,
  membershipStatus,
  memberships,
  renewHref,
  renewLabel,
  type RegistryMembership,
} from "./memberships";
import {
  FILING_LABEL,
  PHOTO_SLOTS,
  REQUIRED_PHOTO_SLOTS,
  ageMonths,
  feeHref,
  registryFilings,
  wantsPhotos,
  type FilingStatus,
  type RegistryDocument,
  type RegistryFiling,
} from "./api";

const ORDER: FilingStatus[] = ["draft", "ready_to_sign", "submitted", "confirmed"];

/** A prefilled registry form. The owner reviews it, checks photos and markings, then marks it submitted. */
export default function FilingDraft({
  horse,
  doc,
  onClose,
}: {
  horse: HorseDetail;
  doc: RegistryDocument;
  onClose: () => void;
}) {
  const breed = lockedBreed(horse.breed);
  const [draft, setDraft] = useState<Record<string, string>>({
    name: horse.name,
    sex: horse.sex ? SEX_LABELS[horse.sex] : "",
    color: horse.color,
    foaledYear: horse.foaledYear ? String(horse.foaledYear) : "",
    sire: horse.sire,
    dam: horse.dam,
    location: horse.location,
    owner: horse.owner.name,
    markings: "",
    aqhaId: "",
  });
  const [photos, setPhotos] = useState<Record<string, File | undefined>>({});
  const sharedPhotos = useRegistrationPhotos(horse.id);
  const features = useFeatures();
  const [markingsConfirmed, setMarkingsConfirmed] = useState(false);
  const [filing, setFiling] = useState<RegistryFiling | null>(null);
  const [status, setStatus] = useState<FilingStatus>("draft");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [membership, setMembership] = useState<RegistryMembership | null>(null);
  const [speed, setSpeed] = useState<"regular" | "rush">("regular");
  const [shipping, setShipping] = useState<(typeof AQHA_SHIPPING)[number]["id"]>("none");
  const months = ageMonths(horse.foaledYear);
  const prices = breed === "quarter_horse" ? aqhaPrices(doc.id, months) : null;
  const standing = membership?.memberId ? membershipStatus(membership.expiresOn) : null;
  const memberRate = !standing || standing === "current";
  const renew = standing === "lapsed" || standing === "expiring";

  useEffect(() => {
    if (breed !== "quarter_horse") return;
    let live = true;
    memberships
      .list()
      .then((body) => {
        if (!live) return;
        setMembership((body.memberships ?? []).find((row) => row.registry === "AQHA") ?? null);
      })
      .catch(() => live && setMembership(null));
    return () => {
      live = false;
    };
  }, [breed]);
  useEffect(() => {
    setPhotos((current) => {
      let changed = false;
      const next = { ...current };
      for (const angle of REG_ANGLES) {
        const file = sharedPhotos.slots[angle].file;
        if (file && current[angle] !== file) {
          next[angle] = file;
          changed = true;
        }
      }
      return changed ? next : current;
    });
    if (sharedPhotos.confirmed && sharedPhotos.draft.trim()) {
      setDraft((current) => (current.markings === sharedPhotos.draft ? current : { ...current, markings: sharedPhotos.draft }));
      setMarkingsConfirmed(true);
    }
  }, [sharedPhotos]);
  const photosNeeded = wantsPhotos(doc);
  const slotsReady = !photosNeeded || REQUIRED_PHOTO_SLOTS.every(([id]) => photos[id]);
  const ready = markingsConfirmed && slotsReady;

  function setField(key: string, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (!breed || busy) return;
    setBusy(true);
    setError("");
    try {
      const next = ready ? "ready_to_sign" : "draft";
      const result = await registryFilings.save(horse.id, {
        documentId: doc.id,
        draft,
        markingsConfirmed,
        photoSlots: Object.keys(photos),
      });
      setFiling({ ...result.filing, status: result.filing.status || next });
      setStatus(result.filing.status || next);
    } catch (e) {
      setError(errorText(e, "The draft couldn't be saved."));
    } finally {
      setBusy(false);
    }
  }

  async function markSubmitted() {
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      const current = filing ?? (await registryFilings.save(horse.id, {
        documentId: doc.id,
        draft,
        markingsConfirmed,
        photoSlots: Object.keys(photos),
      })).filing;
      const result = await registryFilings.submit(horse.id, current.id);
      setFiling(result.filing);
      setStatus(result.filing.status || "submitted");
    } catch (e) {
      setError(errorText(e, "This couldn't be marked submitted."));
    } finally {
      setBusy(false);
    }
  }

  async function attach(file: File | null) {
    if (!file || !filing || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await registryFilings.confirmation(horse.id, filing.id, file, file.type || "application/octet-stream");
      setFiling(result.filing);
      setStatus(result.filing.status || "confirmed");
    } catch (e) {
      setError(errorText(e, "The confirmation couldn't be attached."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="care-card gx-glass" onSubmit={(e) => void save(e)} aria-labelledby="reg-draft-title">
      <div>
        <p className="care-kicker">{doc.registry}</p>
        <h3 id="reg-draft-title">{doc.document}</h3>
      </div>
      <p className="care-note">Review the details from {horse.name}'s profile, then sign and file it with {doc.registry}. Stayblz does not send it.</p>
      <ol className="care-steps" aria-label="Filing status">
        {ORDER.map((value) => (
          <li key={value} className={value === status ? "is-now" : ORDER.indexOf(value) < ORDER.indexOf(status) ? "is-done" : undefined} aria-current={value === status ? "step" : undefined}>
            <span>{FILING_LABEL[value]}</span>
          </li>
        ))}
      </ol>
      <div className="care-row two">
        {(
          [
            ["name", "Horse"],
            ["sex", "Sex"],
            ["color", "Color"],
            ["foaledYear", "Foaled"],
            ["sire", "Sire"],
            ["dam", "Dam"],
            ["location", "Foaled in"],
            ["owner", "Owner"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="cm-field">
            <span>{label}</span>
            <input value={draft[key] ?? ""} onChange={(e) => setField(key, e.target.value)} />
          </label>
        ))}
      </div>
      {breed === "quarter_horse" && (
        <label className="cm-field">
          <span>AQHA ID</span>
          <input value={draft.aqhaId ?? ""} onChange={(e) => setField("aqhaId", e.target.value)} autoComplete="off" />
        </label>
      )}
      <label className="cm-field">
        <span>Markings</span>
        <textarea value={draft.markings ?? ""} rows={3} onChange={(e) => setField("markings", e.target.value)} />
      </label>
      <label className="care-choice">
        <input type="checkbox" checked={markingsConfirmed} onChange={(e) => setMarkingsConfirmed(e.target.checked)} />
        <span><strong>Markings match this horse</strong></span>
      </label>
      {photosNeeded && (
        <PhotoTiles
          horseId={horse.id}
          slots={PHOTO_SLOTS}
          files={photos}
          onChange={(id, file) => {
            setPhotos((current) => ({ ...current, [id]: file ?? undefined }));
            if ((REG_ANGLES as readonly string[]).includes(id)) {
              patchRegistrationPhotos(horse.id, (current) => ({
                ...current,
                confirmed: false,
                slots: {
                  ...current.slots,
                  [id]: file
                    ? { preview: URL.createObjectURL(file), file, ok: false, issues: [], skipped: false, checking: true }
                    : { preview: null, file: null, ok: false, issues: [], skipped: false, checking: false },
                },
              }));
            }
          }}
        />
      )}
      <fieldset className="care-choices">
        <legend className="care-kicker">Fee</legend>
        {prices ? (
          <dl className="fee-lines">
            <div><dt>Member</dt><dd>${prices.member}</dd></div>
            <div><dt>Non-member</dt><dd>${prices.guest}</dd></div>
          </dl>
        ) : (
          <p className="care-note">Check current fee</p>
        )}
        {breed === "quarter_horse" && (
          <>
            <label className={`care-choice${speed === "regular" ? " is-on" : ""}`}>
              <input type="radio" name="speed" checked={speed === "regular"} onChange={() => setSpeed("regular")} />
              <span><strong>Regular</strong></span>
            </label>
            <label className={`care-choice${speed === "rush" ? " is-on" : ""}`}>
              <input type="radio" name="speed" checked={speed === "rush"} onChange={() => setSpeed("rush")} />
              <span><strong>Rush</strong><small>+${AQHA_RUSH_USD}</small></span>
            </label>
            {speed === "rush" && (
              <div className="care-choices">
                {AQHA_SHIPPING.map((option) => (
                  <label key={option.id} className={`care-choice${shipping === option.id ? " is-on" : ""}`}>
                    <input type="radio" name="shipping" checked={shipping === option.id} onChange={() => setShipping(option.id)} />
                    <span><strong>{option.label}</strong>{option.usd > 0 && <small>+${option.usd}</small>}</span>
                  </label>
                ))}
              </div>
            )}
            {prices && (
              <p className="care-note">
                {memberRate ? "Member" : "Non-member"} total ${ (memberRate ? prices.member : prices.guest) + (speed === "rush" ? AQHA_RUSH_USD + (AQHA_SHIPPING.find((row) => row.id === shipping)?.usd ?? 0) : 0) }. Stayblz does not take this payment.
              </p>
            )}
          </>
        )}
        {features.registryMemberships && renew && prices && (
          <div className="breed-callout">
            <p>Renew for ${AQHA_MEMBERSHIP_USD} and save ${prices.guest - prices.member}</p>
            <a className="cm-btn" href={renewHref("AQHA")}>{renewLabel("AQHA")}</a>
          </div>
        )}
        <p className="care-note"><a href={feeHref(doc.breed)}>Check current fee</a></p>
      </fieldset>
      {error && <p className="cm-error" role="alert">{error}</p>}
      <div className="care-actions">
        <button type="submit" className="cm-btn" disabled={busy}>{busy ? "Saving…" : "Save draft"}</button>
        <button type="button" className="cm-btn cm-btn-primary" disabled={busy || !ready} onClick={() => void markSubmitted()}>
          Mark submitted
        </button>
        <button type="button" className="cm-btn" onClick={onClose}>Back to documents</button>
      </div>
      {(status === "submitted" || status === "confirmed") && (
        <label className="cm-field">
          <span>Registry confirmation</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf,.eml"
            aria-label="Attach or forward the registry confirmation"
            onChange={(e) => void attach(e.target.files?.[0] ?? null)}
          />
        </label>
      )}
    </form>
  );
}
