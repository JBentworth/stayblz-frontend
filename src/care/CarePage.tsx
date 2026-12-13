import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { community, errorText, type HorseDetail } from "../components/community/api";
import AccessPanel from "./AccessPanel";
import { CLAIM_LABEL, OWNERSHIP_DISCLAIMER, badgeClass, claimStatusFromHorse, papersOnFile, type ClaimStatus } from "./api";
import ClaimOwnership from "./ClaimOwnership";
import CareRecords from "./CareRecords";
import SendPanel from "./SendPanel";
import TransferOwnership from "./TransferOwnership";
import { useFeatures } from "../features/flags";
import "./care.css";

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

  useEffect(() => {
    let live = true;
    community
      .horse(horseId)
      .then((r) => live && setHorse(r.horse))
      .catch((e) => live && setError(errorText(e, "This horse isn't available.")));
    return () => {
      live = false;
    };
  }, [horseId]);

  const lead = !!horse?.mine && horse.role !== "coowner";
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
      {error && <p className="cm-error" role="alert">{error}</p>}
      {!horse && !error && <p role="status">Loading…</p>}
      {horse && (
        <>
          <header className="care-head">
            <p className="care-kicker">Care</p>
            <h1>{horse.name}</h1>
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
            <TransferOwnership horseId={horse.id} horseName={horse.name} breed={horse.breed} status={ownership} frozen={horse.ownershipFrozen} confirmed={!!horse.breedConfirmed || horse.breedConfirmStatus === "confirmed" || !!horse.registryDocumented} onBreed={(patch) => setHorse((cur) => (cur ? { ...cur, ...patch } : cur))} />
          )}
          {panel === "send" && lead && <SendPanel horseId={horse.id} horseName={horse.name} ownership={ownership} frozen={horse.ownershipFrozen} />}
          {panel === "records" && <CareRecords horseId={horse.id} horseName={horse.name} />}
          {panel === "access" && lead && <AccessPanel horseId={horse.id} horseName={horse.name} />}
        </>
      )}
    </div>
  );
}
