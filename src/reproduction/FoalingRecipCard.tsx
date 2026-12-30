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

export function recipHasActiveCross(stay: FoalingStay): boolean {
  if (!stay.isRecip) return false;
  return Boolean(
    stay.carrying?.pregnancyId ||
      stay.carryingLabel ||
      stay.carrying?.sireName ||
      stay.carrying?.donorMareName,
  );
}

export function FoalingRecipBanner({ stay }: { stay: FoalingStay }) {
  if (!stay.isRecip) return null;
  const cross = recipHasActiveCross(stay)
    ? stay.carryingLabel || carryingLabel(stay.carrying?.sireName, stay.carrying?.donorMareName)
    : null;
  const due = stay.carrying?.expectedFoalingDate;
  return (
    <div className="fb-recip">
      <span className="rp-pill is-recip">Recip</span>
      {cross ? <span className="fb-recip-cross">{cross.replace(/^Carrying:\s*/, "")}</span> : null}
      {cross && due ? <span className="fb-recip-due">Due {showDay(due)}</span> : null}
    </div>
  );
}

export function FoalingRecipActions({
  stay,
  canCheckInRecip,
  onEdit,
  onMark,
}: {
  stay: FoalingStay;
  canCheckInRecip: boolean;
  onEdit: () => void;
  onMark: () => void;
}) {
  if (!canCheckInRecip) return null;
  if (stay.isRecip) {
    if (!recipHasActiveCross(stay)) return null;
    return (
      <button type="button" className="rp-btn" onClick={onEdit}>
        Edit foal details
      </button>
    );
  }
  return (
    <button type="button" className="rp-btn" onClick={onMark}>
      Mark as recip
    </button>
  );
}

export function FoalingRecipEditSheet({
  stay,
  donorMares,
  busy,
  onClose,
  onSave,
  onUndo,
}: {
  stay: FoalingStay;
  donorMares: DonorMareChoice[];
  busy: boolean;
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
  onUndo: () => Promise<void>;
}) {
  const confirm = useConfirm();
  const [cross, setCross] = useState<RecipCrossDraft>(emptyRecipCross(stay.carrying));
  const [error, setError] = useState("");

  return (
    <ReproSheet title={`Edit foal details for ${stay.horseName}`} onClose={onClose} wide>
      <p className="fb-help">Change the sire, donor mare, or the date you know. Dates you leave alone stay as they are.</p>
      <FoalingRecipFields
        draft={cross}
        donorMares={donorMares}
        excludeHorseId={stay.memberHorseId}
        showClinic={false}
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
              setError(reproError(reason, "The foal details couldn't be saved just now.")),
            );
          }}
        >
          Save foal details
        </button>
      </div>
      <button
        type="button"
        className="rp-btn"
        disabled={busy}
        onClick={() => {
          void (async () => {
            const ok = await confirm({
              title: `Mark ${stay.horseName} as not a recip?`,
              message: "Stayblz will clear the donor and transfer details and keep the pregnancy as her own.",
              confirmLabel: "Not a recip",
              tone: "danger",
            });
            if (ok) await onUndo();
          })();
        }}
      >
        Not a recip
      </button>
    </ReproSheet>
  );
}
