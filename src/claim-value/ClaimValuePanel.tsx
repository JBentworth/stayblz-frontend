import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../api";
import { fmtDay } from "../appTime";
import { parseClaimValue, type ClaimEntryView, type ClaimValueView } from "./model";
import { displaySex } from "../share/horseDisplay";
import { displayTrackName } from "../share/horseHistory";

type Phase = { kind: "loading" } | { kind: "pending"; message: string; notes: string[] } | { kind: "ready"; value: ClaimValueView };

const PENDING = "Claiming value hasn't been saved for this horse yet.";
const UNAVAILABLE = "Claiming value isn't available on this server yet.";
const MISSING = "Claiming value isn't available for this link.";
const FAILED = "Claiming value couldn't be loaded.";

export default function ClaimValuePanel({ id, summary = false, latestStart = "" }: { id: string; summary?: boolean; latestStart?: string }) {
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });

  useEffect(() => {
    if (!id) {
      setPhase({ kind: "pending", message: PENDING, notes: [] });
      return;
    }
    const controller = new AbortController();
    setPhase({ kind: "loading" });
    api
      .get<unknown>(`/api/public/horses/${encodeURIComponent(id)}/claim-value`, { signal: controller.signal })
      .then((body) => {
        if (controller.signal.aborted) return;
        const parsed = parseClaimValue(body);
        if (!parsed || parsed.kind === "empty") {
          const name = parsed?.kind === "empty" ? parsed.horseName : "";
          const message = name
            ? `Claiming value hasn't been saved for ${name} yet.`
            : PENDING;
          setPhase({ kind: "pending", message, notes: [] });
          return;
        }
        if (parsed.kind === "unavailable") {
          setPhase({ kind: "pending", message: UNAVAILABLE, notes: [] });
          return;
        }
        setPhase({ kind: "ready", value: parsed.value });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const status = error instanceof ApiError ? error.status : 0;
        const code = error instanceof ApiError ? String(error.code ?? error.details?.code ?? "") : "";
        if (code === "claim_value_unavailable" || (status === 503 && code === "claim_value_unavailable")) {
          setPhase({ kind: "pending", message: UNAVAILABLE, notes: [] });
          return;
        }
        setPhase({ kind: "pending", message: status === 404 || status === 501 ? MISSING : FAILED, notes: [] });
      });
    return () => controller.abort();
  }, [id]);

  return (
    <section className="ph-value" aria-labelledby="ph-value-title">
      <p className="ph-kicker" id="ph-value-title">Claiming value</p>
      {phase.kind === "loading" ? <p className="ph-quiet-note" role="status">Checking the saved claiming value…</p> : null}
      {phase.kind === "pending" ? (
        <>
          <p className="ph-quiet-note" role="status">{phase.message}</p>
          {phase.notes.length ? (
            <ul className="ph-risks">
              {phase.notes.map((note) => <li key={note}>{note}</li>)}
            </ul>
          ) : null}
        </>
      ) : null}
      {phase.kind === "ready" ? <ValueBody value={phase.value} summary={summary} latestStart={latestStart} /> : null}
    </section>
  );
}

function knownFact(item: { label: string; value: string; unchecked: boolean }) {
  return !item.unchecked && item.value && !/^not checked$/i.test(item.value);
}

function savedDay(label: string): string {
  return label.replace(/^Saved\s+/i, "");
}

function readableTier(tier: string): string {
  const raw = tier.trim();
  const under = raw.match(/^under\s*\$?\s*(\d+(?:\.\d+)?)\s*k$/i);
  if (under) return `Claiming under $${(Number(under[1]) * 1000).toLocaleString("en-US")}`;
  const plus = raw.match(/^\$?\s*(\d+(?:\.\d+)?)\s*k\+$/i);
  if (plus) return `Claiming $${(Number(plus[1]) * 1000).toLocaleString("en-US")} and up`;
  const range = raw.match(/^\$?\s*(\d+(?:\.\d+)?)\s*k\s*[-–]\s*\$?\s*(\d+(?:\.\d+)?)\s*k$/i);
  if (range) return `Claiming $${(Number(range[1]) * 1000).toLocaleString("en-US")} to $${(Number(range[2]) * 1000).toLocaleString("en-US")}`;
  return raw;
}

function claimWhen(entry: ClaimEntryView): string {
  const parts = entry.when.split(" · ").map((part) => part.trim()).filter(Boolean);
  const track = parts.find((part) => !/^\d{4}-\d{2}-\d{2}$/.test(part) && !/^Race\s+\d+/i.test(part) && !/^\$/.test(part) && !/^under\s*\$/i.test(part));
  const race = parts.find((part) => /^Race\s+\d+/i.test(part));
  const date = parts.find((part) => /^\d{4}-\d{2}-\d{2}$/.test(part));
  const tier = parts.find((part) => /^\$/.test(part) || /^under\s*\$/i.test(part));
  return [
    track ? displayTrackName(track) : "",
    race || "",
    date ? fmtDay(date, { month: "short", day: "numeric", year: "numeric" }) : "",
    tier ? readableTier(tier) : "",
  ].filter(Boolean).join(" · ");
}

