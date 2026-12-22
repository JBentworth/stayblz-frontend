import { useEffect, useState, type ReactNode } from "react";
import { ApiError, nominationsApi, type AdminDeadline, type AdminRace, type ChangeLogRow, type OfficialProof, type UndoResult, type VerifyBatch } from "../api";
import { useConfirm } from "../../components/ui/Confirm";
import { LoadState, NomEmpty } from "../ui";

function message(reason: unknown, fallback: string) {
  return reason instanceof ApiError ? reason.message : fallback;
}

export function today() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/**
 * Official link, last-verified day, and source label. The server checks the proof (https link, a real day that
 * is not in the future); this form only keeps the fields and shows the server's answer.
 */
export function ProofForm({
  initial,
  actions,
  busy,
  onCancel,
  labelled = true,
  complete = true,
  children,
}: {
  initial: Partial<OfficialProof>;
  actions: { label: string; quiet?: boolean; run: (proof: OfficialProof) => void }[];
  busy: boolean;
  onCancel: () => void;
  /** Off for a payee, which has no source label. */
  labelled?: boolean;
  /** False while a field passed as children still needs an answer. */
  complete?: boolean;
  children?: ReactNode;
}) {
  const [url, setUrl] = useState(initial.officialUrl ?? "");
  const [verifiedOn, setVerifiedOn] = useState(initial.lastVerifiedOn ?? "");
  const [source, setSource] = useState(initial.sourceLabel ?? "");
  const proof = { officialUrl: url.trim(), lastVerifiedOn: verifiedOn.trim(), sourceLabel: source.trim() };
  const ready = complete && !!proof.officialUrl && /^\d{4}-\d{2}-\d{2}$/.test(proof.lastVerifiedOn);
  return (
    <form
      className="nom-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !busy) actions[0]?.run(proof);
      }}
    >
      <label className="nom-field">
        <span>Official link (https)</span>
        <input value={url} inputMode="url" onChange={(event) => setUrl(event.target.value)} placeholder="https://" />
      </label>
      <label className="nom-field">
        <span>Last verified against it</span>
        <input value={verifiedOn} inputMode="numeric" placeholder="YYYY-MM-DD" maxLength={10} onChange={(event) => setVerifiedOn(event.target.value)} />
      </label>
      {labelled && (
        <label className="nom-field">
          <span>Source label</span>
          <input value={source} maxLength={120} onChange={(event) => setSource(event.target.value)} placeholder="e.g. Los Alamitos" />
        </label>
      )}
      {children}
      <div className="nom-admin-actions">
        {actions.map((action, index) => (
          <button
            key={action.label}
            type={index === 0 ? "submit" : "button"}
            className={action.quiet ? "nom-btn nom-btn-quiet" : "nom-btn"}
            disabled={busy || !ready}
            onClick={index === 0 ? undefined : () => action.run(proof)}
          >
            {busy && index === 0 ? "Saving…" : action.label}
          </button>
        ))}
        <button type="button" className="nom-btn nom-btn-quiet" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
      <p className="nom-meta">Only publish what you checked yourself against this official page or form. A PDF on file is not proof.</p>
    </form>
  );
}

const BREEDS = [
  { value: "quarter_horse", label: "Quarter Horse" },
  { value: "thoroughbred", label: "Thoroughbred" },
];

