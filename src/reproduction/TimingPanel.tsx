import { useEffect, useState } from "react";
import { useReproApi } from "./api";
import { METHOD_LABEL } from "./labels";
import type { BreedingMethod, InductionPref, TimingRecommendation } from "./types";

export default function TimingPanel({
  stableId,
  leftFollicleMm,
  rightFollicleMm,
  uterineEdemaGrade,
  breedingMethod,
  inductionPreference,
}: {
  stableId: string;
  leftFollicleMm: number | null;
  rightFollicleMm: number | null;
  uterineEdemaGrade: number | null;
  breedingMethod: BreedingMethod;
  inductionPreference: InductionPref;
}) {
  const api = useReproApi(stableId);
  const [rec, setRec] = useState<TimingRecommendation | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const handle = window.setTimeout(() => {
      api
        .timing({
          leftFollicleMm,
          rightFollicleMm,
          uterineEdemaGrade,
          breedingMethod,
          inductionPreference,
        })
        .then((body) => {
          setRec(body.recommendation);
          setError("");
        })
        .catch((reason: unknown) => {
          setRec(null);
          setError(reason instanceof Error ? reason.message : "Timing advice couldn't be loaded.");
        });
    }, 280);
    return () => window.clearTimeout(handle);
  }, [api, leftFollicleMm, rightFollicleMm, uterineEdemaGrade, breedingMethod, inductionPreference]);

  return (
    <section className="rp-panel gx-glass" aria-labelledby="rp-timing-h">
      <h2 id="rp-timing-h">Follicle and breeding timing</h2>
      <p className="rp-muted">
        Live advice for {METHOD_LABEL[breedingMethod]} with {inductionPreference === "natural" ? "natural cover" : inductionPreference === "hcg" ? "hCG" : "Deslorelin"}.
      </p>
      {error ? <p role="alert">{error}</p> : null}
      {rec ? (
        <div className="rp-grid">
          <p>
            Dominant follicle: <strong>{rec.dominantFollicleMm == null ? "—" : `${rec.dominantFollicleMm} mm`}</strong>
            {rec.uterineEdemaGrade != null ? ` · Edema ${rec.uterineEdemaGrade}` : ""}
          </p>
          <article>
            <h3>Deslorelin</h3>
            <p>{rec.deslorelin.administerNow ? "Give Deslorelin now." : "Hold Deslorelin for now."}</p>
            <p className="rp-muted">{rec.deslorelin.reason}</p>
            {rec.deslorelin.expectedOvulationHours ? (
              <p className="rp-muted">
                Expected ovulation in {rec.deslorelin.expectedOvulationHours[0]}–{rec.deslorelin.expectedOvulationHours[1]} hours.
              </p>
            ) : null}
          </article>
          <article>
            <h3>Natural window</h3>
            <p>{rec.naturalWindow.open ? "Natural breeding window is open." : "Natural window is not open yet."}</p>
            <p className="rp-muted">{rec.naturalWindow.reason}</p>
            {rec.naturalWindow.coverEveryHours ? <p className="rp-muted">Cover every {rec.naturalWindow.coverEveryHours} hours.</p> : null}
          </article>
          <article>
            <h3>Breeding window</h3>
            <p>{rec.breedingWindow.summary}</p>
          </article>
          <article>
            <h3>Next check</h3>
            <p>
              In {rec.nextCheckHours} hour{rec.nextCheckHours === 1 ? "" : "s"}. {rec.nextCheckReason}
            </p>
          </article>
        </div>
      ) : !error ? (
        <p className="rp-muted">Reading follicle size and edema…</p>
      ) : null}
    </section>
  );
}
