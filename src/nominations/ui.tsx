import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useFeatures } from "../features/flags";
import { ApiError, nominationsApi, type PaymentStatus } from "./api";
import { basisLabel, dayLabel, eventGroup, eventLabel, graceLabel, isPaid, moneyCents, paidLabel, siteName, todayIso, type EventGroup, type EventKind } from "./format";
import { announceChange } from "./PendingChanges";
import "./nominations.css";

export function NomSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="nom-skel" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="nom-skel-card" />
      ))}
    </div>
  );
}

export function NomEmpty({ title, children, action }: { title: string; children: string; action?: ReactNode }) {
  return (
    <div className="nom-empty gx-glass">
      <span className="nom-empty-mark" aria-hidden="true">
        ◷
      </span>
      <h2>{title}</h2>
      <p>{children}</p>
      {action}
    </div>
  );
}

export function SourceLine({ label, url, verifiedOn, line }: { label: string; url: string; verifiedOn: string | null; line?: string }) {
  if (line) return <p className="nom-source">{line}</p>;
  const when = verifiedOn ? dayLabel(verifiedOn, "") : "";
  if (!when && !label && !url) return null;
  return (
    <p className="nom-source">
      Source
      {label ? ` · ${label}` : ""}
      {url ? (
        <>
          {" · "}
          <a className="nom-link" href={url} target="_blank" rel="noreferrer">
            {siteName(url) || "Official source"}
          </a>
        </>
      ) : null}
      {when ? ` · Last verified ${when}` : ""}
    </p>
  );
}

export function VerifyNote() {
  return <p className="nom-verify">As published, verify with the track.</p>;
}

type PayProps = {
  raceId?: string;
  horseId?: string;
  deadlineId?: string;
  payeeName: string;
  paymentUrl: string | null;
  howToPay: string;
  status: PaymentStatus;
  canMark?: boolean;
  onMarked?: () => void;
  /** Glass secondary. The race page already has Nominate & pay as the primary action. */
  secondary?: boolean;
  /** Gradient primary. Mine uses this for Pay. */
  glass?: boolean;
};

/**
 * The owner pays the association directly. A verified payee URL opens in a new tab,
 * then one tap records that they paid. With no verified URL, only the stored payee
 * and how-to-pay text are shown.
 */
/** Opens the official nomination form. Seed-only races use this instead of Pay or Mail. */
export function OfficialFormLink({ url }: { url: string }) {
  if (!url) return null;
  return (
    <a className="nom-btn nom-btn-glass nom-seed-go" href={url} target="_blank" rel="noreferrer">
      Nominate on official form
    </a>
  );
}