/** Publish or take offline one stored race. Seed-file races are read-only here. */
export function RaceActions({ race, onChanged }: { race: AdminRace; onChanged: () => void }) {
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [breed, setBreed] = useState(race.breed);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const live = race.status === "published";

  if (race.seedOnly) {
    return <p className="nom-meta">Stakes seed file only, not a database race. It can't be published or edited here.</p>;
  }

  async function publish(proof: OfficialProof) {
    setBusy(true);
    setError("");
    setNote("");
    try {
      await nominationsApi.publishRace(race.id, { ...proof, eligibilityBreed: breed });
      setOpen(false);
      setNote(live ? "Breed saved. The race stayed published." : "Published. Members can see this race and its verified deadlines.");
      onChanged();
    } catch (reason) {
      setError(message(reason, live ? "The breed couldn't be saved." : "The race couldn't be published."));
    } finally {
      setBusy(false);
    }
  }

  async function unpublish() {
    if (busy) return;
    const sure = await confirm({
      title: `Take ${race.name} offline?`,
      message: "Members stop seeing it until it is published again. Its deadlines keep their verification.",
      confirmLabel: "Take offline",
      tone: "danger",
    });
    if (!sure) return;
    setBusy(true);
    setError("");
    setNote("");
    try {
      await nominationsApi.unpublishRace(race.id, "taken offline from the admin screen");
      setNote("Taken offline. Its deadlines keep their verification.");
      onChanged();
    } catch (reason) {
      setError(message(reason, "The race couldn't be taken offline."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="nom-admin-race-actions">
      {live && !open ? (
        <>
          {!race.breed && (
            <button type="button" className="nom-btn" disabled={busy} onClick={() => setOpen(true)}>
              Set breed…
            </button>
          )}
          <button type="button" className="nom-btn nom-btn-quiet" disabled={busy} onClick={() => void unpublish()}>
            {busy ? "Saving…" : "Take offline"}
          </button>
        </>
      ) : race.status === "cancelled" ? (
        <p className="nom-meta">Cancelled races can't be published.</p>
      ) : open ? (
        <ProofForm
          initial={{
            // Never suggest a link the seed file filled in: the admin types or pastes the link they checked.
            officialUrl: (race.seedFilled.includes("source_url") ? "" : race.sourceUrl) || (race.seedFilled.includes("form_url") ? "" : race.formUrl),
            lastVerifiedOn: today(),
            sourceLabel: race.seedFilled.includes("source_label") ? "" : race.sourceLabel,
          }}
          actions={[{ label: live ? "Save breed" : "Publish race", run: (proof) => void publish(proof) }]}
          busy={busy}
          onCancel={() => setOpen(false)}
          complete={!!breed}
        >
          <div className="nom-chips" role="group" aria-label="Breed on the official form">
            {BREEDS.map((item) => (
              <button key={item.value} type="button" className="nom-chip" aria-pressed={breed === item.value} onClick={() => setBreed(item.value)}>
                {item.label}
              </button>
            ))}
          </div>
          {!breed && <p className="nom-meta">Choose the breed shown on the official form.</p>}
        </ProofForm>
      ) : (
        <button type="button" className="nom-btn" onClick={() => setOpen(true)}>
          Publish…
        </button>
      )}
      {note && (
        <p className="nom-state" role="status">
          {note}
        </p>
      )}
      {error && (
        <p className="nom-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Verify one stored deadline against its official source, and optionally publish it. */
export function DeadlineActions({ deadline, onChanged }: { deadline: AdminDeadline; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  if (deadline.seedOnly) {
    return <p className="nom-meta">Stakes seed file only. Verify it by importing it as a lead, not here.</p>;
  }
  if (deadline.status === "cancelled" || deadline.status === "superseded") {
    return <p className="nom-meta">Cancelled or replaced deadlines can't be verified.</p>;
  }
  const live = deadline.verification === "verified" && deadline.status === "published";

  async function verify(proof: OfficialProof, publish: boolean) {
    setBusy(true);
    setError("");
    setNote("");
    try {
      await nominationsApi.verifyDeadline(deadline.id, proof, publish);
      setOpen(false);
      setNote(
        publish
          ? "Verified and published. Members see it once its race is published."
          : "Verified. It stays hidden until you publish it.",
      );
      onChanged();
    } catch (reason) {
      setError(message(reason, "The deadline couldn't be verified."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="nom-admin-race-actions">
      {open ? (
        <ProofForm
          initial={{ officialUrl: deadline.sourceUrl || deadline.formUrl, lastVerifiedOn: today(), sourceLabel: deadline.sourceLabel }}
          actions={[
            { label: "Verify and publish", run: (proof) => void verify(proof, true) },
            { label: "Verify only", quiet: true, run: (proof) => void verify(proof, false) },
          ]}
          busy={busy}
          onCancel={() => setOpen(false)}
        />
      ) : (
        <button type="button" className={live ? "nom-btn nom-btn-quiet" : "nom-btn"} onClick={() => setOpen(true)}>
          {live ? "Verify again…" : "Verify…"}
        </button>
      )}
      {note && (
        <p className="nom-state" role="status">
          {note}
        </p>
      )}
      {error && (
        <p className="nom-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

const ENTITIES = [
  { value: "", label: "All" },
  { value: "race", label: "Races" },
  { value: "deadline", label: "Deadlines" },
  { value: "correction", label: "Corrections" },
];

const ENTITY_NAMES: Record<string, string> = { race: "Race", deadline: "Deadline", correction: "Correction", document: "Document" };

function when(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Denver" }).format(date);
}

/** The change log: every admin change to races, deadlines, and corrections, newest first. Read only. */
export function HistoryPanel() {
  const [entity, setEntity] = useState("");
  const [rows, setRows] = useState<ChangeLogRow[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setRows(null);
    setError("");
    nominationsApi
      .changeLog(entity)
      .then((next) => {
        if (live) setRows(next);
      })
      .catch((reason) => {
        if (live) setError(message(reason, "The change log couldn't be loaded."));
      });
    return () => {
      live = false;
    };
  }, [entity, attempt]);

  return (
    <section className="nom-admin" aria-labelledby="nom-history-title">
      <h2 id="nom-history-title">Change log</h2>
      <div className="nom-chips" role="group" aria-label="Show changes to">
        {ENTITIES.map((item) => (
          <button key={item.value} type="button" className="nom-chip" aria-pressed={entity === item.value} onClick={() => setEntity(item.value)}>
            {item.label}
          </button>
        ))}
      </div>
      <LoadState loading={rows === null && !error} error={error} onRetry={() => setAttempt((n) => n + 1)} />
      {rows && !rows.length && <NomEmpty title="No changes yet">Admin edits, verifications, and publishing show here.</NomEmpty>}
      <ul className="nom-list">
        {(rows ?? []).map((row) => (
          <li key={row.id} className="nom-card gx-glass nom-admin-card">
            <div className="nom-admin-card-head">
              <p className="nom-horse">{row.name || `${row.entity} ${row.entityId.slice(0, 8)}`}</p>
              <span className="nom-pill is-muted">{ENTITY_NAMES[row.entity] ?? row.entity}</span>
            </div>
            <p className="nom-meta">{when(row.changedAt)}</p>
            {row.reason ? <p>{row.reason}</p> : null}
            {row.fields.length ? (
              <p className="nom-meta">Changed: {row.fields.map((field) => field.replace(/_/g, " ")).join(", ")}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Earlier bulk verify batches. Undo is one exact batch, previewed first; rows changed since are skipped. */
export function BatchUndo() {
  const confirm = useConfirm();
  const [batches, setBatches] = useState<VerifyBatch[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [preview, setPreview] = useState<{ id: string; result: UndoResult } | null>(null);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    let live = true;
    nominationsApi
      .verifyBatches()
      .then((next) => {
        if (live) setBatches(next);
      })
      .catch((reason) => {
        if (live) setError(message(reason, "Earlier batches couldn't be loaded."));
      });
    return () => {
      live = false;
    };
  }, [attempt]);

  async function check(batch: VerifyBatch) {
    setBusy(batch.id);
    setNote("");
    setError("");
    try {
      setPreview({ id: batch.id, result: await nominationsApi.unverifyBulk({ batchId: batch.id, dryRun: true }) });
    } catch (reason) {
      setError(message(reason, "The undo couldn't be checked."));
    } finally {
      setBusy("");
    }
  }

  async function undo(batch: VerifyBatch) {
    const sure = await confirm({
      title: "Undo this batch?",
      message: "Rows nobody changed since go back to how they were before it. Rows changed since are skipped.",
      confirmLabel: "Undo batch",
      tone: "danger",
    });
    if (!sure) return;
    setBusy(batch.id);
    setError("");
    try {
      const result = await nominationsApi.unverifyBulk({ batchId: batch.id, dryRun: false });
      setPreview(null);
      setNote(
        `Undone: ${result.counts.races} races, ${result.counts.deadlines} deadlines, ${result.counts.documents} documents.` +
          (result.skipped.length ? ` ${result.skipped.length} skipped because they changed since.` : ""),
      );
      setAttempt((n) => n + 1);
    } catch (reason) {
      setError(message(reason, "The batch couldn't be undone."));
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="nom-admin" aria-labelledby="nom-batches-title" role="region">
      <h3 id="nom-batches-title">Earlier bulk batches</h3>
      <LoadState loading={batches === null && !error} error={error} onRetry={() => setAttempt((n) => n + 1)} />
      {batches && !batches.length && <p className="nom-meta">No bulk batches were ever run.</p>}
      <ul className="nom-list">
        {(batches ?? []).map((batch) => (
          <li key={batch.id} className="nom-card gx-glass">
            <p className="nom-horse">{when(batch.createdAt)}</p>
            <p className="nom-meta">
              {[`${batch.counts.races} races`, `${batch.counts.deadlines} deadlines`, `${batch.counts.documents} documents`, batch.undoneAt ? `undone ${when(batch.undoneAt)}` : ""]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {batch.undoneAt ? null : preview?.id === batch.id ? (
              <div className="nom-form">
                <p>
                  Would revert {preview.result.counts.races} races, {preview.result.counts.deadlines} deadlines, and {preview.result.counts.documents} documents.
                  {preview.result.skipped.length ? ` ${preview.result.skipped.length} changed since and would be skipped.` : ""}
                </p>
                <div className="nom-admin-actions">
                  <button type="button" className="nom-btn" disabled={busy !== ""} onClick={() => void undo(batch)}>
                    {busy === batch.id ? "Saving…" : "Undo this batch"}
                  </button>
                  <button type="button" className="nom-btn nom-btn-quiet" disabled={busy !== ""} onClick={() => setPreview(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className="nom-btn nom-btn-quiet" disabled={busy !== ""} onClick={() => void check(batch)}>
                {busy === batch.id ? "Checking…" : "Check undo…"}
              </button>
            )}
          </li>
        ))}
      </ul>
      {note && (
        <p className="nom-state" role="status">
          {note}
        </p>
      )}
    </div>
  );
}
