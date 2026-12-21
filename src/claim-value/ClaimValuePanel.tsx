import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../api";
import { parseClaimValue, type ClaimValueView } from "./model";
import { displaySex } from "../share/horseDisplay";

type Phase = { kind: "loading" } | { kind: "pending"; message: string; notes: string[] } | { kind: "ready"; value: ClaimValueView };

const PENDING = "Claiming value hasn't been saved for this horse yet.";
const UNAVAILABLE = "Claiming value isn't available on this server yet.";
const MISSING = "Claiming value isn't available for this link.";
const FAILED = "Claiming value couldn't be loaded.";

export default function ClaimValuePanel({ id, summary = false }: { id: string; summary?: boolean }) {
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
      {phase.kind === "ready" ? <ValueBody value={phase.value} summary={summary} /> : null}
    </section>
  );
}

function knownFact(item: { label: string; value: string; unchecked: boolean }) {
  return !item.unchecked && item.value && !/^not checked$/i.test(item.value);
}

function ValueBody({ value, summary }: { value: ClaimValueView; summary: boolean }) {
  const title = value.nameLine || value.horseName;
  if (summary) {
    return (
      <>
        {value.savedLabel ? <p className="ph-quiet-note">{value.savedLabel}</p> : null}
        {value.entries.map((entry) => {
          const facts = entry.facts.filter(knownFact);
          const risks = entry.risks.filter((risk) => !/not checked/i.test(risk.label));
          const notes = [...entry.notChecked, ...value.notChecked]
            .filter((note, index, all) => note && all.indexOf(note) === index)
            .filter((note) => note.length <= 80 && !/not checked/i.test(note) && !/^claiming value$/i.test(note));
          return (
            <article className="ph-entry" key={entry.id}>
              {entry.when ? <p className="ph-claim-when">{entry.when}</p> : null}
              {facts.length ? (
                <dl className="ph-claim-grid">
                  {facts.map((item) => (
                    <div className="ph-fact" key={item.label}>
                      <dt>{item.label}</dt>
                      <dd className="ph-num">{item.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              {entry.whyValue ? <p className="ph-why">{entry.whyValue}</p> : null}
              {risks.length ? (
                <ul className="ph-risks">
                  {risks.map((risk) => (
                    <li className={risk.tone === "caution" ? "is-caution" : ""} key={risk.label}>{risk.label}</li>
                  ))}
                </ul>
              ) : null}
              {notes.length ? (
                <details className="ph-claim-more">
                  <summary>Source notes</summary>
                  <ul>
                    {notes.map((note) => <li key={note}>{note}</li>)}
                  </ul>
                </details>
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
          {entry.when ? <p className="ph-kicker">{entry.when}</p> : null}
          <dl className="ph-facts">
            {entry.facts.map((item) => (
              <div className="ph-fact" key={item.label}>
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
