import { useEffect, useState } from "react";
import { useFeatures } from "../../features/flags";
import {
  ApiError,
  nominationsApi,
  type AdminDeadline,
  type AdminRace,
  type AdminTrack,
  type BulkResult,
  type DraftReport,
  type IneligibleRow,
} from "../api";
import { dayLabel, moneyCents, paymentKindLabel } from "../format";
import { LoadState } from "../ui";

type PreviewRow = {
  id: string;
  name: string;
  track: string;
  date: string | null;
  kind: string;
  amountCents: number | null;
  pdfUrl: string;
};

function httpsUrl(value: string): string {
  return /^https:\/\//i.test(value) ? value : "";
}

/** Eligible drafts to spot-check. The dry run only returns counts, so the rows are joined here. */
export function buildPreview(races: AdminRace[], deadlines: AdminDeadline[], tracks: AdminTrack[], ineligible: IneligibleRow[]): PreviewRow[] {
  const blocked = new Set(ineligible.filter((row) => row.kind === "race").flatMap((row) => [row.id, row.raceId]).filter(Boolean));
  const trackName = new Map(tracks.map((track) => [track.id, track.name]));
  return races
    .filter((race) => race.status === "draft" && race.id && !blocked.has(race.id))
    .map((race) => {
      const dated = deadlines
        .filter((row) => row.raceId === race.id && row.dueOn)
        .sort((a, b) => ((a.dueOn ?? "") < (b.dueOn ?? "") ? -1 : 1));
      const next = dated[0];
      return {
        id: race.id,
        name: race.name || "Race",
        track: trackName.get(race.trackId) || "Track not on file",
        date: next?.dueOn ?? null,
        kind: next?.kind || "",
        amountCents: next?.amountCents ?? null,
        pdfUrl: httpsUrl(next?.formUrl || "") || httpsUrl(race.formUrl),
      };
    })
    .sort((a, b) => ((a.date ?? "9999") < (b.date ?? "9999") ? -1 : a.name.localeCompare(b.name)));
}

function countLine(races: number, deadlines: number, documents: number): string {
  const race = races === 1 ? "1 race" : `${races} races`;
  const deadline = deadlines === 1 ? "1 deadline" : `${deadlines} deadlines`;
  const form = documents === 1 ? "1 form" : `${documents} forms`;
  return `${race}, ${deadline}, and ${form}`;
}

/** Hidden unless /api/features reports nominationsBulkVerify. One confirm publishes the eligible drafts. */
export default function VerifyAll() {
  const flags = useFeatures();
  if (!flags.nominationsBulkVerify) return null;
  return <VerifyAllPanel />;
}

