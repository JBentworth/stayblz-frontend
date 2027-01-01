import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { community, errorText, type HorseDetail } from "../components/community/api";
import AccessPanel from "./AccessPanel";
import { CLAIM_LABEL, OWNERSHIP_DISCLAIMER, badgeClass, care, claimStatusFromHorse, papersOnFile, type ClaimStatus } from "./api";
import ClaimOwnership from "./ClaimOwnership";
import CareRecords from "./CareRecords";
import SendPanel from "./SendPanel";
import TransferOwnership from "./TransferOwnership";
import { useFeatures } from "../features/flags";
import "./care.css";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
import { displayHorseName } from "../nominations/horseName";

const PANELS = ["claim", "transfer", "send", "records", "access"] as const;
type Panel = (typeof PANELS)[number];

/** My horses → one horse → care: claim, send, records, and access. */
export default function CarePage() {
  const { horseId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const flags = useFeatures();
  const tabsRef = useRef<HTMLDivElement>(null);
  const asked = params.get("panel");
  const requested: Panel = PANELS.includes(asked as Panel) ? (asked as Panel) : "claim";
  const [horse, setHorse] = useState<HorseDetail | null>(null);
  const [error, setError] = useState("");
  const [door, setDoor] = useState<{ role: "lead" | "coowner" | "provider"; canWrite: boolean } | null | "pending">("pending");

  useEffect(() => {
    let live = true;
    setDoor("pending");
    community
      .horse(horseId)
      .then((r) => live && setHorse(r.horse))
      .catch((e) => live && setError(errorText(e, "This horse isn't available.")));
    care
      .door(horseId)
      .then((row) => {
        if (!live) return;
        if (row?.role === "lead" || row?.role === "coowner" || row?.role === "provider") setDoor({ role: row.role, canWrite: row.canWrite === true });
        else setDoor(null);
      })
      .catch(() => live && setDoor(null));
    return () => {
      live = false;
    };
  }, [horseId]);

  const fromHorse = horse?.careAccess === "provider"
    ? "provider"
    : horse?.mine && horse.role === "coowner"
      ? "coowner"
      : horse?.mine
        ? "lead"
        : null;
  const role = fromHorse ?? (door !== "pending" ? door?.role ?? null : null);
  const lead = role === "lead";
  const allowed = !!flags.ownershipStates && (role === "lead" || role === "coowner" || role === "provider");
  const write = role === "lead" || (role === "provider" && door !== "pending" && door?.canWrite === true);
  const waitingOnDoor = !fromHorse && door === "pending";
  const panel: Panel = horse && !lead
    ? "records"
    : (requested === "claim" && !flags.ownershipStates) || (requested === "transfer" && !flags.transfers)
      ? "send"
      : requested;
  const ownership = horse ? claimStatusFromHorse(horse) : "unverified";
  const papers = horse ? papersOnFile(horse.registry, horse.registrationNumber) : "";

  useEffect(() => {
    tabsRef.current?.querySelector<HTMLButtonElement>("[aria-pressed='true']")?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [panel]);

  return (
    <div className="cm care-page">
      <div id="page-note-slot" />
      {(!horse && !error || (horse && waitingOnDoor)) && <p role="status">Loading…</p>}
      {horse && !waitingOnDoor && !allowed && (
        <section className="care-card gx-glass care-denied">
          <h1>Care</h1>
          <p>You don't have access to this horse's care.</p>
          <Link className="cm-btn" to="/account/horses">Back to My horses</Link>
        </section>
      )}
      {!horse && error && (
        <section className="care-card gx-glass care-denied">
          <h1>Care</h1>
          <p className="cm-error" role="alert">{error}</p>
          <Link className="cm-btn" to="/account/horses">Back to My horses</Link>
        </section>
      )}
      {horse && allowed && (
        <>
          <header className="care-head">
            <p className="care-kicker">Care</p>
            <h1>{displayHorseName(horse.name, { sire: horse.sire, dam: horse.dam, foalYear: horse.foaledYear, color: horse.color, sex: horse.sex })}</h1>
            <HorsePedigreeLine horse={horse} wrap />
            {flags.ownershipStates && <p className={badgeClass(ownership)}>{CLAIM_LABEL[ownership]}</p>}
            {flags.ownershipStates && ownership === "registry_documented" && papers && <p className="care-note">{papers}</p>}
            {flags.ownershipStates && <p className="care-note">{horse.disclaimer || OWNERSHIP_DISCLAIMER}</p>}
          </header>
          <div className="care-tabs" ref={tabsRef} role="group" aria-label="Care sections">
            {lead && flags.ownershipStates && <button type="button" aria-pressed={panel === "claim"} onClick={() => setParams({ panel: "claim" })}>Claim</button>}
            {lead && flags.transfers && <button type="button" aria-pressed={panel === "transfer"} onClick={() => setParams({ panel: "transfer" })}>Transfer</button>}
            {lead && <button type="button" aria-pressed={panel === "send"} onClick={() => setParams({ panel: "send" })}>Send</button>}
            <button type="button" aria-pressed={panel === "records"} onClick={() => setParams({ panel: "records" })}>Records</button>
            {lead && <button type="button" aria-pressed={panel === "access"} onClick={() => setParams({ panel: "access" })}>Access</button>}
          </div>
          {panel === "claim" && lead && flags.ownershipStates && (
            <ClaimOwnership horseId={horse.id} horseName={horse.name} breed={horse.breed} status={ownership} confirmed={!!horse.breedConfirmed || horse.breedConfirmStatus === "confirmed" || !!horse.registryDocumented} onBreed={(patch) => setHorse((cur) => (cur ? { ...cur, ...patch } : cur))} onClaimed={(status: ClaimStatus) => setHorse((cur) => (cur ? { ...cur, ownershipStatus: status } : cur))} />
          )}
          {panel === "transfer" && lead && flags.transfers && (
            <TransferOwnership horseId={horse.id} horseName={horse.name} breed={horse.breed} status={ownership} frozen={horse.ownershipFrozen} confirmed={!!horse.breedConfirmed || horse.breedConfirmStatus === "confirmed" || !!horse.registryDocumented} onBreed={(patch) => setHorse((cur) => (cur ? { ...cur, ...patch } : cur))} onClaim={() => setParams({ panel: "claim" })} />
          )}
          {panel === "send" && lead && <SendPanel horseId={horse.id} horseName={horse.name} ownership={ownership} frozen={horse.ownershipFrozen} onClaim={() => setParams({ panel: "claim" })} />}
          {panel === "records" && (
            <CareRecords
              horseId={horse.id}
              horseName={horse.name}
              readOnly={!write}
              readOnlyNote={role === "coowner" ? "You can read every care record. Transfer stays with the lead owner." : undefined}
            />
          )}
          {panel === "access" && lead && <AccessPanel horseId={horse.id} horseName={horse.name} />}
        </>
      )}
    </div>
  );
}
