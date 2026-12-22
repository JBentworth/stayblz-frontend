import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useFeatures } from "../../features/flags";
import { verifyPayee } from "../pay/api";
import GlassSelect from "../../components/stallions/GlassSelect";
import { ApiError, nominationsApi, type AdminDeadline, type AdminPayee, type AdminRace, type Correction, type OfficialProof, type StagingRow } from "../api";
import { AdminRaceDocuments } from "../Documents";
import { FilterChips, LoadState, NomEmpty } from "../ui";
import { dayLabel } from "../format";
import VerifyAll from "./VerifyAll";
import { DeadlineActions, HistoryPanel, ProofForm, RaceActions, today } from "./AdminActions";
import "../nominations.css";

/** A saved-or-failed line under a form. Failures read as errors, not as a quiet status. */
type Note = { text: string; ok: boolean } | null;
function NoteLine({ note }: { note: Note }) {
  if (!note) return null;
  return note.ok ? (
    <p className="nom-state" role="status">
      {note.text}
    </p>
  ) : (
    <p className="nom-error" role="alert">
      {note.text}
    </p>
  );
}
const failed = (reason: unknown, fallback: string): Note => ({ text: reason instanceof ApiError ? reason.message : fallback, ok: false });

/** One word for where a race stands. Admin only: members never see drafts or seed labels from here. */
function raceStanding(race: AdminRace): { label: string; tone: string } {
  if (race.seedOnly) return { label: "Seed file", tone: "is-seed" };
  if (race.status === "published") return { label: "Published", tone: "is-paid" };
  if (race.status === "draft") return { label: "Draft", tone: "is-warn" };
  return { label: race.status.charAt(0).toUpperCase() + race.status.slice(1), tone: "is-muted" };
}

function deadlineStanding(row: AdminDeadline): { label: string; tone: string } {
  if (row.seedOnly) return { label: "Seed file", tone: "is-seed" };
  if (row.status === "cancelled" || row.status === "superseded") return { label: row.status === "cancelled" ? "Cancelled" : "Replaced", tone: "is-muted" };
  if (row.verification === "disputed") return { label: "Disputed", tone: "is-danger" };
  if (row.verification === "verified" && row.status === "published") return { label: "Live", tone: "is-paid" };
  if (row.verification === "verified") return { label: "Verified, not published", tone: "is-warn" };
  return { label: "Needs verification", tone: "is-warn" };
}

function Standing({ value }: { value: { label: string; tone: string } }) {
  return <span className={`nom-pill ${value.tone}`}>{value.label}</span>;
}

function verifiedLine(label: string, on: string | null) {
  return [label, on ? `last verified ${dayLabel(on, on)}` : ""].filter(Boolean).join(" · ");
}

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

