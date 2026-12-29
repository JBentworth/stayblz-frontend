import { useEffect, useMemo, useRef, useState } from "react";
import { useFeatureGate } from "../features/flags";
import InventoryCards from "./InventoryCards";
import { Link, useSearchParams } from "react-router-dom";
import { useStableApi, useWorkspace } from "../workspace";
import type { InventoryItem, TrackedHorse } from "../types";
import { inventoryVisitKey, peekVisit, rememberVisit } from "../visitCache";
import HorsePhoto, { HORSE_PHOTOS } from "../components/HorsePhoto";
import HorsePortrait from "../components/HorsePortrait";
import Modal from "../components/Modal";
import HorseEditor from "../components/HorseEditor";
import { useConfirm } from "../components/ui/Confirm";
import { removeStablePhoto, stablePhotoUrl, uploadStablePhoto } from "../components/stablePhoto";
import "../components/stable-glass.css";
import { fmtDay } from "../appTime";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
import LinkMyHorsesPicker from "../inventory/LinkMyHorsesPicker";
import { inventoryLinkLabel } from "../inventory/inventoryLinkLabel";
import "../inventory/link-my-horses.css";

type Whose = "all" | "stable" | "client";
const isClient = (i: InventoryItem) => i.ownership === "client";
/** Linked to someone on this stable's team (the server drops the link when they leave). */
const isTeamClient = (i: InventoryItem) => isClient(i) && !!i.clientUserId;
const photoOf = (i: InventoryItem) => (i.photoVersion ? stablePhotoUrl(i.id, i.photoVersion) : null);

function statusChip(status: string): string {
  switch (status) {
    case "Active":
    case "In training":
      return "chip green";
    case "Resting":
    case "For sale":
      return "chip amber";
    default:
      return "chip grey";
  }
}

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export default function Inventory() {
  const { flags, ready } = useFeatureGate();
  const { active: stable } = useWorkspace();
  const api = useStableApi();
  const canManage = stable?.role === "owner" || stable?.role === "manager";
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState(false);
  const [linking, setLinking] = useState(false);
  const [linkNotice, setLinkNotice] = useState("");
  const [listVersion, setListVersion] = useState(0);
  const [myHorseCount, setMyHorseCount] = useState<number | null>(null);
  useEffect(() => {
    if (params.get("new") !== "1" || !canManage) return;
    setAdding(true);
    const next = new URLSearchParams(params);
    next.delete("new");
    setParams(next, { replace: true });
  }, [params, canManage, setParams]);
  useEffect(() => {
    if (params.get("link") !== "1" || !canManage) return;
    setLinking(true);
    const next = new URLSearchParams(params);
    next.delete("link");
    setParams(next, { replace: true });
  }, [params, canManage, setParams]);
  // Start the roster read immediately so the list is not waiting on /api/features.
  useEffect(() => {
    if (!stable?.id) return;
    const key = inventoryVisitKey(stable.id);
    const controller = new AbortController();
    api
      .get<{ items: InventoryItem[] }>("/api/inventory", { signal: controller.signal })
      .then((data) => {
        if (!Array.isArray(data.items) || controller.signal.aborted) return;
        rememberVisit(key, data.items);
      })
      .catch(() => undefined);
    api
      .get<unknown>("/api/inventory/my-horses", { signal: controller.signal, timeoutMs: 8000 })
      .then((body) => {
        if (controller.signal.aborted) return;
        const rows = body && typeof body === "object" && Array.isArray((body as { horses?: unknown[] }).horses) ? (body as { horses: unknown[] }).horses : [];
        setMyHorseCount(rows.length);
      })
      .catch(() => {
        if (!controller.signal.aborted) setMyHorseCount(null);
      });
    return () => controller.abort();
  }, [api, stable?.id, listVersion]);
  return (
    <>
      {!ready ? (
        <InventorySkeleton />
      ) : flags.stableInventoryCards ? (
        <InventoryCards listVersion={listVersion} linkNotice={linkNotice} myHorseCount={myHorseCount} onLinkHorses={canManage ? () => setLinking(true) : undefined} />
      ) : (
        <InventoryTable listVersion={listVersion} linkNotice={linkNotice} myHorseCount={myHorseCount} onLinkHorses={canManage ? () => setLinking(true) : undefined} />
      )}
      {linking && (
        <LinkMyHorsesPicker
          onClose={() => setLinking(false)}
          onLinked={(message) => {
            setLinking(false);
            setLinkNotice(message);
            setListVersion((n) => n + 1);
          }}
        />
      )}
      {adding && (
        <HorseEditor
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            setListVersion((n) => n + 1);
          }}
        />
      )}
    </>
  );
}

