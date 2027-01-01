import { dayLabel } from "./nominations/format";

/** Stakes attention line: track, one date, then the payment label. */
export function stakesAttentionDetail(deadline: { trackName?: string | null; dueOn?: string | null; label?: string | null }): string {
  const track = (deadline.trackName ?? "").trim() || "Track";
  const dueOn = (deadline.dueOn ?? "").trim();
  const label = (deadline.label ?? "").trim();
  const dateText = dueOn ? dayLabel(dueOn) : "";
  const labelHasDate =
    !!dueOn &&
    (label.includes(dueOn) ||
      (!!dateText && label.toLocaleLowerCase().includes(dateText.toLocaleLowerCase())) ||
      /\b(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}\b/i.test(label));
  return [track, labelHasDate ? null : dateText || dueOn || null, label || null].filter(Boolean).join(" · ");
}
