import { useState } from "react";
import { useConfirm } from "../components/ui/Confirm";
import { formatDay } from "./dates";
import { reproError } from "./errors";
import { showDay } from "./format";
import type { useReproApi } from "./api";

export default function RemovePregnancy({
  pregnancyId,
  mareName,
  conceptionDate,
  api,
  onRemoved,
}: {
  pregnancyId: string;
  mareName: string;
  conceptionDate: string;
  api: ReturnType<typeof useReproApi>;
  onRemoved: () => void;
}) {
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dateLabel = formatDay(conceptionDate) || showDay(conceptionDate);

  return (
    <div className="rp-remove-preg">
      {error ? <p className="rp-add-mare-error" role="alert">{error}</p> : null}
      <button
        type="button"
        className="rp-btn is-danger"
        disabled={busy}
        onClick={() => {
          void (async () => {
            if (busy) return;
            const ok = await confirm({
              title: "Remove pregnancy?",
              message: `Remove the pregnancy for ${mareName} conceived ${dateLabel}? This is for entries made by mistake.`,
              confirmLabel: "Remove pregnancy",
              tone: "danger",
            });
            if (!ok) return;
            setBusy(true);
            setError("");
            try {
              await api.deletePregnancy(pregnancyId);
              onRemoved();
            } catch (reason) {
              setError(reproError(reason, "The pregnancy couldn't be removed. Try again."));
            } finally {
              setBusy(false);
            }
          })();
        }}
      >
        {busy ? "Removing…" : "Remove pregnancy"}
      </button>
    </div>
  );
}
