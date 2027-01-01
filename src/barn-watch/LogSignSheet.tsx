import { useState } from "react";
import { ApiError } from "../api";
import { logFoalSigns } from "./api";
import WatchSheet from "./WatchSheet";
import type { BarnCamera, MareWatch } from "./types";

export default function LogSignSheet({
  barnId,
  camera,
  onClose,
  onSaved,
}: {
  barnId: string;
  camera: BarnCamera;
  onClose: () => void;
  onSaved: (mare: MareWatch | null) => void;
}) {
  const [waxing, setWaxing] = useState(false);
  const [baggingUp, setBaggingUp] = useState(false);
  const [udderScore, setUdderScore] = useState("");
  const [tailheadRelaxation, setTailheadRelaxation] = useState("");
  const [milkCalciumPpm, setMilkCalciumPpm] = useState("");
  const [milkPh, setMilkPh] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const mare = await logFoalSigns(barnId, camera.id, {
        waxing,
        baggingUp,
        udderScore: udderScore ? Number(udderScore) : null,
        tailheadRelaxation: tailheadRelaxation ? Number(tailheadRelaxation) : null,
        milkCalciumPpm: milkCalciumPpm ? Number(milkCalciumPpm) : null,
        milkPh: milkPh ? Number(milkPh) : null,
      });
      onSaved(mare);
      onClose();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The sign could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <WatchSheet
      kicker="Foaling"
      title={`Log a sign · ${camera.name}`}
      onClose={onClose}
      testId="barn-watch-log-sign"
      footer={
        <button type="button" className="bw-btn" disabled={saving} onClick={() => void save()}>
          {saving ? "Saving…" : "Save signs"}
        </button>
      }
    >
      <label className="bw-check">
        <input type="checkbox" checked={waxing} onChange={(event) => setWaxing(event.target.checked)} /> Waxing
      </label>
      <label className="bw-check">
        <input type="checkbox" checked={baggingUp} onChange={(event) => setBaggingUp(event.target.checked)} /> Bagging up
      </label>
      <label className="bw-field">
        Udder score
        <input inputMode="numeric" value={udderScore} onChange={(event) => setUdderScore(event.target.value)} />
      </label>
      <label className="bw-field">
        Tailhead relaxation
        <input inputMode="numeric" value={tailheadRelaxation} onChange={(event) => setTailheadRelaxation(event.target.value)} />
      </label>
      <label className="bw-field">
        Milk calcium ppm
        <input inputMode="numeric" value={milkCalciumPpm} onChange={(event) => setMilkCalciumPpm(event.target.value)} />
      </label>
      <label className="bw-field">
        Milk pH
        <input inputMode="decimal" value={milkPh} onChange={(event) => setMilkPh(event.target.value)} />
      </label>
      {error ? (
        <p className="bw-error-text" role="alert">
          {error}
        </p>
      ) : null}
    </WatchSheet>
  );
}
