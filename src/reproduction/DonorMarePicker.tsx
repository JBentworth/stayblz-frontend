import { useId, useState } from "react";
import { filterDonorMares, type DonorMareChoice } from "./foalingRecipRules";

export default function DonorMarePicker({
  id,
  label = "Donor mare",
  donorHorseId,
  donorMareName,
  mares,
  excludeHorseId,
  hideHint = false,
  onChange,
}: {
  id: string;
  label?: string;
  donorHorseId: string;
  donorMareName: string;
  mares: DonorMareChoice[];
  excludeHorseId?: string | null;
  hideHint?: boolean;
  onChange: (next: { donorHorseId: string; donorMareName: string }) => void;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const suggestions = filterDonorMares(mares, donorMareName, excludeHorseId);
  const showList = open && suggestions.length > 0;
  const linked = Boolean(donorHorseId.trim());

  const pick = (item: DonorMareChoice) => {
    onChange({ donorHorseId: item.memberHorseId, donorMareName: item.horseName });
    setOpen(false);
    setActive(-1);
  };

  return (
    <div className="rp-field rp-stallion">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        value={donorMareName}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        placeholder="Type any mare name"
        onChange={(e) => {
          const typed = e.target.value;
          const exact = mares.find(
            (mare) => mare.memberHorseId !== excludeHorseId && mare.horseName.trim().toLowerCase() === typed.trim().toLowerCase(),
          );
          onChange({
            donorHorseId: exact ? exact.memberHorseId : "",
            donorMareName: typed,
          });
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!showList) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((current) => Math.min(suggestions.length - 1, current + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((current) => Math.max(0, current - 1));
          } else if (e.key === "Enter" && active >= 0) {
            e.preventDefault();
            pick(suggestions[active]);
          } else if (e.key === "Escape") {
            e.stopPropagation();
            setOpen(false);
          }
        }}
      />
      {showList ? (
        <ul id={listId} className="rp-stallion-list" role="listbox" aria-label="Barn mares">
          {suggestions.map((item, index) => (
            <li
              key={item.memberHorseId}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              className={index === active ? "is-active" : undefined}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(item);
              }}
            >
              <strong>{item.horseName}</strong>
              <small>Barn mare</small>
            </li>
          ))}
        </ul>
      ) : null}
      {linked ? (
        <div className="rp-stallion-linked">
          <span className="rp-pill">Picked from this barn</span>
          <button
            type="button"
            className="rp-stallion-clear"
            aria-label="Clear barn mare link"
            onClick={() => onChange({ donorHorseId: "", donorMareName })}
          >
            ×
          </button>
        </div>
      ) : hideHint ? null : (
        <p className="rp-muted rp-stallion-hint">Type the donor mare’s name. Barn mares show as suggestions.</p>
      )}
    </div>
  );
}