export function PayActions({ raceId, horseId, deadlineId, payeeName, paymentUrl, howToPay, status, canMark, onMarked, secondary, glass }: PayProps) {
  const flags = useFeatures();
  const [asked, setAsked] = useState(!paymentUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [local, setLocal] = useState(status);
  if (local === "not_applicable") return <p className="nom-state">{paidLabel(local)}</p>;
  if (local === "mailed") {
    // The check is in the mail. Once it clears, an owner marks it paid here (the server allows this after the deadline).
    return (
      <div className="nom-pay">
        <p className="nom-state is-mailed">{paidLabel(local)}</p>
        {waiting ? (
          <p className="nom-state" role="status">
            Paid mark sent to another owner for approval. It isn't saved until they accept.
          </p>
        ) : canMark && horseId && deadlineId ? (
          <button type="button" className="nom-btn nom-btn-quiet" onClick={() => void mark()} disabled={busy}>
            {busy ? "Saving…" : "Mark as paid"}
          </button>
        ) : null}
        {error && (
          <p className="nom-error" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }
  if (isPaid(local)) return <p className="nom-state is-paid">{paidLabel(local)}</p>;

  async function mark() {
    if (!canMark || !horseId || !deadlineId || busy) return;
    setBusy(true);
    setError("");
    try {
      const saved = await nominationsApi.markPaid(horseId, deadlineId);
      if (saved.pending) {
        setWaiting(true);
        announceChange(horseId);
        return;
      }
      setLocal("paid");
      onMarked?.();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "That payment couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  if (flags.nominationPay && deadlineId && raceId) {
    const query = new URLSearchParams({ deadlineId });
    if (horseId) query.set("horseId", horseId);
    return (
      <div className="nom-pay">
        <Link className={secondary ? "nom-btn nom-btn-quiet" : glass ? "nom-btn nom-btn-glass" : "nom-btn"} to={`/nominations/races/${raceId}/pay?${query}`}>
          Pay
        </Link>
      </div>
    );
  }

  return (
    <div className="nom-pay">
      {paymentUrl && payeeName ? (
        <a className={glass ? "nom-btn nom-btn-glass" : "nom-btn"} href={paymentUrl} target="_blank" rel="noreferrer" onClick={() => setAsked(true)}>
          Pay {payeeName}
        </a>
      ) : (
        <div className="nom-howto">
          {payeeName ? <strong>{payeeName}</strong> : null}
          {howToPay ? <p>{howToPay}</p> : null}
          {!payeeName && !howToPay ? <p>Payee details are not on file yet.</p> : null}
        </div>
      )}
      {waiting ? (
        <p className="nom-state" role="status">
          Paid mark sent to another owner for approval. It isn't saved until they accept.
        </p>
      ) : canMark && asked ? (
        <div className="nom-did">
          <p>Did you pay?</p>
          <button type="button" className="nom-btn nom-btn-quiet" onClick={() => void mark()} disabled={busy}>
            {busy ? "Saving…" : "Mark as paid"}
          </button>
        </div>
      ) : null}
      {error && (
        <p className="nom-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function DeadlineFacts({
  label,
  dueOn,
  dueNote,
  basis,
  graceDays,
  graceNote,
  latestPostmarkOn,
  amountCents,
  amountNote,
  formUrl,
}: {
  label: string;
  dueOn: string | null;
  dueNote?: string;
  basis?: string;
  graceDays?: number | null;
  graceNote?: string;
  latestPostmarkOn?: string | null;
  amountCents: number | null;
  amountNote?: string;
  formUrl?: string;
}) {
  const grace = graceLabel(graceDays ?? null, graceNote ?? "");
  const host = formUrl ? siteName(formUrl) : "";
  return (
    <div className="nom-facts">
      <h3>{label}</h3>
      <p>{dueOn ? dayLabel(dueOn) : dueNote || "Due date not stated"}</p>
      <p>
        {basisLabel(basis ?? "")}
        {grace ? ` · ${grace}` : ""}
      </p>
      {latestPostmarkOn ? <p>Postmark counts through {dayLabel(latestPostmarkOn)}</p> : null}
      <p>
        {moneyCents(amountCents)}
        {amountNote ? ` · ${amountNote}` : ""}
      </p>
      {formUrl && host && !(dueOn && dueOn < todayIso()) ? (
        <a className="nom-link" href={formUrl} target="_blank" rel="noreferrer">
          Official form · {host}
        </a>
      ) : null}
    </div>
  );
}

export function FilterChips<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="nom-chips" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" className="nom-chip" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

const TYPE_FILTERS: { id: EventGroup; label: string }[] = [
  { id: "deadlines", label: "Deadlines" },
  { id: "trials", label: "Trials" },
  { id: "finals", label: "Finals" },
  { id: "stakes", label: "Stakes" },
];

export function TypeFilters({ value, onChange }: { value: EventGroup[]; onChange: (next: EventGroup[]) => void }) {
  return (
    <div className="nom-chips" role="group" aria-label="Event types">
      {TYPE_FILTERS.map((option) => {
        const on = value.includes(option.id);
        return (
          <button
            key={option.id}
            type="button"
            className="nom-chip"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((item) => item !== option.id) : [...value, option.id])}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function EventBadge({ kind }: { kind: EventKind }) {
  return <span className={`nom-badge is-${eventGroup(kind)}`}>{eventLabel(kind)}</span>;
}

export function LoadState({ loading, error, onRetry }: { loading: boolean; error: string; onRetry: () => void }) {
  if (error)
    return (
      <p className="nom-error" role="alert">
        {error}{" "}
        <button type="button" className="nom-btn nom-btn-quiet" onClick={onRetry}>
          Try again
        </button>
      </p>
    );
  if (loading) return <NomSkeleton />;
  return null;
}

export function RaceLink({ id, name }: { id: string; name: string }) {
  return (
    <Link className="nom-link" to={`/nominations/races/${id}`}>
      {name}
    </Link>
  );
}
