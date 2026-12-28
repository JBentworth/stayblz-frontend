import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Modal from "../components/Modal";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
import { useStableApi, useWorkspace } from "../workspace";
import {
  MY_HORSE_STATUS_FILTERS,
  allVisibleSelected,
  linkButtonLabel,
  linkedCountMessage,
  myHorseFilterCounts,
  myHorsesFrom,
  selectableVisibleIds,
  visibleMyHorses,
  type MyHorseLinkRow,
  type MyHorseStatusFilter,
} from "./myHorsesLink";
import "./link-my-horses.css";

function statusLabel(status: string | null): string {
  if (!status) return "";
  const key = status.trim().toLowerCase().replace(/[_-]+/g, " ");
  if (key === "training" || key === "in training") return "Training";
  return key.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function LinkMyHorsesPicker({
  onClose,
  onLinked,
}: {
  onClose: () => void;
  onLinked: (message: string) => void;
}) {
  const api = useStableApi();
  const { active } = useWorkspace();
  const workspaceName = active?.name?.trim() || "this workspace";
  const [horses, setHorses] = useState<MyHorseLinkRow[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState<MyHorseStatusFilter>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    setHorses(null);
    api
      .get<unknown>("/api/inventory/my-horses", { signal: controller.signal })
      .then((body) => {
        if (controller.signal.aborted) return;
        setHorses(myHorsesFrom(body));
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        setHorses([]);
        setError(reason instanceof Error ? reason.message : "My horses couldn't be loaded.");
      });
    return () => controller.abort();
  }, [api, attempt]);

  const counts = useMemo(() => myHorseFilterCounts(horses ?? []), [horses]);
  const visible = useMemo(() => visibleMyHorses(horses ?? [], filter, query), [horses, filter, query]);
  const visibleSelectable = selectableVisibleIds(visible);
  const allSelected = allVisibleSelected(visible, selected);
  const chosen = [...selected].filter((id) => (horses ?? []).some((horse) => horse.ownerHorseId === id && !horse.alreadyLinked));

  function toggle(id: string, linked: boolean) {
    if (linked) return;
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleVisible() {
    setSelected((current) => {
      const next = new Set(current);
      if (allSelected) {
        for (const id of visibleSelectable) next.delete(id);
      } else {
        for (const id of visibleSelectable) next.add(id);
      }
      return next;
    });
  }

  async function linkSelected() {
    if (!chosen.length || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await api.post<{ linkedCount?: number; skippedCount?: number }>("/api/inventory/link-my-horses", {
        ownerHorseIds: chosen,
        ownership: "stable",
      });
      const linkedCount = typeof result.linkedCount === "number" ? result.linkedCount : chosen.length;
      const skippedCount = typeof result.skippedCount === "number" ? result.skippedCount : 0;
      onLinked(linkedCountMessage(linkedCount, skippedCount, workspaceName));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Those horses couldn't be linked.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal onClose={busy ? () => undefined : onClose} label="Link from My horses" className="gx-layer lmh-modal">
      <div className="lmh-sheet">
        <header className="lmh-head">
          <div>
            <h2>Link from My horses</h2>
            <p>Add horses you already keep on My horses to {workspaceName} without typing them again.</p>
          </div>
          <button type="button" className="lmh-close" aria-label="Close" onClick={onClose} disabled={busy}>
            ×
          </button>
        </header>
        <input
          className="lmh-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by horse name"
          aria-label="Search My horses"
          data-autofocus
        />
        <div className="lmh-pills" role="group" aria-label="Filter My horses by status">
          {MY_HORSE_STATUS_FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="lmh-pill"
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
            >
              {item.label} {counts[item.id]}
            </button>
          ))}
        </div>
        <div className="lmh-tools">
          <button type="button" className="lmh-toggle" onClick={toggleVisible} disabled={!visibleSelectable.length}>
            {allSelected ? "Clear" : "Select all visible"}
          </button>
          <span className="lmh-empty">{visible.length} shown</span>
        </div>
        {error ? (
          <p className="lmh-error" role="alert">
            {error}{" "}
            <button type="button" className="lmh-toggle" onClick={() => setAttempt((n) => n + 1)}>
              Retry
            </button>
          </p>
        ) : null}
        {horses === null && !error ? <p className="lmh-empty" role="status">Loading My horses…</p> : null}
        {horses && !horses.length && !error ? (
          <p className="lmh-empty">
            No horses are on My horses yet. <Link to="/account/horses">Add a horse</Link> first.
          </p>
        ) : null}
        {horses && horses.length > 0 && !visible.length ? (
          <p className="lmh-empty">No horses match this search.</p>
        ) : null}
        <ul className="lmh-list">
          {visible.map((horse) => {
            const checked = selected.has(horse.ownerHorseId);
            const facts = [horse.sex, horse.breed, statusLabel(horse.status)].filter(Boolean).join(" · ");
            return (
              <li key={horse.ownerHorseId}>
                <label className={`lmh-row${horse.alreadyLinked ? " is-linked" : ""}`}>
                  <input
                    type="checkbox"
                    checked={horse.alreadyLinked ? false : checked}
                    disabled={horse.alreadyLinked || busy}
                    onChange={() => toggle(horse.ownerHorseId, horse.alreadyLinked)}
                    aria-label={horse.alreadyLinked ? `${horse.name} is already in this workspace` : `Select ${horse.name}`}
                  />
                  <span>
                    <p className="lmh-name">{horse.name}</p>
                    <HorsePedigreeLine horse={horse} wrap />
                    {facts ? <p className="lmh-empty">{facts}</p> : null}
                    <span className="lmh-meta">
                      {horse.status ? <span className="lmh-badge">{statusLabel(horse.status)}</span> : null}
                      {horse.alreadyLinked ? <span className="lmh-badge is-linked">Already in workspace</span> : null}
                    </span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        <footer className="lmh-foot">
          <button type="button" className="lmh-submit" disabled={!chosen.length || busy} onClick={() => void linkSelected()}>
            {busy ? "Linking…" : linkButtonLabel(chosen.length, workspaceName)}
          </button>
        </footer>
      </div>
    </Modal>
  );
}