function VerifyAllPanel() {
  const [report, setReport] = useState<DraftReport | null>(null);
  const [dry, setDry] = useState<BulkResult | null>(null);
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [batchId, setBatchId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (batchId) return;
    let live = true;
    setError("");
    Promise.all([
      nominationsApi.drafts(),
      nominationsApi.verifyBulk({ scope: "all_drafts", dryRun: true }),
      nominationsApi.adminRaces({ status: "draft" }),
      nominationsApi.adminDeadlines(),
      nominationsApi.adminTracks(),
    ])
      .then(([drafts, preview, races, deadlines, tracks]) => {
        if (!live) return;
        setReport(drafts);
        setDry(preview);
        setRows(buildPreview(races, deadlines, tracks, preview.ineligible.length ? preview.ineligible : drafts.ineligible));
      })
      .catch((reason) => {
        if (!live) return;
        setError(reason instanceof ApiError ? reason.message : "The draft check couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [attempt, batchId]);

  const ready = dry?.counts.races ?? report?.ready ?? 0;
  const attention = report?.attention ?? dry?.ineligible.filter((row) => row.kind === "race").length ?? 0;
  const ineligible = dry?.ineligible.length ? dry.ineligible : report?.ineligible ?? [];
  const held = batchId !== null;

  async function confirm() {
    if (busy || held || ready < 1) return;
    setBusy(true);
    setNote("");
    try {
      const result = await nominationsApi.verifyBulk({ scope: "all_drafts", dryRun: false });
      if (result.batchId) {
        setBatchId(result.batchId);
        setNote(`Verified ${countLine(result.counts.races, result.counts.deadlines, result.counts.documents)}. Members can see them.`);
      } else {
        setNote("Those drafts were already verified.");
        setAttempt((n) => n + 1);
      }
    } catch (reason) {
      setNote(reason instanceof ApiError ? reason.message : "Those drafts couldn't be verified.");
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    if (busy || !batchId) return;
    setBusy(true);
    try {
      const result = await nominationsApi.unverifyBulk({ scope: "all_drafts", dryRun: false });
      setBatchId(null);
      setNote(result.alreadyUndone ? "That batch was already undone." : "Undone. Those drafts are hidden from members again.");
      setAttempt((n) => n + 1);
    } catch (reason) {
      setNote(reason instanceof ApiError ? reason.message : "That batch couldn't be undone.");
    } finally {
      setBusy(false);
    }
  }

  const verifyLabel = !dry ? "Verify eligible" : ready === 1 ? "Verify 1 eligible race" : `Verify ${ready} eligible races`;

  return (
    <section className="nom-admin nom-verify-all" aria-labelledby="nom-verify-all-title">
      <div className="nom-card gx-glass">
        <h2 id="nom-verify-all-title">Verify all</h2>
        <p className="nom-lead">Check the drafts, then verify the eligible ones in one step. A race with a problem stays a draft.</p>
        {report && dry && !held && (
          <p className="nom-countline">
            {ready === 1 ? "1 ready" : `${ready} ready`} · {attention === 1 ? "1 needs attention" : `${attention} need attention`}
            {report.counts.documents ? ` · ${report.counts.documents} ${report.counts.documents === 1 ? "form" : "forms"}` : ""}
          </p>
        )}
        {dry && !held && (
          <p className="nom-meta">This check would publish {countLine(dry.counts.races, dry.counts.deadlines, dry.counts.documents)}.</p>
        )}
        {report && report.unmapped.length > 0 && (
          <p className="nom-meta">
            {report.unmapped.length === 1 ? "1 race still has no track or state." : `${report.unmapped.length} races still have no track or state.`}
          </p>
        )}
        <LoadState loading={!report && !dry && !error} error={error} onRetry={() => setAttempt((n) => n + 1)} />
        {note && (
          <p className="nom-note" role="status">
            {note}
          </p>
        )}
        <div className="nom-row-actions">
          {held ? (
            <button type="button" className="nom-btn nom-btn-glass" disabled={busy} onClick={() => void undo()}>
              {busy ? "Undoing…" : "Undo this batch"}
            </button>
          ) : (
            <button type="button" className="nom-btn nom-btn-glass" disabled={busy || !dry || ready < 1} onClick={() => void confirm()}>
              {busy ? "Verifying…" : verifyLabel}
            </button>
          )}
        </div>
      </div>
      {rows.length > 0 && (
        <div className="nom-verify-list">
          <h3>{held ? "Verified in this batch" : "Ready to verify"}</h3>
          <ul className="nom-list">
            {rows.map((row) => (
              <li key={row.id} className="nom-card gx-glass">
                <p className="nom-horse">{row.name}</p>
                <p className="nom-meta">
                  {[row.track, dayLabel(row.date), row.kind ? paymentKindLabel(row.kind) : "", moneyCents(row.amountCents)].filter(Boolean).join(" · ")}
                </p>
                {row.pdfUrl ? (
                  <a className="nom-link nom-preview-pdf" href={row.pdfUrl} target="_blank" rel="noreferrer">
                    Official PDF
                  </a>
                ) : (
                  <p className="nom-meta">Official PDF is on file</p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {ineligible.length > 0 && (
        <div className="nom-verify-list">
          <h3>Left unchanged</h3>
          <ul className="nom-list">
            {ineligible.map((row) => (
              <li key={`${row.kind}-${row.id || row.name}`} className="nom-card gx-glass">
                <p className="nom-horse">{row.name}</p>
                <p className="nom-meta">{row.reasons.length ? row.reasons.join(" · ") : "Not eligible"}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
