import { useEffect, useId, useState } from "react";
import { stallionsApi } from "../components/stallions/api";
import {
  actualStallionName,
  choiceFromCard,
  exactStallionMatch,
  filterStallionChoices,
  mergeStallionChoices,
  namesMatch,
  type StallionChoice,
} from "./stallionName";

export type StallionPick = {
  stallionId: string;
  stallionName: string;
  farm?: string;
};

export default function StallionPicker({
  id,
  label = "Stallion name",
  stallionId,
  stallionName,
  hideHint = false,
  onChange,
}: {
  id: string;
  label?: string;
  stallionId: string;
  stallionName: string;
  hideHint?: boolean;
  onChange: (next: StallionPick) => void;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [stable, setStable] = useState<StallionChoice[]>([]);
  const [directory, setDirectory] = useState<StallionChoice[]>([]);
  const shownName = actualStallionName(stallionName) || stallionName.trim();
  const linked = Boolean(stallionId.trim());

  useEffect(() => {
    let live = true;
    stallionsApi
      .mine()
      .then((body) => {
        if (!live) return;
        setStable((body.stallions ?? []).map((item) => choiceFromCard(item, "stable")).filter((item): item is StallionChoice => Boolean(item)));
      })
      .catch(() => live && setStable([]));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const q = shownName;
    if (q.length < 2) {
      setDirectory([]);
      return;
    }
    const c = new AbortController();
    const t = window.setTimeout(() => {
      stallionsApi
        .search(`q=${encodeURIComponent(q)}`, c.signal)
        .then((body) => {
          if (c.signal.aborted) return;
          setDirectory((body.stallions ?? []).map((item) => choiceFromCard(item, "directory")).filter((item): item is StallionChoice => Boolean(item)));
        })
        .catch(() => !c.signal.aborted && setDirectory([]));
    }, 220);
    return () => {
      window.clearTimeout(t);
      c.abort();
    };
  }, [shownName]);

  const suggestions = filterStallionChoices(shownName, mergeStallionChoices([stable, directory]));
  const showList = open && suggestions.length > 0;

  const emit = (next: StallionPick) => {
    onChange({
      stallionId: next.stallionId,
      stallionName: next.stallionName,
      farm: next.farm,
    });
  };

  const pick = (item: StallionChoice) => {
    emit({ stallionId: item.id, stallionName: item.name, farm: item.farm });
    setOpen(false);
    setActive(-1);
  };

  const typeName = (value: string) => {
    const typed = value;
    const pool = mergeStallionChoices([stable, directory]);
    const exact = exactStallionMatch(typed, pool);
    if (exact) {
      emit({ stallionId: exact.id, stallionName: typed, farm: exact.farm });
    } else if (linked && namesMatch(typed, shownName)) {
      emit({ stallionId, stallionName: typed });
    } else {
      emit({ stallionId: "", stallionName: typed });
    }
    setOpen(true);
  };

  return (
    <div className="rp-field rp-stallion">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        value={stallionName}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        placeholder="Type any stallion name"
        onChange={(e) => typeName(e.target.value)}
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
        <ul id={listId} className="rp-stallion-list" role="listbox" aria-label="Stayblz stallions">
          {suggestions.map((item, index) => (
            <li
              key={item.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              className={index === active ? "is-active" : undefined}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(item);
              }}
            >
              <strong>{item.name}</strong>
              <small>{[item.farm, item.source === "stable" ? "Your stallion" : "Stayblz directory"].filter(Boolean).join(" · ")}</small>
            </li>
          ))}
        </ul>
      ) : null}
      {linked ? (
        <div className="rp-stallion-linked">
          <span className="rp-pill">Linked to Stayblz Stallion</span>
          <button
            type="button"
            className="rp-stallion-clear"
            aria-label="Clear Stayblz stallion link"
            onClick={() => emit({ stallionId: "", stallionName: shownName })}
          >
            ×
          </button>
        </div>
      ) : hideHint ? null : (
        <p className="rp-muted rp-stallion-hint">Type the stallion’s real name. Outside stallions save as typed.</p>
      )}
    </div>
  );
}
