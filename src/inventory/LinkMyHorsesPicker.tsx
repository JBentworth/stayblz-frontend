import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Modal from "../components/Modal";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
import { displayHorseName } from "../nominations/horseName";
import { useStableApi, useWorkspace } from "../workspace";
import { useStableBilling, type Client } from "../components/billing/stable/stableBillingApi";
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
  const billing = useStableBilling();
  const [clients, setClients] = useState<Client[]>([]);
  const [ownerId, setOwnerId] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    setHorses(null);
    api
      .get<unknown>("/api/inventory/my-horses", { signal: controller.signal, timeoutMs: 8000 })
      .then((body) => {
        if (controller.signal.aborted) return;
        setHorses(myHorsesFrom(body));
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        setHorses([]);
        setError(reason instanceof Error ? reason.message : "My horses couldn't be loaded.");
      });
    billing
      .clients()
      .then((body) => {
        if (!controller.signal.aborted) setClients(Array.isArray(body.clients) ? body.clients : []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setClients([]);
      });
    return () => controller.abort();
  }, [api, attempt, billing]);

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
      const result = await api.post<{ linkedCount?: number; skippedCount?: number; linked?: { ownerHorseId?: string; id?: string }[] }>("/api/inventory/link-my-horses", {
        ownerHorseIds: chosen,
        ownership: ownerId ? "client" : "stable",
      });
      if (ownerId) {
        const roster = await api.get<{ items?: { id: string; ownerHorseId?: string | null }[] }>("/api/inventory");
        const linkedIds = (roster.items ?? []).filter((item) => item.ownerHorseId && chosen.includes(item.ownerHorseId)).map((item) => item.id);
        for (const horseId of linkedIds) {
          await billing.setOwners(horseId, [{ clientId: ownerId, shareBps: 10000 }]);
        }
      }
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
        {clients.length > 0 ? (
          <label className="lmh-owner">
            Assign owner after linking
            <select value={ownerId} onChange={(event) => setOwnerId(event.target.value)} disabled={busy}>
              <option value="">Keep as barn-owned</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>{client.name}</option>
              ))}
            </select>
          </label>
        ) : null}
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
            const shownName = displayHorseName(horse.name, { sire: horse.sire, dam: horse.dam, foalYear: horse.foalYear, color: horse.color, sex: horse.sex });
            return (
              <li key={horse.ownerHorseId}>
                <label className={`lmh-row${horse.alreadyLinked ? " is-linked" : ""}`}>
                  <input
                    type="checkbox"
                    checked={horse.alreadyLinked ? false : checked}
                    disabled={horse.alreadyLinked || busy}
                    onChange={() => toggle(horse.ownerHorseId, horse.alreadyLinked)}
                    aria-label={horse.alreadyLinked ? `${shownName} is already in this workspace` : `Select ${shownName}`}
                  />
                  <span>
                    <p className="lmh-name">{shownName}</p>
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
          <button type="button" className="lmh-submit" disabled={!chosen.length || busy || horses === null} onClick={() => void linkSelected()}>
            {busy ? "Linking…" : horses === null ? "Loading My horses…" : linkButtonLabel(chosen.length, workspaceName)}
          </button>
        </footer>
      </div>
    </Modal>
  );
}