function recordWhenSaved(record: string, saved: string): string {
  const match = record.match(/(\d+)\s*(?:sts?|starts?)\s*:?\s*(\d+)\s*-\s*(\d+)\s*-\s*(\d+)/i);
  const line = match ? `${match[1]} starts, ${match[2]}-${match[3]}-${match[4]}` : record;
  return saved ? `Record when saved ${saved}: ${line}` : `Record when saved: ${line}`;
}

function ValueBody({ value, summary, latestStart }: { value: ClaimValueView; summary: boolean; latestStart: string }) {
  const title = value.nameLine || value.horseName;
  if (summary) {
    const saved = savedDay(value.savedLabel);
    return (
      <>
        {value.savedLabel ? <p className="ph-quiet-note">{value.savedLabel}</p> : null}
        {value.entries.map((entry) => {
          const facts = entry.facts.filter(knownFact);
          const compact = facts.filter((item) => !/black type/i.test(item.label) && item.label !== "Record");
          const notes = facts.filter((item) => /black type/i.test(item.label));
          const record = facts.find((item) => item.label === "Record");
          const racedSinceSave = Boolean(latestStart && entry.lastStartDate && latestStart > entry.lastStartDate);
          const risks = entry.risks.filter((risk) => {
            if (/not checked/i.test(risk.label)) return false;
            if (racedSinceSave && /days since last start|long layoff|not a long layoff/i.test(risk.label)) return false;
            return risk.tone === "caution";
          });
          return (
            <article className="ph-entry" key={entry.id}>
              {entry.when ? <p className="ph-claim-when">{claimWhen(entry)}</p> : null}
              {compact.length || record ? (
                <dl className="ph-claim-grid">
                  {compact.map((item) => (
                    <div className="ph-fact" key={item.label}>
                      <dt>{item.label}</dt>
                      <dd className="ph-num">{item.value}</dd>
                    </div>
                  ))}
                  {record ? (
                    <div className="ph-fact ph-fact-wide">
                      <dt>Record</dt>
                      <dd>{recordWhenSaved(record.value, saved)}</dd>
                    </div>
                  ) : null}
                </dl>
              ) : null}
              {notes.map((item) => (
                <p className="ph-claim-note" key={item.label}>
                  <span>{item.label}</span>
                  {item.value}
                </p>
              ))}
              {risks.length ? (
                <ul className="ph-risks">
                  {risks.map((risk) => (
                    <li className="is-caution" key={risk.label}>{risk.label}</li>
                  ))}
                </ul>
              ) : null}
            </article>
          );
        })}
      </>
    );
  }
  return (
    <>
      {value.savedLabel ? <p className="ph-quiet-note">{value.savedLabel}</p> : null}
      {value.reportGenerated ? <p className="ph-quiet-note">{value.reportGenerated}</p> : null}
      {title ? <p className="ph-ped">{title}</p> : null}
      {value.pedigree && value.pedigree !== title && !title.includes(value.pedigree) ? <p className="ph-ped">{value.pedigree}</p> : null}
      {displaySex(value.sexLine || value.breedingFutureLabel) ? (
        <p className={value.gelding ? "ph-gelding" : "ph-sex"}>{displaySex(value.sexLine || value.breedingFutureLabel)}</p>
      ) : null}
      {value.age ? <p className="ph-sex"><span className="ph-kicker">Age</span> <span className="ph-num">{value.age}</span></p> : <p className="ph-quiet-note">Age not checked</p>}
      {value.entries.map((entry) => (
        <article className="ph-entry" key={entry.id}>
          {entry.when ? <p className="ph-kicker">{claimWhen(entry)}</p> : null}
          <dl className="ph-facts">
            {entry.facts.map((item) => (
              <div className={`ph-fact${item.value.length > 34 ? " is-wide" : ""}`} key={item.label}>
                <dt className="ph-kicker">{item.label}</dt>
                <dd className={item.unchecked ? "is-unchecked" : "ph-num"}>{item.value}</dd>
              </div>
            ))}
          </dl>
          {entry.whyValue ? <p className="ph-why"><span className="ph-kicker">Why the value</span>{entry.whyValue}</p> : null}
          <ul className="ph-risks">
            {entry.risks.map((risk) => (
              <li className={risk.tone === "caution" ? "is-caution" : ""} key={risk.label}>{risk.label}</li>
            ))}
          </ul>
          {entry.notChecked.length ? <p className="ph-quiet-note">{entry.notChecked.join(" · ")}</p> : null}
        </article>
      ))}
      {value.notChecked.filter((note) => !value.entries.some((entry) => entry.notChecked.includes(note))).length ? (
        <p className="ph-quiet-note">{value.notChecked.filter((note) => !value.entries.some((entry) => entry.notChecked.includes(note))).join(" · ")}</p>
      ) : null}
      {value.followPath ? <Link className="ph-quiet" to={value.followPath}>Follow this horse</Link> : null}
    </>
  );
}
