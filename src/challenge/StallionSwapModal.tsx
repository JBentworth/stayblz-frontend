import { useState } from "react";
import Modal from "../components/Modal";
import DialogHead from "../components/ui/DialogHead";
import { swapSlotStallion } from "./api";
import type { MyStallionSlot } from "./types";

export default function StallionSwapModal({
  slot,
  onClose,
  onSwapped,
}: {
  slot: MyStallionSlot;
  onClose: () => void;
  onSwapped: (slot: MyStallionSlot) => void;
}) {
  const [stallionName, setStallionName] = useState("");
  const [equibaseSireId, setEquibaseSireId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const next = await swapSlotStallion(slot.slotId, { stallionName, equibaseSireId });
      onSwapped(next);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The stallion swap could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal label="Swap stallion" className="sq-drawer-modal gx-layer" onClose={onClose}>
      <div className="sq-drawer">
        <DialogHead kicker="Stayblz Racing Challenge" title="Swap Stallion" onClose={onClose} closeLabel="Close stallion swap" />
        <p className="sq-lede">
          One stallion swap is allowed per season on this transferable stallion program slot. Already-nominated offspring stay
          grandfathered for the season.
        </p>
        <p className="sq-pool-sub">
          Current stallion {slot.stallionName} · swaps used {slot.swapsUsed} / {slot.swapsAllowed} this season
        </p>
        {error ? <p className="sq-error">{error}</p> : null}
        <label>
          Replacement stallion name
          <input value={stallionName} onChange={(event) => setStallionName(event.target.value)} />
        </label>
        <label>
          Equibase sire id
          <input value={equibaseSireId} onChange={(event) => setEquibaseSireId(event.target.value)} />
        </label>
        <div className="sq-choice-row">
          <button type="button" className="sq-choice" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="sq-primary" disabled={busy || !stallionName.trim() || !equibaseSireId.trim()} onClick={() => void submit()}>
            {busy ? "Saving…" : "Confirm stallion swap"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
