import { useState } from "react";
import { useConfirm } from "../components/ui/Confirm";
import { reproError } from "./errors";
import { showDay } from "./format";
import {
  carryingLabel,
  emptyRecipCross,
  recipCrossError,
  recipPatchPayload,
  type DonorMareChoice,
  type RecipCrossDraft,
} from "./foalingRecipRules";
import type { FoalingStay } from "./foalingBillingRules";
import FoalingRecipFields from "./FoalingRecipFields";
import ReproSheet from "./ReproSheet";

export function FoalingRecipBanner({ stay }: { stay: FoalingStay }) {
  if (!stay.isRecip) return null;
  const cross = stay.carryingLabel || carryingLabel(stay.carrying?.sireName, stay.carrying?.donorMareName) || "Carrying a foal";
  const due = stay.carrying?.expectedFoalingDate;
  return (
    <div className="fb-recip">
      <span className="rp-pill is-recip">Recip</span>
      <p className="fb-recip-cross">{cross}</p>
      {due ? <p className="fb-recip-due">Due {showDay(due)}</p> : null}
    </div>
  );
}

export function FoalingRecipActions({
  stay,
  canCheckInRecip,
  busy,
  onEdit,
  onMark,
  onUndo,
}: {
  stay: FoalingStay;
  canCheckInRecip: boolean;
  busy: boolean;
  onEdit: () => void;
  onMark: () => void;
  onUndo: () => Promise<void>;
}) {
  const confirm = useConfirm();
  if (!canCheckInRecip) return null;
  if (stay.isRecip) {
    return (
      <div className="fb-recip-actions">
        <button type="button" className="rp-btn" onClick={onEdit}>
          Edit the foal she is carrying
        </button>
        <button
          type="button"
          className="rp-btn"
          disabled={busy}
          onClick={() => {
            void (async () => {
              const ok = await confirm({
                title: `Stop listing ${stay.horseName} as a recip?`,
                message: "She stays on foaling board. The foal she is carrying will no longer show on this card.",
                confirmLabel: "Undo recip",
                tone: "danger",
              });
              if (ok) await onUndo();
            })();
          }}
        >
          Undo recip
        </button>
      </div>
    );
  }
  return (
    <button type="button" className="rp-btn" onClick={onMark}>
      Mark as a recip carrying a foal
    </button>
  );
}

export function FoalingRecipEditSheet({
  stay,
  donorMares,
  busy,
  onClose,
  onSave,
}: {
  stay: FoalingStay;
  donorMares: DonorMareChoice[];
  busy: boolean;
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
}) {
  const [cross, setCross] = useState<RecipCrossDraft>(emptyRecipCross(stay.carrying));
  const [error, setError] = useState("");

  return (
    <ReproSheet title={`Edit the foal ${stay.horseName} is carrying`} onClose={onClose} wide>
      <p className="fb-help">Change the sire, donor mare, or the date you know. Dates you leave alone stay as they are.</p>
      <FoalingRecipFields
        draft={cross}
        donorMares={donorMares}
        excludeHorseId={stay.memberHorseId}
        onChange={setCross}
      />
      {error ? <p role="alert">{error}</p> : null}
      <div className="rp-actions">
        <button type="button" className="rp-btn" onClick={onClose}>Not now</button>
        <button
          type="button"
          className="rp-btn is-primary"
          disabled={busy}
          onClick={() => {
            const problem = recipCrossError(cross, stay.memberHorseId);
            if (problem) {
              setError(problem);
              return;
            }
            setError("");
            void onSave(recipPatchPayload(cross, stay.carrying)).catch((reason) =>
              setError(reproError(reason, "The foal she is carrying couldn't be saved just now.")),
            );
          }}
        >
          Save foal details
        </button>
      </div>
    </ReproSheet>
  );
}