type Section = "races" | "deadlines" | "payees" | "import" | "verify" | "corrections" | "history";
const SECTIONS: { value: Section; label: string }[] = [
  { value: "races", label: "Races" },
  { value: "deadlines", label: "Deadlines" },
  { value: "payees", label: "Payees" },
  { value: "import", label: "Import" },
  { value: "verify", label: "Verify" },
  { value: "corrections", label: "Corrections" },
  { value: "history", label: "History" },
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
      {section === "history" && <HistoryPanel />}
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

function VerifyPayee({ id, onChanged }: { id: string; onChanged: () => void }) {
  const flags = useFeatures();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  if (!flags.nominationPay) return null;
  async function verify(proof: OfficialProof) {
    setBusy(true);
    setNote(null);
    try {
      await verifyPayee(id, proof);
      setOpen(false);
      setNote({ text: "Payee verified.", ok: true });
      onChanged();
    } catch (reason) {
      setNote(failed(reason, "That payee couldn't be verified."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="nom-row-actions">
      {open ? (
        <ProofForm
          initial={{ lastVerifiedOn: today() }}
          actions={[{ label: "Verify payee", run: (proof) => void verify(proof) }]}
          busy={busy}
          onCancel={() => setOpen(false)}
          labelled={false}
        />
      ) : (
        <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setOpen(true)}>
          Verify payee…
        </button>
      )}
      <NoteLine note={note} />
    </div>
  );
}

type RaceView = "all" | "draft" | "published" | "breed" | "seed";
const RACE_VIEWS: { value: RaceView; label: string }[] = [
  { value: "all", label: "All" },
  { value: "draft", label: "Drafts" },
  { value: "published", label: "Published" },
  { value: "breed", label: "No breed" },
  { value: "seed", label: "Seed file" },
];

function RacesPanel({ rows, error, reload }: { rows: AdminRace[] | null; error: string; reload: () => void }) {
  const [name, setName] = useState("");
  const [year, setYear] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const [view, setView] = useState<RaceView>("all");
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (rows ?? []).filter((race) => {
      if (view === "seed" && !race.seedOnly) return false;
      if (view === "breed" && (race.seedOnly || race.breed)) return false;
      if (view !== "all" && view !== "seed" && view !== "breed" && (race.seedOnly || race.status !== view)) return false;
      return !q || race.name.toLowerCase().includes(q) || String(race.year ?? "").includes(q);
    });
  }, [rows, view, query]);
  async function add() {
    if (!name.trim() || busy) return;
    setBusy(true);
    setNote(null);
    try {
      await nominationsApi.saveRace({ name: name.trim(), year: year ? Number(year) : null, status: "draft" });
      setName("");
      setYear("");
      setNote({ text: "Saved as a draft. It stays hidden until you verify and publish it.", ok: true });
      reload();
    } catch (reason) {
      setNote(failed(reason, "The race couldn't be saved."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="nom-admin">
      {rows && rows.length > 0 && (
        <div className="nom-admin-filters">
          <label className="nom-field">
            <span>Find a race</span>
            <input type="search" value={query} maxLength={80} autoComplete="off" placeholder="Name or year" onChange={(event) => setQuery(event.target.value)} />
          </label>
          <FilterChips label="Show races" value={view} options={RACE_VIEWS} onChange={setView} />
          <p className="nom-countline" aria-live="polite">
            {shown.length === rows.length ? `${rows.length} races` : `${shown.length} of ${rows.length} races`}
          </p>
        </div>
      )}
      <LoadState loading={rows === null && !error} error={error} onRetry={reload} />
      {rows && !rows.length && <NomEmpty title="No races in the editor yet">Add a race when you have an official form to check it against. Nothing here is published on its own.</NomEmpty>}
      {rows && rows.length > 0 && !shown.length && <p className="nom-meta">No races match. Clear the search or pick another filter.</p>}
      <ul className="nom-list">
        {shown.map((race) => (
          <li key={race.id} className="nom-card gx-glass nom-admin-card">
            <div className="nom-admin-card-head">
              <p className="nom-horse">{race.name}</p>
              <Standing value={raceStanding(race)} />
            </div>
            <p className="nom-meta">{[race.year ? String(race.year) : "", race.grade].filter(Boolean).join(" · ")}</p>
            {!race.seedOnly && race.lastVerifiedOn ? <p className="nom-meta">{verifiedLine(race.sourceLabel, race.lastVerifiedOn)}</p> : null}
            <RaceActions race={race} onChanged={reload} />
            {race.seedOnly ? null : (
              <>
                <AdminRaceDocuments raceId={race.id} formUrl={race.formUrl} />
                <FormLink raceId={race.id} />
              </>
            )}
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
        <NoteLine note={note} />
      </form>
    </section>
  );
}

type DeadlineView = "all" | "todo" | "live" | "seed";
const DEADLINE_VIEWS: { value: DeadlineView; label: string }[] = [
  { value: "all", label: "All" },
  { value: "todo", label: "Needs verification" },
  { value: "live", label: "Live" },
  { value: "seed", label: "Seed file" },
];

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
  const [note, setNote] = useState<Note>(null);
  const [view, setView] = useState<DeadlineView>("all");
  const [forRace, setForRace] = useState("");
  // Seed-file races are not database rows, so a deadline can't be stored under one.
  const stored = races.filter((race) => !race.seedOnly);
  const names = new Map(races.map((race) => [race.id, race.name]));
  const selected = raceId || stored[0]?.id || "";
  const shown = useMemo(
    () =>
      (rows ?? []).filter((row) => {
        if (forRace && row.raceId !== forRace) return false;
        if (view === "seed") return row.seedOnly;
        if (view === "todo") return !row.seedOnly && row.verification !== "verified" && row.status !== "cancelled" && row.status !== "superseded";
        if (view === "live") return !row.seedOnly && row.verification === "verified" && row.status === "published";
        return true;
      }),
    [rows, view, forRace],
  );
  const raceOptions = useMemo(() => {
    const named = new Map(races.map((race) => [race.id, race.name]));
    const ids = [...new Set((rows ?? []).map((row) => row.raceId))];
    return ids.map((id) => ({ value: id, label: named.get(id) || "Unnamed race" })).sort((x, y) => x.label.localeCompare(y.label));
  }, [rows, races]);
  async function add() {
    if (!selected || !label.trim() || busy) return;
    setBusy(true);
    setNote(null);
    try {
      await nominationsApi.saveDeadline({ raceId: selected, label: label.trim(), dueOn: dueOn || null, status: "draft", verification: "unverified" });
      setLabel("");
      setDueOn("");
      setNote({ text: "Saved as an unverified draft.", ok: true });
      reload();
    } catch (reason) {
      setNote(failed(reason, "The deadline couldn't be saved."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="nom-admin">
      {rows && rows.length > 0 && (
        <div className="nom-admin-filters">
          <GlassSelect label="Show race" value={forRace} onChange={setForRace} options={[{ value: "", label: "All races" }, ...raceOptions]} />
          <FilterChips label="Show deadlines" value={view} options={DEADLINE_VIEWS} onChange={setView} />
          <p className="nom-countline" aria-live="polite">
            {shown.length === rows.length ? `${rows.length} deadlines` : `${shown.length} of ${rows.length} deadlines`}
          </p>
        </div>
      )}
      <LoadState loading={rows === null && !error} error={error} onRetry={reload} />
      {rows && !rows.length && <NomEmpty title="No deadlines in the editor">Add one under a draft race. Members see it only after verification.</NomEmpty>}
      {rows && rows.length > 0 && !shown.length && <p className="nom-meta">No deadlines match these filters.</p>}
      <ul className="nom-list">
        {shown.map((row) => (
          <li key={row.id} className="nom-card gx-glass nom-admin-card">
            <div className="nom-admin-card-head">
              <p className="nom-horse">{row.label || "Deadline"}</p>
              <Standing value={deadlineStanding(row)} />
            </div>
            <p className="nom-meta">{[names.get(row.raceId), dayLabel(row.dueOn)].filter(Boolean).join(" · ")}</p>
            {!row.seedOnly && row.lastVerifiedOn ? <p className="nom-meta">{verifiedLine(row.sourceLabel, row.lastVerifiedOn)}</p> : null}
            <DeadlineActions deadline={row} onChanged={reload} />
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
          options={stored.length ? stored.map((race) => ({ value: race.id, label: race.name })) : [{ value: "", label: "Add a race first" }]}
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
        <NoteLine note={note} />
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
  const [officialUrl, setOfficialUrl] = useState("");
  const [verifiedOn, setVerifiedOn] = useState(today);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const ready = !!name.trim() && (!verified || (!!officialUrl.trim() && /^\d{4}-\d{2}-\d{2}$/.test(verifiedOn.trim())));
  async function add() {
    if (!ready || busy) return;
    setBusy(true);
    setNote(null);
    try {
      await nominationsApi.savePayee({
        name: name.trim(),
        payableTo: payableTo.trim(),
        howToPay: howToPay.trim(),
        paymentUrl: paymentUrl.trim(),
        paymentUrlVerified: verified,
        status: verified ? "verified" : "draft",
        ...(verified ? { officialUrl: officialUrl.trim(), lastVerifiedOn: verifiedOn.trim() } : {}),
      });
      setName("");
      setOfficialUrl("");
      setPayableTo("");
      setHowToPay("");
      setPaymentUrl("");
      setVerified(false);
      setNote({ text: "Payee saved. A payment link is offered to members only when you mark it verified.", ok: true });
      reload();
    } catch (reason) {
      setNote(failed(reason, "The payee couldn't be saved."));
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
            <VerifyPayee id={row.id} onChanged={reload} />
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
        {verified && (
          <>
            <label className="nom-field">
              <span>Official link (https)</span>
              <input value={officialUrl} inputMode="url" onChange={(event) => setOfficialUrl(event.target.value)} placeholder="https://" />
            </label>
            <label className="nom-field">
              <span>Last verified against it</span>
              <input value={verifiedOn} inputMode="numeric" placeholder="YYYY-MM-DD" maxLength={10} onChange={(event) => setVerifiedOn(event.target.value)} />
            </label>
          </>
        )}
        <button type="submit" className="nom-btn" disabled={busy || !ready}>
          {busy ? "Saving…" : "Add payee"}
        </button>
        <NoteLine note={note} />
      </form>
    </section>
  );
}

function ImportPanel({ onImported }: { onImported: () => void }) {
  const [csv, setCsv] = useState("");
  const [tab, setTab] = useState("Deadlines");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  async function send(text: string) {
    if (!text.trim() || busy) return;
    setBusy(true);
    setNote(null);
    try {
      const result = await nominationsApi.importCsv(text, tab);
      const count = result.imported;
      setNote({ text: `${count} row${count === 1 ? "" : "s"} staged. Nothing was published. Check each one under Verify.`, ok: true });
      setCsv("");
      onImported();
    } catch (reason) {
      setNote(failed(reason, "The file couldn't be staged."));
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
        <NoteLine note={note} />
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
  const [note, setNote] = useState<Note>(null);
  async function publish(id: string) {
    if (!url.trim() || busy) return;
    setBusy(true);
    setNote(null);
    try {
      const result = await nominationsApi.verifyStaging(id, { officialUrl: url.trim(), lastVerifiedOn: verifiedOn.trim(), sourceLabel: source.trim() });
      setOpen(null);
      setUrl("");
      setVerifiedOn("");
      setSource("");
      setNote({
        text:
          result?.published === true
            ? "Verified and published. Members can see this deadline."
            : `Verified, but the race is not published yet, so members can't see it.${result?.publishProblem ? ` ${result.publishProblem}` : ""}`,
        ok: true,
      });
      reload();
    } catch (reason) {
      setNote(failed(reason, "That row couldn't be verified."));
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
                <div className="nom-admin-actions">
                  <button type="submit" className="nom-btn" disabled={busy || !url.trim() || !verifiedOn.trim()}>
                    {busy ? "Saving…" : "Verify and publish"}
                  </button>
                  <button type="button" className="nom-btn nom-btn-quiet" disabled={busy} onClick={() => setOpen(null)}>
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <button type="button" className="nom-btn" onClick={() => setOpen(row.id)}>
                Verify
              </button>
            )}
          </li>
        ))}
      </ul>
      <NoteLine note={note} />
    </section>
  );
}

function CorrectionsPanel({ rows, error, reload }: { rows: Correction[] | null; error: string; reload: () => void }) {
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<Note>(null);
  async function decide(id: string, status: "applied" | "declined") {
    if (busy) return;
    setBusy(id);
    setNote(null);
    try {
      await nominationsApi.decideCorrection(id, status);
      setNote({ text: status === "applied" ? "Marked applied." : "Declined.", ok: true });
      reload();
    } catch (reason) {
      setNote(failed(reason, "That correction couldn't be saved."));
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
                <button type="button" className="nom-btn" disabled={busy !== ""} onClick={() => void decide(row.id, "applied")}>
                  {busy === row.id ? "Saving…" : "Apply"}
                </button>
                <button type="button" className="nom-btn nom-btn-quiet" disabled={busy !== ""} onClick={() => void decide(row.id, "declined")}>
                  Decline
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <NoteLine note={note} />
    </section>
  );
}
