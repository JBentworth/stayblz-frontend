import { useEffect, useState } from "react";
import Modal from "./Modal";
import DialogHead from "./ui/DialogHead";
import {
  DEFAULT_TAB_IDS,
  TAB_COUNT,
  type TabDestination,
  type TabId,
} from "./tabBar";
import "./bottom-bar.css";

export default function BottomBarCustomizer({
  open,
  choices,
  value,
  dark,
  onClose,
  onSave,
  onReset,
}: {
  open: boolean;
  choices: TabDestination[];
  value: TabId[];
  dark: boolean;
  onClose: () => void;
  onSave: (ids: TabId[]) => void;
  onReset: () => void;
}) {
  const [draft, setDraft] = useState<TabId[]>(value);

  useEffect(() => {
    if (open) setDraft(value);
  }, [open, value]);

  if (!open) return null;

  const chosen = draft
    .map((id) => choices.find((tab) => tab.id === id))
    .filter((tab): tab is TabDestination => !!tab);
  const ready = chosen.length === TAB_COUNT;

  function toggle(id: TabId) {
    setDraft((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      if (current.length >= TAB_COUNT) return current;
      return [...current, id];
    });
  }

  function move(id: TabId, delta: number) {
    setDraft((current) => {
      const index = current.indexOf(id);
      const next = index + delta;
      if (index < 0 || next < 0 || next >= current.length) return current;
      const copy = [...current];
      const [item] = copy.splice(index, 1);
      copy.splice(next, 0, item);
      return copy;
    });
  }

  return (
    <Modal label="Customize bottom bar" className="modal-tabbar" onClose={onClose}>
      <div className="bb-sheet gx-layer" data-theme={dark ? "dark" : "light"}>
        <DialogHead kicker="Mobile" title="Customize bottom bar" onClose={onClose} closeLabel="Close bottom bar" />
        <div className="bb-body">
          <p className="bb-lead">
            Pick 4 tabs for the phone bar. Menu stays in the last slot.
          </p>
          <p className="bb-count" aria-live="polite">
            <span>Pick 4 tabs</span>
            <strong>
              {chosen.length} of {TAB_COUNT}
            </strong>
          </p>
          <ol className="bb-order" aria-label="Selected tabs">
            {chosen.map((tab, index) => (
              <li key={tab.id}>
                <span className="bb-slot">{index + 1}</span>
                <span className="bb-name">{tab.name}</span>
                <button
                  type="button"
                  className="bb-move"
                  onClick={() => move(tab.id, -1)}
                  disabled={index === 0}
                  aria-label={`Move ${tab.name} up`}
                >
                  Up
                </button>
                <button
                  type="button"
                  className="bb-move"
                  onClick={() => move(tab.id, 1)}
                  disabled={index === chosen.length - 1}
                  aria-label={`Move ${tab.name} down`}
                >
                  Down
                </button>
              </li>
            ))}
          </ol>
          <div className="bb-choices" role="group" aria-label="Available tabs">
            {choices.map((tab) => {
              const on = draft.includes(tab.id);
              const blocked = !on && draft.length >= TAB_COUNT;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`bb-toggle${on ? " is-on" : ""}`}
                  aria-pressed={on}
                  disabled={blocked}
                  onClick={() => toggle(tab.id)}
                >
                  <span className="bb-switch" aria-hidden="true" />
                  <span>{tab.name}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="bb-actions">
          <button
            type="button"
            className="bb-btn"
            onClick={() => {
              setDraft(DEFAULT_TAB_IDS.filter((id) => choices.some((tab) => tab.id === id)));
              onReset();
            }}
          >
            Reset to default
          </button>
          <button type="button" className="bb-btn bb-btn-primary" disabled={!ready} onClick={() => onSave(chosen.map((tab) => tab.id))}>
            Save
          </button>
        </div>
      </div>
    </Modal>
  );
}
