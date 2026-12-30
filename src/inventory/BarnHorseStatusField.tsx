import { useEffect, useMemo, useState } from "react";
import { useStableApi } from "../workspace";
import {
  ADD_BARN_STATUS,
  BARN_STATUS_MAX,
  barnStatusChoices,
  barnStatusesFromHorses,
  matchBarnStatus,
  tidyBarnStatus,
} from "./barnHorseStatus";

export default function BarnHorseStatusField({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled?: boolean;
  onChange: (status: string) => void;
}) {
  const api = useStableApi();
  const [barnStatuses, setBarnStatuses] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [beforeAdd, setBeforeAdd] = useState(value);
  const choices = useMemo(() => barnStatusChoices(value, barnStatuses), [value, barnStatuses]);
  const selected = matchBarnStatus(value, choices) || "Active";

  useEffect(() => {
    const controller = new AbortController();
    api
      .get<{ items?: { status?: string }[] }>("/api/inventory", { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted || !Array.isArray(data.items)) return;
        setBarnStatuses(barnStatusesFromHorses(data.items));
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [api]);

  function stopAdding(restore: boolean) {
    if (restore) onChange(beforeAdd);
    setAdding(false);
    setDraft("");
  }

  function applyDraft() {
    const next = matchBarnStatus(draft, choices);
    if (!next) {
      stopAdding(true);
      return;
    }
    onChange(next);
    setAdding(false);
    setDraft("");
  }

  if (adding) {
    return (
      <div className="horse-status-field">
        <label>
          Status
          <input
            disabled={disabled}
            value={draft}
            maxLength={BARN_STATUS_MAX}
            aria-label="New status"
            autoFocus
            onChange={(event) => {
              const next = event.target.value.slice(0, BARN_STATUS_MAX);
              setDraft(next);
              const matched = matchBarnStatus(next, choices);
              if (matched) onChange(matched);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                applyDraft();
              }
              if (event.key === "Escape") {
                event.preventDefault();
                stopAdding(true);
              }
            }}
          />
        </label>
        <span className="horse-status-add-actions">
          <button type="button" className="ws-button" disabled={disabled || !tidyBarnStatus(draft)} onClick={applyDraft}>
            Use status
          </button>
          <button type="button" className="ws-button" disabled={disabled} onClick={() => stopAdding(true)}>
            Listed statuses
          </button>
        </span>
      </div>
    );
  }

  return (
    <label>
      Status
      <select
        disabled={disabled}
        value={selected}
        onChange={(event) => {
          if (event.target.value === ADD_BARN_STATUS) {
            setBeforeAdd(selected);
            setAdding(true);
            setDraft("");
            return;
          }
          onChange(event.target.value);
        }}
      >
        {choices.map((status) => (
          <option key={status} value={status}>
            {status}
          </option>
        ))}
        <option value={ADD_BARN_STATUS}>Add a status…</option>
      </select>
    </label>
  );
}
