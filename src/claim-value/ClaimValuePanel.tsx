import { useEffect, useState } from "react";
import { api, ApiError } from "../api";
import { parseClaimValue, type ClaimValueView } from "./model";

type Phase = { kind: "loading" } | { kind: "pending"; message: string } | { kind: "ready"; value: ClaimValueView };

const PENDING = "Claiming value hasn't been saved for this horse yet. It will show here when Stayblz stores the record. Nothing is filled in.";
const FAILED = "Claiming value couldn't be loaded. Nothing is filled in.";

export default function ClaimValuePanel({ id }: { id: string }) {
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });

  useEffect(() => {
    if (!id) {
      setPhase({ kind: "pending", message: PENDING });
      return;
    }
    const controller = new AbortController();
    setPhase({ kind: "loading" });
    api
      .get<unknown>(`/api/public/horses/${encodeURIComponent(id)}/claim-value`, { signal: controller.signal })
      .then((body) => {
        if (controller.signal.aborted) return;
        const value = parseClaimValue(body);
        setPhase(value ? { kind: "ready", value } : { kind: "pending", message: PENDING });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const missing = error instanceof ApiError && (error.status === 404 || error.status === 501);
        setPhase({ kind: "pending", message: missing ? PENDING : FAILED });
      });
    return () => controller.abort();
  }, [id]);

  return (
    <section className="ph-value" aria-labelledby="ph-value-title">
      <p className="ph-kicker" id="ph-value-title">Claiming value</p>
      {phase.kind === "loading" ? <p className="ph-quiet-note" role="status">Checking the saved claiming value…</p> : null}
      {phase.kind === "pending" ? <p className="ph-quiet-note" role="status">{phase.message}</p> : null}
      {phase.kind === "ready" ? <ValueBody value={phase.value} /> : null}
    </section>
  );
}

function ValueBody({ value }: { value: ClaimValueView }) {
  return (
    <>
      {value.savedLabel ? <p className="ph-quiet-note">{value.savedLabel}</p> : null}
      {value.pedigree ? <p className="ph-ped">{value.pedigree}</p> : <p className="ph-quiet-note">Pedigree not checked</p>}
      <p className={value.gelding ? "ph-gelding" : "ph-sex"}>{value.sexLine}</p>
      <dl className="ph-facts">
        {value.facts.map((item) => (
          <div className="ph-fact" key={item.label}>
            <dt className="ph-kicker">{item.label}</dt>
            <dd className={item.unchecked ? "is-unchecked" : "ph-num"}>{item.value}</dd>
          </div>
        ))}
      </dl>
      {value.whyValue ? (
        <p className="ph-why"><span className="ph-kicker">Why the value</span>{value.whyValue}</p>
      ) : null}
      <ul className="ph-risks">
        {value.risks.map((risk) => (
          <li className={risk.tone === "caution" ? "is-caution" : ""} key={risk.label}>{risk.label}</li>
        ))}
      </ul>
    </>
  );
}
