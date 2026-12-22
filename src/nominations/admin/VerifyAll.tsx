import { useEffect, useState } from "react";
import { useFeatures } from "../../features/flags";
import { BatchUndo } from "./AdminActions";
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

/** Eligible drafts to spot-check. The dry run only returns counts, so the rows are joined here. Seed leads are drafts too, but nobody has started on them. */
export function buildPreview(races: AdminRace[], deadlines: AdminDeadline[], tracks: AdminTrack[], ineligible: IneligibleRow[]): PreviewRow[] {
  const blocked = new Set(ineligible.filter((row) => row.kind === "race").flatMap((row) => [row.id, row.raceId]).filter(Boolean));
  const trackName = new Map(tracks.map((track) => [track.id, track.name]));
  return races
    .filter((race) => race.status === "draft" && !race.seedOnly && race.id && !blocked.has(race.id))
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

/**
 * Hidden unless /api/features reports nominationsBulkVerify. Review only (Stage 1 safety fix): it runs the dry run
 * and lists what passes the draft checks, but it never verifies or publishes. The server refuses a real bulk run
 * (409 bulk_verify_disabled). Each deadline is verified on its own against its official form, then its race is published.
 */
export default function VerifyAll() {
  const flags = useFeatures();
  if (!flags.nominationsBulkVerify) return null;
  return (
    <>
      <VerifyAllPanel />
      <BatchUndo />
    </>
  );
}

function problemText(reason: unknown, fallback: string): string {
  if (reason instanceof ApiError) {
    if (reason.code === "bulk_verify_disabled") return "Bulk verify is turned off. Verify each deadline against its official form, then publish its race.";
    if (reason.code === "route_not_found") return "The draft review is turned off on the server.";
    return reason.message || fallback;
  }
  return fallback;
}

function VerifyAllPanel() {
  const [report, setReport] = useState<DraftReport | null>(null);
  const [dry, setDry] = useState<BulkResult | null>(null);
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setError("");
    setBusy(true);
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
        setError(problemText(reason, "The draft check couldn't be loaded."));
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [attempt]);

  const ready = dry?.counts.races ?? report?.ready ?? 0;
  const attention = report?.attention ?? dry?.ineligible.filter((row) => row.kind === "race").length ?? 0;
  const ineligible = dry?.ineligible.length ? dry.ineligible : report?.ineligible ?? [];

  return (
    <section className="nom-admin nom-verify-all" aria-labelledby="nom-verify-all-title">
      <div className="nom-card gx-glass">
        <h2 id="nom-verify-all-title">Review drafts</h2>
        <p className="nom-lead">
          A review list only. Nothing here verifies or publishes. Check each deadline against its official form and verify it on its own, then publish
          its race. Members see a race only after both steps.
        </p>
        {report && dry && (
          <p className="nom-countline">
            {ready === 1 ? "1 ready to check" : `${ready} ready to check`} · {attention === 1 ? "1 needs attention" : `${attention} need attention`}
            {report.counts.documents ? ` · ${report.counts.documents} ${report.counts.documents === 1 ? "form" : "forms"}` : ""}
          </p>
        )}
        {dry && (
          <p className="nom-meta">
            {countLine(dry.counts.races, dry.counts.deadlines, dry.counts.documents)} pass the draft checks. Passing is not verification, and they stay
            drafts.
          </p>
        )}
        {report && report.unmapped.length > 0 && (
          <p className="nom-meta">
            {report.unmapped.length === 1 ? "1 race still has no track or state." : `${report.unmapped.length} races still have no track or state.`}
          </p>
        )}
        <LoadState loading={!report && !dry && !error} error={error} onRetry={() => setAttempt((n) => n + 1)} />
        <div className="nom-row-actions">
          <button type="button" className="nom-btn nom-btn-glass" disabled={busy} onClick={() => setAttempt((n) => n + 1)}>
            {busy ? "Checking…" : "Check again"}
          </button>
        </div>
      </div>
      {rows.length > 0 && (
        <div className="nom-verify-list">
          <h3>Ready to check</h3>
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
          <h3>Needs attention</h3>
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
