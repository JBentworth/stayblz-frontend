import { useState } from "react";
import { useReproApi } from "./api";
import { reproError } from "./errors";
import { fileToBase64 } from "./format";
import type { CheckDraft, UltrasoundAnalysis } from "./types";

export default function UltrasoundScan({
  stableId,
  horseId,
  checkId,
  onApply,
}: {
  stableId: string;
  horseId: string;
  checkId?: string | null;
  onApply: (patch: Partial<CheckDraft>, analysis: UltrasoundAnalysis) => void;
}) {
  const api = useReproApi(stableId);
  const [analysis, setAnalysis] = useState<UltrasoundAnalysis | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (file: File) => {
    setBusy(true);
    setError("");
    try {
      const image = await fileToBase64(file);
      const body = await api.analyze({
        imageBase64: image.imageBase64,
        mimeType: image.mimeType,
        mareCheckId: checkId ?? undefined,
        mareHorseId: horseId,
      });
      setAnalysis(body.analysis);
    } catch (reason) {
      setError(reproError(reason, "The ultrasound couldn't be read."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rp-panel gx-glass" aria-labelledby="rp-scan-h">
      <h2 id="rp-scan-h">Scan analysis</h2>
      <p className="rp-muted">Upload or snap an ultrasound image. Stayblz AI estimates what is visible. This is decision support, not a veterinary diagnosis.</p>
      <div className="rp-actions">
        <label className="rp-btn">
          Upload image
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void run(file);
            }}
          />
        </label>
        <label className="rp-btn">
          Snap photo
          <input
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void run(file);
            }}
          />
        </label>
      </div>
      {busy ? <p role="status">Reading the scan…</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      {analysis ? (
        <div className="rp-grid">
          <p>{analysis.summary}</p>
          <p className="rp-muted">Scan type: {analysis.scan_type.replace(/_/g, " ")} · Confidence: {analysis.confidence}</p>
          {analysis.estimated_follicle_mm != null ? <p>Follicle estimate: {analysis.estimated_follicle_mm} mm</p> : null}
          {analysis.estimated_edema_grade != null ? <p>Edema grade: {analysis.estimated_edema_grade}</p> : null}
          {analysis.pregnancy_detected != null ? <p>Pregnancy detected: {analysis.pregnancy_detected ? "Yes" : "No"}</p> : null}
          {analysis.estimated_gestational_days != null ? <p>Gestational days: {analysis.estimated_gestational_days}</p> : null}
          {analysis.twin_risk ? <p className="rp-pill is-warn">Twin risk</p> : null}
          <p>{analysis.breeding_timing_recommendation}</p>
          <p className="rp-muted">{analysis.disclaimer}</p>
          <button
            type="button"
            className="rp-btn is-primary"
            onClick={() =>
              onApply(
                {
                  leftFollicleMm: analysis.estimated_follicle_mm,
                  uterineEdemaGrade: analysis.estimated_edema_grade,
                  pregnancyStatus: analysis.twin_risk ? "twin" : analysis.pregnancy_detected ? "pregnant" : undefined,
                  gestationalDays: analysis.estimated_gestational_days,
                },
                analysis,
              )
            }
          >
            Apply to Check
          </button>
        </div>
      ) : null}
    </section>
  );
}
