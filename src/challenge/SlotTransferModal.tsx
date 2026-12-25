import { useState } from "react";
import Modal from "../components/Modal";
import DialogHead from "../components/ui/DialogHead";
import { transferSlot } from "./api";
import { money } from "./format";
import type { MyStallionSlot } from "./types";

export default function SlotTransferModal({
  slot,
  onClose,
  onTransferred,
}: {
  slot: MyStallionSlot;
  onClose: () => void;
  onTransferred: (slot: MyStallionSlot) => void;
}) {
  const [recipientAccount, setRecipientAccount] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const next = await transferSlot(slot.slotId, { recipientAccount });
      onTransferred(next);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The slot transfer could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal label="Transfer slot" className="sq-drawer-modal gx-layer" onClose={onClose}>
      <div className="sq-drawer">
        <DialogHead kicker="Stayblz Racing Challenge" title="Transfer Slot" onClose={onClose} closeLabel="Close slot transfer" />
        <p className="sq-lede">
          The commercial program slot and locked renewal rate transfer cleanly to the recipient Stayblz account. This is a
          transferable stallion program slot.
        </p>
        <p className="sq-pool-sub">
          Founding Slot #{slot.slotNumber} · {slot.stallionName} · locked renewal {money(slot.lockedRenewalFee)}
        </p>
        {error ? <p className="sq-error">{error}</p> : null}
        <label>
          Recipient Stayblz account
          <input
            value={recipientAccount}
            onChange={(event) => setRecipientAccount(event.target.value)}
            placeholder="Account email or Stayblz username"
          />
        </label>
        <div className="sq-choice-row">
          <button type="button" className="sq-choice" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="sq-primary" disabled={busy || !recipientAccount.trim()} onClick={() => void submit()}>
            {busy ? "Saving…" : "Confirm slot transfer"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
