import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth";
import { community, errorText, type Person } from "../components/community/api";
import BreedPicker, { type BreedPatch } from "../registry/BreedPicker";
import { CareFile } from "./CareFields";
import {
  TRANSFER_STATUS_LABEL,
  care,
  lockedBreed,
  registryForBreed,
  type CareBreed,
  type ClaimStatus,
  type OwnershipTransfer,
} from "./api";

const JC_INTERACTIVE = "https://registry.jockeyclub.com";
const AQHA_TRANSFER_FORM =
  "https://newprod.aqha.com/documents/82601/274859584/Transfer+Report.pdf/a413c5c4-a987-9a23-0e26-e0df82c85e38?t=1765853776124";

const STEPS = [
  { id: "party", label: "Waiting for other party" },
  { id: "proof", label: "Waiting for proof" },
  { id: "staff", label: "Staff review" },
  { id: "hold", label: "72-hour hold" },
  { id: "done", label: "Complete" },
] as const;

function stepState(transfer: OwnershipTransfer, id: (typeof STEPS)[number]["id"]): "done" | "now" | "wait" | "stop" {
  const status = transfer.status;
  if (status === "completed") return "done";
  if (status === "rejected" || status === "cancelled") return id === "done" ? "stop" : "done";
  if (status === "disputed") return id === "done" ? "now" : "done";
  const party: "done" | "now" = status === "both_confirmed" || status === "staff_approved" ? "done" : "now";
  const proof: "done" | "now" =
    status === "buyer_requested" || status === "both_confirmed" || status === "staff_approved" || transfer.hasFile
      ? "done"
      : "now";
  const staff: "done" | "now" | "wait" = status === "staff_approved" ? "done" : status === "both_confirmed" ? "now" : "wait";
  const hold: "now" | "wait" = status === "staff_approved" ? "now" : "wait";
  const done = "wait" as const;
  return { party, proof, staff, hold, done }[id];
}

function holdLeft(until: string | null, now: number): string {
  if (!until) return "";
  const ms = Date.parse(until) - now;
  if (Number.isNaN(ms)) return "";
  if (ms <= 0) return "The hold has finished.";
  const hours = Math.floor(ms / 3_600_000);
  const minutes = Math.floor((ms % 3_600_000) / 60_000);
  return `${hours} hours ${minutes} minutes left`;
}

