import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useFeatures } from "../../features/flags";
import { verifyPayee } from "../pay/api";
import GlassSelect from "../../components/stallions/GlassSelect";
import { ApiError, nominationsApi, type AdminDeadline, type AdminPayee, type AdminRace, type Correction, type StagingRow } from "../api";
import { AdminRaceDocuments } from "../Documents";
import { FilterChips, LoadState, NomEmpty } from "../ui";
import VerifyAll from "./VerifyAll";
import "../nominations.css";

function UnsetBreed() {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    nominationsApi
      .filters()
      .then((filters) => {
        if (live && typeof filters.unsetBreed === "number") setCount(filters.unsetBreed);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  if (count === null) return null;
  return <p className="nom-countline">Breed not set ({count})</p>;
}

type Section = "races" | "deadlines" | "payees" | "import" | "verify" | "corrections";
const SECTIONS: { value: Section; label: string }[] = [
  { value: "races", label: "Races" },
  { value: "deadlines", label: "Deadlines" },
  { value: "payees", label: "Payees" },
  { value: "import", label: "Import" },
  { value: "verify", label: "Verify" },
  { value: "corrections", label: "Corrections" },
];

function useRows<T>(load: () => Promise<T[]>, enabled: boolean) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    setError("");
    load()
      .then((next) => {
        if (live) setRows(next);
      })
      .catch((reason) => {
        if (live) setError(reason instanceof ApiError ? reason.message : "This list couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [enabled, attempt]);
  return { rows, error, reload: () => setAttempt((n) => n + 1), setRows };
}

export default function NominationsAdmin() {
  const [params, setParams] = useSearchParams();
  const section = (SECTIONS.some((item) => item.value === params.get("section")) ? params.get("section") : "races") as Section;
  const races = useRows(() => nominationsApi.adminRaces(), section === "races" || section === "deadlines");
  const deadlines = useRows(() => nominationsApi.adminDeadlines(), section === "deadlines");
  const payees = useRows(() => nominationsApi.adminPayees(), section === "payees");
  const staging = useRows(() => nominationsApi.staging(), section === "verify" || section === "import");
  const corrections = useRows(() => nominationsApi.corrections(), section === "corrections");

  return (
    <div className="nom">
      <header className="nom-head">
        <p className="nom-kicker">Admin</p>
        <h1>Nominations</h1>
        <p className="nom-lead">Drafts stay here until you verify them against the official form. Members never see an unverified row.</p>
        <UnsetBreed />
      </header>
      <VerifyAll />
      <FilterChips label="Nominations admin" value={section} options={SECTIONS} onChange={(value) => setParams({ section: value }, { replace: true })} />
      {section === "races" && <RacesPanel rows={races.rows} error={races.error} reload={races.reload} />}
      {section === "deadlines" && (
        <DeadlinesPanel races={races.rows ?? []} rows={deadlines.rows} error={deadlines.error} reload={deadlines.reload} />
      )}
      {section === "payees" && <PayeesPanel rows={payees.rows} error={payees.error} reload={payees.reload} />}
      {section === "import" && <ImportPanel onImported={staging.reload} />}
      {section === "verify" && <VerifyPanel rows={staging.rows} error={staging.error} reload={staging.reload} />}
      {section === "corrections" && <CorrectionsPanel rows={corrections.rows} error={corrections.error} reload={corrections.reload} />}
    </div>
  );
}

function FormLink({ raceId }: { raceId: string }) {
  const flags = useFeatures();
  if (!flags.nominationPay) return null;
  return (
    <Link className="nom-btn nom-btn-quiet" to={`/admin/nominations/forms/${raceId}`}>
      Edit form template
    </Link>
  );
}

function VerifyPayee({ id }: { id: string }) {
  const flags = useFeatures();
  const [note, setNote] = useState("");
  if (!flags.nominationPay) return null;
  return (
    <div className="nom-row-actions">
      <button
        type="button"
        className="nom-btn nom-btn-quiet"
        onClick={() => {
          void verifyPayee(id).then(() => setNote("Payee verified.")).catch(() => setNote("That payee couldn't be verified."));
        }}
      >
        Verify payee
      </button>
      {note ? <p role="status">{note}</p> : null}
    </div>
  );
}

function RacesPanel({ rows, error, reload }: { rows: AdminRace[] | null; error: string; reload: () => void }) {
  const [name, setName] = useState("");
  const [year, setYear] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  async function add() {
    if (!name.trim() || busy) return;
    setBusy(true);
    setNote("");
    try {
      await nominationsApi.saveRace({ name: name.trim(), year: year ? Number(year) : null, status: "draft" });
      setName("");
      setYear("");
      setNote("Saved as a draft. It stays hidden until you verify and publish it.");
      reload();
    } catch (reason) {
      setNote(reason instanceof ApiError ? reason.message : "The race couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="nom-admin">
      <LoadState loading={rows === null && !error} error={error} onRetry={reload} />
      {rows && !rows.length && <NomEmpty title="No races in the editor yet">Add a race when you have an official form to check it against. Nothing here is published on its own.</NomEmpty>}
      <ul className="nom-list">
        {(rows ?? []).map((race) => (
          <li key={race.id} className="nom-card gx-glass">
            <p className="nom-horse">{race.name}</p>
            <p className="nom-meta">{[race.year ? String(race.year) : "", race.grade, race.status].filter(Boolean).join(" · ")}</p>
            <AdminRaceDocuments raceId={race.id} formUrl={race.formUrl} />
            <FormLink raceId={race.id} />
          </li>
        ))}
      </ul>
      <form
        className="nom-card gx-glass nom-form"
        onSubmit={(event) => {
          event.preventDefault();
          void add();
        }}
      >
        <label className="nom-field">
          <span>Race name</span>
          <input value={name} maxLength={120} onChange={(event) => setName(event.target.value)} />
        </label>
        <label className="nom-field">
          <span>Year</span>
          <input value={year} inputMode="numeric" maxLength={4} onChange={(event) => setYear(event.target.value.replace(/\D/g, "").slice(0, 4))} />
        </label>
        <button type="submit" className="nom-btn" disabled={busy || !name.trim()}>
          {busy ? "Saving…" : "Add draft race"}
        </button>
        {note && <p role="status">{note}</p>}
      </form>
    </section>
  );
}

function DeadlinesPanel({
  races,
  rows,
  error,
  reload,
}: {
  races: AdminRace[];
  rows: AdminDeadline[] | null;
  error: string;
  reload: () => void;
}) {
  const [raceId, setRaceId] = useState("");
  const [label, setLabel] = useState("");
  const [dueOn, setDueOn] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const selected = raceId || races[0]?.id || "";
  async function add() {
    if (!selected || !label.trim() || busy) return;
    setBusy(true);
    try {
      await nominationsApi.saveDeadline({ raceId: selected, label: label.trim(), dueOn: dueOn || null, status: "draft", verification: "unverified" });
      setLabel("");
      setDueOn("");
      setNote("Saved as an unverified draft.");
      reload();
    } catch (reason) {
      setNote(reason instanceof ApiError ? reason.message : "The deadline couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="nom-admin">
      <LoadState loading={rows === null && !error} error={error} onRetry={reload} />
      {rows && !rows.length && <NomEmpty title="No deadlines in the editor">Add one under a draft race. Members see it only after verification.</NomEmpty>}
      <ul className="nom-list">
        {(rows ?? []).map((row) => (
          <li key={row.id} className="nom-card gx-glass">
            <p className="nom-horse">{row.label}</p>
            <p className="nom-meta">{[row.dueOn, row.verification, row.status].filter(Boolean).join(" · ")}</p>
          </li>
        ))}
      </ul>
      <form
        className="nom-card gx-glass nom-form"
        onSubmit={(event) => {
          event.preventDefault();
          void add();
        }}
      >
        <GlassSelect
          label="Race"
          value={selected}
          onChange={setRaceId}
          options={races.length ? races.map((race) => ({ value: race.id, label: race.name })) : [{ value: "", label: "Add a race first" }]}
        />
        <label className="nom-field">
          <span>Label</span>
          <input value={label} maxLength={80} onChange={(event) => setLabel(event.target.value)} placeholder="Sustaining payment" />
        </label>
        <label className="nom-field">
          <span>Due date</span>
          <input value={dueOn} inputMode="numeric" placeholder="YYYY-MM-DD" maxLength={10} onChange={(event) => setDueOn(event.target.value)} />
        </label>
        <button type="submit" className="nom-btn" disabled={busy || !label.trim() || !selected}>
          {busy ? "Saving…" : "Add draft deadline"}
        </button>
        {note && <p role="status">{note}</p>}
      </form>
    </section>
  );
}

function PayeesPanel({ rows, error, reload }: { rows: AdminPayee[] | null; error: string; reload: () => void }) {
  const [name, setName] = useState("");
  const [payableTo, setPayableTo] = useState("");
  const [howToPay, setHowToPay] = useState("");
  const [paymentUrl, setPaymentUrl] = useState("");
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  async function add() {
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      await nominationsApi.savePayee({
        name: name.trim(),
        payableTo: payableTo.trim(),
        howToPay: howToPay.trim(),
        paymentUrl: paymentUrl.trim(),
        paymentUrlVerified: verified,
        status: verified ? "verified" : "draft",
      });
      setName("");
      setPayableTo("");
      setHowToPay("");
      setPaymentUrl("");
      setVerified(false);
      setNote("Payee saved. A payment link is offered to members only when you mark it verified.");
      reload();
    } catch (reason) {
      setNote(reason instanceof ApiError ? reason.message : "The payee couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="nom-admin">
      <LoadState loading={rows === null && !error} error={error} onRetry={reload} />
      {rows && !rows.length && <NomEmpty title="No payees yet">Add the association that receives the payment. Stayblz does not hold the money.</NomEmpty>}
      <ul className="nom-list">
        {(rows ?? []).map((row) => (
          <li key={row.id} className="nom-card gx-glass">
            <p className="nom-horse">{row.name}</p>
            <p className="nom-meta">{[row.payableTo, row.paymentUrlVerified ? "Verified link" : "No verified link", row.status].filter(Boolean).join(" · ")}</p>
            {row.howToPay ? <p>{row.howToPay}</p> : null}
            <VerifyPayee id={row.id} />
          </li>
        ))}
      </ul>
      <form
        className="nom-card gx-glass nom-form"
        onSubmit={(event) => {
          event.preventDefault();
          void add();
        }}
      >
        <label className="nom-field">
          <span>Payee name</span>
          <input value={name} maxLength={120} onChange={(event) => setName(event.target.value)} />
        </label>
        <label className="nom-field">
          <span>Make check payable to</span>
          <input value={payableTo} maxLength={160} onChange={(event) => setPayableTo(event.target.value)} />
        </label>
        <label className="nom-field">
          <span>How to pay</span>
          <textarea value={howToPay} maxLength={400} rows={3} onChange={(event) => setHowToPay(event.target.value)} />
        </label>
        <label className="nom-field">
          <span>Payment page URL</span>
          <input value={paymentUrl} inputMode="url" maxLength={400} onChange={(event) => setPaymentUrl(event.target.value)} placeholder="https://" />
        </label>
        <button type="button" className="nom-chip" aria-pressed={verified} onClick={() => setVerified((on) => !on)}>
          {verified ? "Payment link verified" : "Mark payment link verified"}
        </button>
        <button type="submit" className="nom-btn" disabled={busy || !name.trim()}>
          {busy ? "Saving…" : "Add payee"}
        </button>
        {note && <p role="status">{note}</p>}
      </form>
    </section>
  );
}

function ImportPanel({ onImported }: { onImported: () => void }) {
  const [csv, setCsv] = useState("");
  const [tab, setTab] = useState("Deadlines");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  async function send(text: string) {
    if (!text.trim() || busy) return;
    setBusy(true);
    setNote("");
    try {
      const result = await nominationsApi.importCsv(text, tab);
      const count = result.imported;
      setNote(`${count} row${count === 1 ? "" : "s"} staged. Nothing was published.`);
      setCsv("");
      onImported();
    } catch (reason) {
      setNote(reason instanceof ApiError ? reason.message : "The file couldn't be staged.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="nom-admin">
      <NomEmpty title="Import leads into staging">
        Paste a spreadsheet export or choose a CSV. Rows wait in staging until you verify each one. This does not publish anything.
      </NomEmpty>
      <form
        className="nom-card gx-glass nom-form"
        onSubmit={(event) => {
          event.preventDefault();
          void send(csv);
        }}
      >
        <GlassSelect
          label="Sheet"
          value={tab}
          onChange={setTab}
          options={[
            { value: "Races", label: "Races" },
            { value: "Deadlines", label: "Deadlines" },
            { value: "Payees", label: "Payees" },
          ]}
        />
        <label className="nom-field">
          <span>CSV</span>
          <textarea value={csv} rows={6} onChange={(event) => setCsv(event.target.value)} placeholder="Paste rows here" />
        </label>
        <label className="nom-btn nom-file">
          Choose a CSV
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              void file.text().then((text) => void send(text));
            }}
          />
        </label>
        <button type="submit" className="nom-btn" disabled={busy || !csv.trim()}>
          {busy ? "Staging…" : "Stage import"}
        </button>
        {note && <p role="status">{note}</p>}
      </form>
    </section>
  );
}

function VerifyPanel({ rows, error, reload }: { rows: StagingRow[] | null; error: string; reload: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  const [verifiedOn, setVerifiedOn] = useState("");
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  async function publish(id: string) {
    if (!url.trim() || busy) return;
    setBusy(true);
    try {
      await nominationsApi.verifyStaging(id, { officialUrl: url.trim(), lastVerifiedOn: verifiedOn.trim(), sourceLabel: source.trim() });
      setOpen(null);
      setUrl("");
      setVerifiedOn("");
      setSource("");
      setNote("Verified and published. Members can see this deadline.");
      reload();
    } catch (reason) {
      setNote(reason instanceof ApiError ? reason.message : "That row couldn't be verified.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="nom-admin">
      <LoadState loading={rows === null && !error} error={error} onRetry={reload} />
      {rows && !rows.length && (
        <NomEmpty title="Nothing is waiting to verify">Import a lead list first. Members only see a deadline after you attach the official form and a last-verified date.</NomEmpty>
      )}
      <ul className="nom-list">
        {(rows ?? []).map((row) => (
          <li key={row.id} className="nom-card gx-glass">
            <p className="nom-horse">{row.summary}</p>
            <p className="nom-meta">{[row.sheetTab, row.rowNumber ? `Row ${row.rowNumber}` : "", row.state].filter(Boolean).join(" · ")}</p>
            {row.note ? <p>{row.note}</p> : null}
            {open === row.id ? (
              <form
                className="nom-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void publish(row.id);
                }}
              >
                <label className="nom-field">
                  <span>Official form URL</span>
                  <input value={url} inputMode="url" onChange={(event) => setUrl(event.target.value)} placeholder="https://" />
                </label>
                <label className="nom-field">
                  <span>Last verified</span>
                  <input value={verifiedOn} inputMode="numeric" placeholder="YYYY-MM-DD" maxLength={10} onChange={(event) => setVerifiedOn(event.target.value)} />
                </label>
                <label className="nom-field">
                  <span>Source label</span>
                  <input value={source} maxLength={120} onChange={(event) => setSource(event.target.value)} />
                </label>
                <button type="submit" className="nom-btn" disabled={busy || !url.trim() || !verifiedOn.trim()}>
                  {busy ? "Saving…" : "Verify and publish"}
                </button>
              </form>
            ) : (
              <button type="button" className="nom-btn" onClick={() => setOpen(row.id)}>
                Verify
              </button>
            )}
          </li>
        ))}
      </ul>
      {note && <p role="status">{note}</p>}
    </section>
  );
}

function CorrectionsPanel({ rows, error, reload }: { rows: Correction[] | null; error: string; reload: () => void }) {
  const [busy, setBusy] = useState("");
  async function decide(id: string, status: "applied" | "declined") {
    setBusy(id);
    try {
      await nominationsApi.decideCorrection(id, status);
      reload();
    } finally {
      setBusy("");
    }
  }
  return (
    <section className="nom-admin">
      <LoadState loading={rows === null && !error} error={error} onRetry={reload} />
      {rows && !rows.length && <NomEmpty title="No corrections waiting">When a member reports a change, it lands here for you to apply or decline.</NomEmpty>}
      <ul className="nom-list">
        {(rows ?? []).map((row) => (
          <li key={row.id} className="nom-card gx-glass">
            <p className="nom-horse">{row.raceName || "Correction"}</p>
            <p className="nom-meta">{[row.deadlineLabel, row.status].filter(Boolean).join(" · ")}</p>
            <p>{row.message}</p>
            {row.status === "open" && (
              <div className="nom-row-actions">
                <button type="button" className="nom-btn" disabled={busy === row.id} onClick={() => void decide(row.id, "applied")}>
                  Apply
                </button>
                <button type="button" className="nom-btn nom-btn-quiet" disabled={busy === row.id} onClick={() => void decide(row.id, "declined")}>
                  Decline
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
