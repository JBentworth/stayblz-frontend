import { useEffect, useMemo, useRef, useState } from "react";
import type { HorseDetail } from "../components/community/api";
import {
  defaultPublicFactPicks,
  loadPublicFacts,
  publicFactsError,
  savePublicFacts,
  type PublicFactsAnswer,
} from "./publicFacts";
import type { PublicFactField } from "./publicFactsParse";
import { parseFillReport } from "./horsePageFacts";
import { horseCareerSummaryOn } from "../features/flags";
import { community } from "../components/community/api";

async function communityHorse(id: string): Promise<HorseDetail | null> {
  try {
    const body = await community.horse(id);
    return body.horse;
  } catch {
    return null;
  }
}

const ABOUT_NOTE = new Set<PublicFactField>(["breeder", "owner", "jockey", "careerRecord", "careerEarnings", "peakSpeedFigure"]);

function fieldNote(field: PublicFactField): string {
  if (ABOUT_NOTE.has(field)) return "Blank · saved in About";
  if (field === "foalingDate") return "Blank · sets the foal year";
  if (field === "stateBred") return "Blank · sets the foaling state";
  return "Blank on this horse";
}
import { RaceHistoryPreview, ReferenceLinks, SourcePills } from "./PublicLookupNotice";
import "./publicFacts.css";

export default function PublicFactsFill({
  horse,
  onSaved,
  onBusy,
}: {
  horse: HorseDetail;
  onSaved: (horse: HorseDetail) => void;
  onBusy?: (busy: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [answer, setAnswer] = useState<PublicFactsAnswer | null>(null);
  const [picks, setPicks] = useState<Record<string, boolean>>({});
  const selected = useMemo(() => Object.values(picks).filter(Boolean).length, [picks]);
  const empty = Boolean(
    answer && !answer.fields.length && !answer.records.length && !answer.raceHistory.length && !answer.referenceLinks.length && !answer.suggestedBio,
  );
  const panelRef = useRef<HTMLElement>(null);
  const careerOn = horseCareerSummaryOn();

  useEffect(() => {
    if (!open) return;
    panelRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open, answer, busy]);

  async function lookup() {
    if (busy) return;
    setOpen(true);
    setBusy(true);
    onBusy?.(true);
    setError("");
    setNote("");
    try {
      const next = await loadPublicFacts(horse);
      setAnswer(next);
      setPicks(defaultPublicFactPicks(next, horse));
      if (careerOn) {
        const report = parseFillReport(next);
        if (report.summary) setNote(report.summary);
        const fresh = await communityHorse(horse.id);
        if (fresh) onSaved(fresh);
      }
    } catch (reason) {
      setAnswer(null);
      setError(publicFactsError(reason));
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  }

  async function save() {
    if (!answer || saving || !selected) return;
    setSaving(true);
    setError("");
    setNote("");
    try {
      const result = await savePublicFacts(horse, answer, picks);
      if (!result.saved) {
        setNote("No selected fields could be saved.");
        return;
      }
      onSaved(result.horse);
      let summary = result.pending ? "Sent to the other owners. It shows once one of them accepts it." : "Selected public info was saved.";
      if (careerOn) {
        const report = parseFillReport(answer);
        if (report.summary) summary = report.summary;
        else if (answer.fillSummary) summary = answer.fillSummary;
        else if (result.saved) summary = `Filled ${result.saved} field${result.saved === 1 ? "" : "s"} from public info.`;
        const fresh = await communityHorse(horse.id);
        if (fresh) onSaved(fresh);
      }
      setNote(summary);
      setOpen(false);
      setAnswer(null);
    } catch (reason) {
      setError(publicFactsError(reason));
    } finally {
      setSaving(false);
    }
  }

  function toggle(id: string) {
    setPicks((current) => ({ ...current, [id]: !current[id] }));
  }

  return (
    <div className="pf-fill">
      <button type="button" className="cm-btn pf-open" onClick={() => void lookup()} disabled={busy}>
        {busy ? "Looking up public info…" : "Fill from public info"}
      </button>
      {note && !open ? <p className="pf-note hc-fill-summary" role="status">{note}</p> : null}
      {careerOn && answer && !empty && (answer.reason || answer.liveWebNote) ? (
        <p className="pf-note" role="status">{answer.reason || answer.liveWebNote}</p>
      ) : null}
      {open ? (
        <section ref={panelRef} className="pf-panel gx-glass" aria-labelledby="pf-fill-title">
          <div className="pf-head">
            <p className="pf-micro">Public info</p>
            <h2 id="pf-fill-title">Fill from public info</h2>
            <p>Review each public fact, then save only the fields you approve.</p>
          </div>
          {busy ? <p className="pf-note" role="status">Looking up public records for {horse.name}…</p> : null}
          {error ? <p className="pf-error" role="alert">{error}</p> : null}
          {empty ? (
            <div className="pf-empty">
              {careerOn ? (
                <>
                  <p>{answer?.reason || answer?.liveWebNote || (answer?.liveWebSkipped ? "The live web lookup was skipped." : `Stayblz could not fill ${horse.name} from public info.`)}</p>
                  <p>Add the details yourself, or try the lookup again.</p>
                  <button type="button" className="cm-btn" onClick={() => void lookup()}>
                    Try again
                  </button>
                </>
              ) : (
                <>
                  <p>No public records match {horse.name} yet.</p>
                  <p>Stayblz looks at stored race, sale, and pedigree pages. Add the details yourself, or try again after a public page is on file.</p>
                </>
              )}
            </div>
          ) : null}
          {answer && !empty ? (
            <>
              <ul className="pf-list">
                {answer.fields.map((field) => (
                  <li key={field.id}>
                    <button
                      type="button"
                      className={`pf-toggle${picks[field.id] ? " is-on" : ""}`}
                      aria-pressed={Boolean(picks[field.id])}
                      onClick={() => toggle(field.id)}
                    >
                      <span className="pf-check" aria-hidden="true" />
                      <span className="pf-copy">
                        <span className="pf-micro">{field.label}</span>
                        <strong>{field.value}</strong>
                        {field.current ? <small>Already filled: {field.current}</small> : <small>{fieldNote(field.field)}</small>}
                      </span>
                      <span className="pf-pill">{field.source}</span>
                    </button>
                  </li>
                ))}
                {answer.records.map((race) => (
                  <li key={race.id}>
                    <button
                      type="button"
                      className={`pf-toggle${picks[race.id] ? " is-on" : ""}`}
                      aria-pressed={Boolean(picks[race.id])}
                      onClick={() => toggle(race.id)}
                    >
                      <span className="pf-check" aria-hidden="true" />
                      <span className="pf-copy">
                        <span className="pf-micro">{race.label}</span>
                        <strong>{race.value}</strong>
                      </span>
                      <span className="pf-pill">{race.source}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <SourcePills sources={answer.sources} />
              <RaceHistoryPreview rows={answer.raceHistory} />
              <ReferenceLinks links={answer.referenceLinks} />
              <div className="pf-actions">
                <button type="button" className="cm-btn" onClick={() => { setOpen(false); setAnswer(null); setError(""); }}>
                  Cancel
                </button>
                <button type="button" className="cm-btn cm-btn-primary" disabled={!selected || saving} onClick={() => void save()}>
                  {saving ? "Saving…" : "Save selected fields"}
                </button>
              </div>
            </>
          ) : null}
          {answer && empty ? (
            <button type="button" className="cm-btn" onClick={() => { setOpen(false); setAnswer(null); }}>
              Close
            </button>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
