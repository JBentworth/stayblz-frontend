import { useEffect, useState } from "react";
import { fetchChallengeConfig, isAbortError, patchAdminFeeConfig } from "./api";
import type { AdminFeeConfigPatch, ChallengeBreed, ChallengeConfig } from "./types";

const FIELDS: Array<{ key: keyof AdminFeeConfigPatch; label: string; step?: string }> = [
  { key: "earlyFoundingFee", label: "Early Founding #1–10 base fee" },
  { key: "foundingTier2Fee", label: "Founding Tier 2 #11–25 base fee" },
  { key: "foundingTier3Fee", label: "Founding Tier 3 #26–50 base fee" },
  { key: "growthWaveFee", label: "Growth Wave #51–100 base fee" },
  { key: "openWaveFee", label: "Open Wave #101+ base fee" },
  { key: "smallBookMultiplier", label: "Small Book multiplier", step: "0.1" },
  { key: "midBookMultiplier", label: "Mid Book multiplier", step: "0.1" },
  { key: "commercialBookMultiplier", label: "Commercial Book multiplier", step: "0.1" },
  { key: "weanlingFee", label: "Weanling nomination fee" },
  { key: "yearlingFee", label: "Yearling nomination fee" },
  { key: "twoYoEntryFee", label: "2YO entry fee" },
  { key: "quarterlySustainingFee", label: "Quarterly sustaining fee" },
  { key: "pursePoolSplit", label: "Bonus Pool %" },
  { key: "adminReserveSplit", label: "Admin Reserve %" },
];

function valuesFrom(config: ChallengeConfig): Record<string, string> {
  return {
    earlyFoundingFee: String(config.earlyFoundingFee),
    foundingTier2Fee: String(config.foundingTier2Fee),
    foundingTier3Fee: String(config.foundingTier3Fee),
    growthWaveFee: String(config.growthWaveFee),
    openWaveFee: String(config.openWaveFee),
    smallBookMultiplier: String(config.smallBookMultiplier),
    midBookMultiplier: String(config.midBookMultiplier),
    commercialBookMultiplier: String(config.commercialBookMultiplier),
    weanlingFee: String(config.weanlingFee),
    yearlingFee: String(config.yearlingFee),
    twoYoEntryFee: String(config.twoYoEntryFee),
    quarterlySustainingFee: String(config.quarterlySustainingFee),
    pursePoolSplit: String(config.pursePoolSplit),
    adminReserveSplit: String(config.adminReserveSplit),
  };
}

export default function AdminFeeControls({ onSaved, breed }: { onSaved?: () => void; breed?: ChallengeBreed }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchChallengeConfig(controller.signal, breed)
      .then((config) => {
        if (!controller.signal.aborted) setValues(valuesFrom(config));
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
        setError(reason instanceof Error ? reason.message : "Fee controls could not be loaded.");
      });
    return () => controller.abort();
  }, [breed]);

  const save = async () => {
    setBusy(true);
    setError("");
    setSaved("");
    const patch: AdminFeeConfigPatch = {};
    for (const field of FIELDS) {
      const amount = Number(values[field.key]);
      const isSplit = field.key === "pursePoolSplit" || field.key === "adminReserveSplit";
      if (!Number.isFinite(amount) || amount <= 0 || (isSplit && amount > 100)) {
        setError(isSplit ? "Enter Bonus Pool % and Admin Reserve % between 1 and 100." : "Enter a fee or multiplier greater than zero for every field.");
        setBusy(false);
        return;
      }
      patch[field.key] = amount;
    }
    if ((patch.pursePoolSplit ?? 0) + (patch.adminReserveSplit ?? 0) !== 100) {
      setError("Bonus Pool % and Admin Reserve % must add up to 100.");
      setBusy(false);
      return;
    }
    try {
      const next = await patchAdminFeeConfig(patch, undefined, breed);
      setValues(valuesFrom(next));
      setSaved("Fee and wave controls saved.");
      onSaved?.();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Fee controls could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="sq-panel" aria-label="Admin Fee and Wave Controls">
      <h2>Admin Fee & Wave Controls</h2>
      <p className="sq-pool-sub">
        Adjust the five stallion-slot wave base fees, book-size multipliers, horse nomination or sustaining fees, and the Bonus Pool / Admin Reserve split.
      </p>
      {error ? <p className="sq-error">{error}</p> : null}
      {saved ? <p className="sq-live-status">{saved}</p> : null}
      <div className="sq-admin-fee-grid">
        {FIELDS.map((field) => (
          <label key={field.key}>
            {field.label}
            <input
              type="number"
              min={0}
              step={field.step ?? "1"}
              value={values[field.key] ?? ""}
              onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
            />
          </label>
        ))}
      </div>
      <button type="button" className="sq-primary" disabled={busy} onClick={() => void save()}>
        {busy ? "Saving…" : "Save fee controls"}
      </button>
    </section>
  );
}