/** Seller starts, or the buyer requests. Both confirm, the buyer uploads proof, then the hold. */
export default function TransferOwnership({
  horseId,
  horseName,
  breed,
  status,
  frozen,
  onBreed,
  confirmed = false,
  onClaim,
  papersUploadedAbove = false,
}: {
  horseId: string;
  horseName: string;
  breed: string;
  status: ClaimStatus;
  frozen?: boolean;
  onBreed?: (patch: BreedPatch) => void;
  confirmed?: boolean;
  onClaim?: () => void;
  /** The claim form above is the one upload for registry papers. */
  papersUploadedAbove?: boolean;
}) {
  const { user } = useAuth();
  const breedCode = lockedBreed(breed);
  const [transfer, setTransfer] = useState<OwnershipTransfer | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [buyerId, setBuyerId] = useState("");
  const [buyerName, setBuyerName] = useState("");
  const [documentName, setDocumentName] = useState("");
  const [number, setNumber] = useState("");
  const [aqhaId, setAqhaId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [disputeNote, setDisputeNote] = useState("");

  useEffect(() => {
    let live = true;
    care
      .openTransfer(horseId)
      .then((r) => live && setTransfer(r.transfer))
      .catch((e) => live && setError(errorText(e, "The transfer couldn't be loaded.")))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [horseId]);

  useEffect(() => {
    if (transfer?.status !== "staff_approved") return;
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [transfer?.status]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setPeople([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      community
        .people({ q, page: 1 }, controller.signal)
        .then((r) => setPeople(r.people.filter((p) => !p.me)))
        .catch(() => setPeople([]));
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  const me = user?.id ?? "";
  const mine = breedCode;
  const registry = mine ? registryForBreed(mine) : "";
  const isBuyer = !!transfer && transfer.buyerId === me;
  const holdOpen = transfer?.status === "staff_approved" && !!transfer.holdUntil && Date.parse(transfer.holdUntil) > now;

  async function start(event: FormEvent) {
    event.preventDefault();
    if (!buyerId || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await care.startTransfer(horseId, buyerId);
      setTransfer(result.transfer);
      setNote("You started the transfer. The buyer confirms it and uploads the registry proof.");
    } catch (e) {
      setError(errorText(e, "The transfer couldn't be started."));
    } finally {
      setBusy(false);
    }
  }

  async function uploadProof(event: FormEvent) {
    event.preventDefault();
    if (!file || !mine || busy) return;
    setBusy(true);
    setError("");
    try {
      const fields = {
        documentType: mine === "thoroughbred" ? "jc_transfer" : "aqha_transfer",
        registry,
        registrationNumber: number.trim(),
        documentName: documentName.trim(),
        aqhaId: aqhaId.trim(),
      };
      const result = transfer
        ? await care.confirmTransferParty(transfer.id, { fields, file, type: file.type || "application/octet-stream" })
        : await care.requestTransfer(horseId, fields, file, file.type || "application/octet-stream");
      setTransfer(result.transfer);
      setNote("The registry proof is on the transfer.");
    } catch (e) {
      setError(errorText(e, "The proof couldn't be uploaded."));
    } finally {
      setBusy(false);
    }
  }

  async function confirmAsSeller() {
    if (!transfer || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await care.confirmTransferParty(transfer.id);
      setTransfer(result.transfer);
    } catch (e) {
      setError(errorText(e, "The transfer couldn't be confirmed."));
    } finally {
      setBusy(false);
    }
  }

  async function dispute(event: FormEvent) {
    event.preventDefault();
    if (!transfer || busy) return;
    setBusy(true);
    setError("");
    try {
      await care.disputeTransfer(transfer.id, disputeNote.trim());
      setTransfer({ ...transfer, status: "disputed" });
      setNote("The horse is frozen. Ownership does not change.");
    } catch (e) {
      setError(errorText(e, "The dispute couldn't be sent."));
    } finally {
      setBusy(false);
    }
  }

  async function settle() {
    if (!transfer || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await care.settleTransfer(transfer.id);
      setTransfer(result.transfer);
    } catch (e) {
      setError(errorText(e, "The transfer couldn't be recorded."));
    } finally {
      setBusy(false);
    }
  }

  const needsProof = !!transfer && transfer.status === "owner_started" && isBuyer && !transfer.hasFile;
  const sellerConfirms = !!transfer && transfer.status === "buyer_requested" && transfer.sellerId === me;

  return (
    <section className="care-card care-tight gx-glass" aria-labelledby="care-transfer-title">
      <div>
        <p className="care-kicker">{horseName}</p>
        <h2 id="care-transfer-title">Transfer ownership</h2>
      </div>
      {loading ? <p role="status">Loading…</p> : transfer ? (
        <>
          <p className="care-badge" role="status">{transfer.status === "disputed" ? "Frozen" : TRANSFER_STATUS_LABEL[transfer.status]}</p>
          <ol className="care-steps" aria-label="Transfer status">
            {STEPS.map((step) => {
              const state = stepState(transfer, step.id);
              const label = step.id === "done" && transfer.status === "disputed" ? "Frozen" : step.label;
              return (
                <li key={step.id} className={state === "now" ? "is-now" : state === "done" ? "is-done" : state === "stop" ? "is-stop" : undefined} aria-current={state === "now" ? "step" : undefined}>
                  <span>{label}</span>
                  {step.id === "hold" && transfer.status === "staff_approved" && <small>{holdLeft(transfer.holdUntil, now)}</small>}
                </li>
              );
            })}
          </ol>
          {holdOpen && (transfer.sellerId === me || transfer.buyerId === me) && (
            <form className="care-actions" onSubmit={(e) => void dispute(e)}>
              <label className="cm-field">
                <span>Dispute note</span>
                <input value={disputeNote} maxLength={500} onChange={(e) => setDisputeNote(e.target.value)} />
              </label>
              <button type="submit" className="cm-btn" disabled={busy}>Dispute</button>
            </form>
          )}
          {transfer.status === "staff_approved" && transfer.holdUntil && Date.parse(transfer.holdUntil) <= now && (
            <button type="button" className="cm-btn cm-btn-primary" disabled={busy} onClick={() => void settle()}>
              Record the transfer
            </button>
          )}
          {sellerConfirms && (
            <button type="button" className="cm-btn cm-btn-primary" disabled={busy} onClick={() => void confirmAsSeller()}>
              Confirm transfer
            </button>
          )}
          {needsProof && breedCode && (
            <ProofForm
              breed={breedCode}
              documentName={documentName}
              number={number}
              aqhaId={aqhaId}
              busy={busy}
              onDocumentName={setDocumentName}
              onNumber={setNumber}
              onAqhaId={setAqhaId}
              file={file}
              onFile={setFile}
              onSubmit={uploadProof}
            />
          )}
        </>
      ) : status !== "registry_documented" || frozen ? (
        <>
          <p className="care-note">
            {frozen
              ? "This horse is frozen. A transfer waits until that ends."
              : "Ownership is recorded by The Jockey Club (Thoroughbreds) and AQHA (Quarter Horses). A Stayblz transfer starts once registry papers are on file."}
          </p>
          {!frozen && (
            <div className="care-actions">
              {onClaim && <button type="button" className="cm-btn cm-btn-primary" onClick={onClaim}>Start ownership claim</button>}
              {papersUploadedAbove ? (
                <p className="care-note">Registry papers are uploaded in the claim form above.</p>
              ) : (
                <Link className="cm-btn" to={`/community/horses/${horseId}#horse-documents`}>Upload registry papers</Link>
              )}
            </div>
          )}
        </>
      ) : (
        <form onSubmit={(e) => void start(e)}>
          <p className="care-note">You start it, or the buyer requests it. Both of you confirm. The buyer uploads the registry proof. Staff review is the fallback. Ownership changes only after a 72-hour hold with no dispute.</p>
          <label className="cm-field">
            <span>Buyer on Stayblz</span>
            <input value={query} onChange={(e) => { setQuery(e.target.value); setBuyerId(""); setBuyerName(""); }} placeholder="Name" aria-label="Search for the buyer" />
          </label>
          {people.length > 0 && (
            <ul className="care-timeline">
              {people.slice(0, 5).map((person) => (
                <li key={person.id}>
                  <button type="button" className="care-person" aria-pressed={buyerId === person.id} onClick={() => { setBuyerId(person.id); setBuyerName(person.name); }}>
                    <strong>{person.name}</strong>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {buyerName && <p className="care-note" role="status">Buyer: {buyerName}</p>}
          <button type="submit" className="cm-btn cm-btn-primary" disabled={busy || !buyerId}>
            {busy ? "Starting…" : "Start transfer"}
          </button>
        </form>
      )}
      {!confirmed && (
        <BreedPicker
          horse={{ id: horseId, breed, breedConfirmed: false, breedConfirmStatus: null, registryDocumented: false }}
          onSaved={(patch) => onBreed?.(patch)}
        />
      )}
      {!breedCode && <p className="care-note">Pick Quarter Horse or Thoroughbred above. The two registries are never mixed.</p>}
      {breedCode === "thoroughbred" && (
        <p className="care-note">Jockey Club transfers are filed in <a href={JC_INTERACTIVE}>Interactive Registration</a>.</p>
      )}
      {breedCode === "quarter_horse" && (
        <p className="care-note">AQHA transfers are paper. The seller signs the <a href={AQHA_TRANSFER_FORM}>AQHA Transfer Report</a> and mails the original certificate. The buyer's name must match their AQHA membership exactly.</p>
      )}
      {error && <p className="cm-error" role="alert">{error}</p>}
      {note && <p className="care-note" role="status">{note}</p>}
    </section>
  );
}

function ProofForm({
  breed,
  documentName,
  number,
  aqhaId,
  busy,
  onDocumentName,
  onNumber,
  onAqhaId,
  file,
  onFile,
  onSubmit,
}: {
  breed: CareBreed;
  documentName: string;
  number: string;
  aqhaId: string;
  file: File | null;
  busy: boolean;
  onDocumentName: (value: string) => void;
  onNumber: (value: string) => void;
  onAqhaId: (value: string) => void;
  onFile: (file: File | null) => void;
  onSubmit: (event: FormEvent) => void;
}) {
  return (
    <form onSubmit={onSubmit}>
      <p className="care-kicker">Registry proof</p>
      <div className="care-row two">
        <label className="cm-field">
          <span>Name on the document</span>
          <input value={documentName} required maxLength={120} onChange={(e) => onDocumentName(e.target.value)} />
        </label>
        <label className="cm-field">
          <span>Registration number</span>
          <input value={number} required maxLength={40} onChange={(e) => onNumber(e.target.value)} />
        </label>
      </div>
      {breed === "quarter_horse" && (
        <label className="cm-field">
          <span>AQHA ID</span>
          <input value={aqhaId} required maxLength={40} onChange={(e) => onAqhaId(e.target.value)} autoComplete="off" />
        </label>
      )}
      <CareFile
        label={breed === "thoroughbred" ? "Jockey Club transfer" : "AQHA transfer report"}
        file={file}
        onFile={onFile}
      />
      <button type="submit" className="cm-btn cm-btn-primary" disabled={busy}>
        {busy ? "Uploading…" : "Upload proof and confirm"}
      </button>
    </form>
  );
}