function InventorySkeleton() {
  return (
    <div className="sg-page sg-inventory">
      <header className="page-head">
        <div className="eyebrow">Horse records</div>
        <h1>Inventory</h1>
        <p className="sub">Every horse registered to your operation — select a horse for full details</p>
      </header>
      <div className="sg-inv-skel" role="status" aria-label="Loading inventory">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <span key={i} />
        ))}
      </div>
    </div>
  );
}

function InventoryTable({
  listVersion = 0,
  linkNotice = "",
  myHorseCount = null,
  onLinkHorses,
}: {
  listVersion?: number;
  linkNotice?: string;
  myHorseCount?: number | null;
  onLinkHorses?: () => void;
}) {
  const api = useStableApi();
  const { active: stable } = useWorkspace();
  const [editing, setEditing] = useState<InventoryItem | "new" | null>(null);
  const [version, setVersion] = useState(0);
  const canManage = stable?.role === "owner" || stable?.role === "manager";
  useEffect(() => {
    if (listVersion) setVersion((n) => n + 1);
  }, [listVersion]);
  const trackerRequest = useRef(0);
  const cacheKey = stable?.id ? inventoryVisitKey(stable.id) : "";
  const [items, setItems] = useState<InventoryItem[]>(() => (cacheKey ? peekVisit<InventoryItem[]>(cacheKey) ?? [] : []));
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<InventoryItem | null>(null);
  const [tracker, setTracker] = useState<TrackedHorse | null>(null);
  const [loading, setLoading] = useState(() => !(cacheKey && peekVisit(cacheKey)));
  const [error, setError] = useState<string | null>(null);
  const [whose, setWhose] = useState<Whose>("all");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");
  // The open horse's photo address that failed to load: the drawing shows instead.
  const [heroFailed, setHeroFailed] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const confirm = useConfirm();

  /** A photo change: the list and the open details show it at once. */
  function replaceItem(next: InventoryItem) {
    setItems((list) => list.map((i) => (i.id === next.id ? next : i)));
    setSelected((current) => (current && current.id === next.id ? next : current));
  }
  async function pickPhoto(file: File | undefined) {
    if (!file || !selected || !stable || photoBusy) return;
    setPhotoBusy(true);
    setPhotoError("");
    try {
      replaceItem(await uploadStablePhoto(stable.id, selected.id, file));
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : "The photo couldn't be saved. Please try again.");
    } finally {
      setPhotoBusy(false);
      if (photoInput.current) photoInput.current.value = "";
    }
  }
  async function dropPhoto() {
    if (!selected || !stable || photoBusy) return;
    const ok = await confirm({
      title: `Remove ${selected.horseName}'s photo?`,
      message: "Members of this stable will see the horse's drawing instead. You can add a new photo at any time.",
      confirmLabel: "Remove photo",
      tone: "danger",
    });
    if (!ok) return;
    setPhotoBusy(true);
    setPhotoError("");
    try {
      replaceItem(await removeStablePhoto(stable.id, selected.id));
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : "The photo couldn't be removed. Please try again.");
    } finally {
      setPhotoBusy(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    const held = cacheKey ? peekVisit<InventoryItem[]>(cacheKey) : undefined;
    if (held) {
      setItems(held);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    api
      .get<{ items: InventoryItem[] }>("/api/inventory", { signal: controller.signal })
      .then((d) => {
        if (!Array.isArray(d.items)) throw Error("Inventory response was invalid.");
        if (!controller.signal.aborted) {
          if (cacheKey) rememberVisit(cacheKey, d.items);
          setItems(d.items);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted && !held)
          setError(e instanceof Error ? e.message : "Could not load inventory.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [api, version]);

  function openHorse(item: InventoryItem) {
    const request = ++trackerRequest.current;
    setSelected(item);
    setPhotoError("");
    setTracker(null);
    // Enrich with tracker data when this horse is being tracked.
    api
      .get<{ horse: TrackedHorse }>(`/api/horses/${item.id}`)
      .then((d) => {
        if (request === trackerRequest.current) setTracker(d.horse);
      })
      .catch(() => {
        if (request === trackerRequest.current) setTracker(null);
      });
  }

  const clients = items.filter(isClient).length;
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const shown = whose === "all" ? items : items.filter((i) => (whose === "client") === isClient(i));
    if (!q) return shown;
    return shown.filter((i) =>
      [i.horseName, i.breed, i.status, i.stable, i.sex, i.clientName ?? ""].some((v) =>
        v.toLowerCase().includes(q),
      ),
    );
  }, [items, query, whose]);

  return (
    <div className="sg-page sg-inventory">
      <header className="page-head">
        <div className="eyebrow">Horse records</div>
        <h1>Horses</h1>
        <p className="sub">
          {items.length} barn {items.length === 1 ? "horse" : "horses"} for this stable. Personal horses stay on My horses until you share them here.
        </p>
      </header>

              {canManage && (
                <div className="sg-inventory-actions">
                  <button
                    className="ws-button inventory-add"
                    onClick={() => setEditing("new")}
                  >
                    Add horse
                  </button>
                  {onLinkHorses && (
                    <button type="button" className="ws-button inventory-link" onClick={onLinkHorses}>
                      {myHorseCount && myHorseCount > 0 ? `Link from your ${myHorseCount} horse${myHorseCount === 1 ? "" : "s"}` : "Link from My horses"}
                    </button>
                  )}
                </div>
              )}
      {linkNotice ? <p className="inv-link-notice" role="status">{linkNotice}</p> : null}
      {editing && (
        <HorseEditor
          item={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => setVersion((v) => v + 1)}
        />
      )}
      <div className="toolbar">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, breed, status, client…"
          aria-label="Search inventory"
        />
        <select value={whose} onChange={(e) => setWhose(e.target.value as Whose)} aria-label="Show which horses">
          <option value="all">All horses</option>
          <option value="stable">The stable's own</option>
          <option value="client">Client horses{clients ? ` (${clients})` : ""}</option>
        </select>
        <span className="count">
          {filtered.length} of {items.length} records
        </span>
      </div>

      <div className="panel table-wrap">
        {loading && items.length === 0 && (
          <div className="sg-inv-skel" role="status" aria-label="Loading inventory">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <span key={i} />
            ))}
          </div>
        )}
        {error && items.length === 0 && !loading && <div className="empty" role="alert">{error} <button className="ws-button" onClick={() => setVersion(v => v + 1)}>Retry inventory</button></div>}
        {(items.length > 0 || (!loading && !error)) && (
          <table className="data">
            <thead>
              <tr>
                <th>Horse</th>
                <th>Owner</th>
                <th>Sex</th>
                <th className="num">Age</th>
                <th>Status</th>
                <th>Stable</th>
                <th className="num">Value</th>
                <th>Acquired</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((i) => (
                <tr
                  key={i.id}
                  className="clickable"
                  tabIndex={0}
                  onClick={() => openHorse(i)}
                  onKeyDown={(e) => e.key === "Enter" && openHorse(i)}
                  aria-label={`View details for ${i.horseName}`}
                >
                  <td>
                    <div className="horse-cell">
                      <HorsePhoto
                        horseId={i.id}
                        name={i.horseName}
                        size={46}
                        coat={i.coatColor}
                        mane={i.maneColor}
                        blaze={i.blaze}
                        photoUrl={photoOf(i)}
                      />
                      <span
                        className="saddlecloth sm"
                        style={{ background: i.silksColor }}
                      >
                        {i.saddlecloth}
                      </span>
                      <span>
                        <div className="n">{i.horseName}</div>
                        <HorsePedigreeLine horse={i} />
                        <div className="b">{i.breed}</div>
                        {inventoryLinkLabel(i) && (
                          <div className="b">{inventoryLinkLabel(i)}</div>
                        )}
                      </span>
                    </div>
                  </td>
                  <td>
                    {isClient(i) ? (
                      <span className="inv-owner">
                        <span className="chip grey inv-client-chip">Client</span>
                        <span className={i.clientName ? "inv-owner-name" : "inv-owner-name is-missing"}>
                          {i.clientName || "Name not added"}
                        </span>
                        {isTeamClient(i) && <span className="inv-team-tag">Team member</span>}
                      </span>
                    ) : (
                      <span className="inv-owner is-stable">This stable</span>
                    )}
                  </td>
                  <td>{i.sex}</td>
                  <td className="num">{i.age}</td>
                  <td>
                    <span className={statusChip(i.status)}>{i.status}</span>
                  </td>
                  <td>{i.stable}</td>
                  <td className="num gold">{usd.format(i.valueUsd)}</td>
                  <td>
                    {fmtDay(i.acquiredAt)}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8}>
                    <div className="empty">
                      {query.trim() || whose !== "all"
                        ? "No horses match your search"
                        : !items.length
                          ? myHorseCount && myHorseCount > 0
                            ? `No barn horses yet. Link from your ${myHorseCount} horse${myHorseCount === 1 ? "" : "s"}.`
                            : "No horses registered yet."
                          : "No horses in this view."}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {selected && (
        <Modal
          onClose={() => setSelected(null)}
          label={`Details for ${selected.horseName}`}
        >
          <div className="modal-close-bar">
            <button
              type="button"
              className="modal-close"
              onClick={() => setSelected(null)}
              aria-label="Close"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <div className="modal-hero">
            {(photoOf(selected) || HORSE_PHOTOS[selected.id]) && heroFailed !== (photoOf(selected) || HORSE_PHOTOS[selected.id]) ? (
              <img
                src={photoOf(selected) || HORSE_PHOTOS[selected.id]}
                alt={`Photo of ${selected.horseName}`}
                onError={() => setHeroFailed(photoOf(selected) || HORSE_PHOTOS[selected.id])}
              />
            ) : (
              <HorsePortrait
                coat={selected.coatColor}
                mane={selected.maneColor}
                blaze={selected.blaze}
                size={210}
                title={selected.horseName}
              />
            )}
            <div className="modal-title">
              <span
                className="saddlecloth"
                style={{ background: selected.silksColor }}
              >
                {selected.saddlecloth}
              </span>
              <h2>{selected.horseName}</h2>
              <HorsePedigreeLine horse={selected} wrap />
            </div>
          </div>

          <div className="modal-body">
            {canManage && (
              <div className="inv-actions">
                <button
                  className="ws-button"
                  onClick={() => {
                    setSelected(null);
                    setEditing(selected);
                  }}
                >
                  Edit horse
                </button>
                <button className="ws-button" type="button" disabled={photoBusy} onClick={() => photoInput.current?.click()}>
                  {photoBusy ? "Saving photo…" : selected.photoVersion ? "Change photo" : "Add photo"}
                </button>
                {selected.photoVersion && (
                  <button className="ws-button" type="button" disabled={photoBusy} onClick={() => void dropPhoto()}>
                    Remove photo
                  </button>
                )}
                <input
                  ref={photoInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  aria-label={`Photo of ${selected.horseName}`}
                  onChange={(e) => void pickPhoto(e.target.files?.[0])}
                />
              </div>
            )}
            {photoError && (
              <p className="form-error" role="alert">
                {photoError}
              </p>
            )}
            <div className="modal-tags">
              <span className={statusChip(selected.status)}>
                {selected.status}
              </span>
              {isClient(selected) && <span className="chip grey">Client's horse</span>}
              {inventoryLinkLabel(selected) && (
                <span className="chip grey">
                  {inventoryLinkLabel(selected)}
                </span>
              )}
              <span className="chip grey">{selected.breed}</span>
              <span className="chip grey">
                {selected.sex}, {selected.age} yo
              </span>
            </div>

            <div className="detail-grid">
              <div className="detail">
                <div className="l">Owner</div>
                <div className="v">
                  {isClient(selected) ? selected.clientName || "A client (no name added)" : "This stable"}
                </div>
                {isTeamClient(selected) && (
                  <div className="inv-owner-team">
                    On this team ·{" "}
                    <Link to={`/community/people/${selected.clientUserId}`}>View profile</Link>
                  </div>
                )}
              </div>
              <div className="detail">
                <div className="l">Stable</div>
                <div className="v">{selected.stable}</div>
              </div>
              <div className="detail">
                <div className="l">Estimated value</div>
                <div className="v gold">{usd.format(selected.valueUsd)}</div>
              </div>
              <div className="detail wide">
                <div className="l">Acquired</div>
                <div className="v">
                  {fmtDay(selected.acquiredAt, { year: "numeric", month: "long", day: "numeric" })}
                </div>
              </div>
            </div>

            {tracker && (
              <div className="modal-section">
                <div className="h">Training &amp; racing</div>
                <div className="cond" style={{ marginBottom: 12 }}>
                  <span>Condition</span>
                  <span className="bar">
                    <span style={{ width: `${tracker.condition}%` }} />
                  </span>
                  <span className="v">{tracker.condition}</span>
                </div>
                <div className="detail-grid">
                  <div className="detail">
                    <div className="l">Trainer</div>
                    <div className="v">{tracker.trainer}</div>
                  </div>
                  <div className="detail">
                    <div className="l">Jockey</div>
                    <div className="v">{tracker.jockey}</div>
                  </div>
                  <div className="detail">
                    <div className="l">Recent form</div>
                    <div className="v form-string">{tracker.form}</div>
                  </div>
                  <div className="detail">
                    <div className="l">Status</div>
                    <div className="v">{tracker.status}</div>
                  </div>
                  <div className="detail wide">
                    <div className="l">Last workout</div>
                    <div className="v">{tracker.lastWorkout}</div>
                  </div>
                  <div className="detail wide">
                    <div className="l">Next race</div>
                    <div className="v">
                      {tracker.nextRace ?? "Not yet entered"}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
