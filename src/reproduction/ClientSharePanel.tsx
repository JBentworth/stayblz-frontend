import { useEffect, useMemo, useState } from "react";
import ReproSheet from "./ReproSheet";
import { useReproApi } from "./api";
import { formatDay, mareExpectedFoalingDate, mareInFoalTo } from "./dates";
import { reproError } from "./errors";
import { shareUrl } from "./format";
import {
  SHARE_TOGGLE_DEFAULTS,
  parseLookup,
  parseShare,
  parseShares,
  type ClientFoalingShare,
  type ShareLookupResult,
} from "./foalingShare";
import type { Mare, Pregnancy } from "./types";

type Draft = {
  clientUserId: string;
  billingClientId: string;
  clientName: string;
  clientEmail: string;
  mareIds: string[];
  includePhotoCheckins: boolean;
  includeShotReminders: boolean;
  includeCameraSnapshots: boolean;
  notifyOnFoalingAlerts: boolean;
  note: string;
  sendInviteNotice: boolean;
};

function emptyDraft(): Draft {
  return {
    clientUserId: "",
    billingClientId: "",
    clientName: "",
    clientEmail: "",
    mareIds: [],
    ...SHARE_TOGGLE_DEFAULTS,
    note: "",
    sendInviteNotice: false,
  };
}

function draftFromShare(share: ClientFoalingShare): Draft {
  return {
    clientUserId: share.clientUserId ?? "",
    billingClientId: share.billingClientId ?? "",
    clientName: share.clientName,
    clientEmail: share.clientEmail,
    mareIds: share.mares.map((mare) => mare.mareId),
    includePhotoCheckins: share.includePhotoCheckins,
    includeShotReminders: share.includeShotReminders,
    includeCameraSnapshots: share.includeCameraSnapshots,
    notifyOnFoalingAlerts: share.notifyOnFoalingAlerts,
    note: share.note,
    sendInviteNotice: false,
  };
}

function suggestedMares(mares: Mare[], draft: Draft): string[] {
  const name = draft.clientName.trim().toLowerCase();
  return mares
    .filter((mare) => {
      if (mare.reproductiveStatus === "archived") return false;
      if (draft.billingClientId && mare.billingClientId === draft.billingClientId) return true;
      if (name && mare.ownership === "client" && mare.clientName.trim().toLowerCase() === name) return true;
      return false;
    })
    .map((mare) => mare.id);
}

export default function ClientSharePanel({
  stableId,
  mares,
  pregnancies,
  open,
  onClose,
}: {
  stableId: string;
  mares: Mare[];
  pregnancies: Pregnancy[];
  open: boolean;
  onClose: () => void;
}) {
  const api = useReproApi(stableId);
  const [shares, setShares] = useState<ClientFoalingShare[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ShareLookupResult[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState("");
  const [createdPath, setCreatedPath] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const enrolled = useMemo(
    () => mares.filter((mare) => mare.reproductiveStatus !== "archived"),
    [mares],
  );

  useEffect(() => {
    if (!open) return;
    setError("");
    api
      .clientShares()
      .then((body) => setShares(parseShares(body)))
      .catch((reason) => setError(reproError(reason, "Client shares couldn't be loaded.")));
  }, [api, open]);

  useEffect(() => {
    if (!open) return;
    const needle = query.trim();
    if (needle.length < 1) {
      setResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      api
        .lookupShareMembers(needle)
        .then((body) => setResults(parseLookup(body).results))
        .catch(() => setResults([]));
    }, 220);
    return () => window.clearTimeout(timer);
  }, [api, open, query]);

  if (!open) return null;

  const pick = (item: ShareLookupResult) => {
    const next: Draft = {
      ...draft,
      clientUserId: item.kind === "member" ? item.clientUserId : "",
      billingClientId: item.kind === "billing_client" ? item.billingClientId : "",
      clientName: item.displayName,
      clientEmail: item.email,
      sendInviteNotice: item.kind === "member",
    };
    const suggested = suggestedMares(enrolled, next);
    setDraft({ ...next, mareIds: suggested.length ? suggested : next.mareIds });
    setQuery("");
    setResults([]);
  };

  const toggleMare = (id: string) => {
    setDraft((current) => ({
      ...current,
      mareIds: current.mareIds.includes(id) ? current.mareIds.filter((item) => item !== id) : [...current.mareIds, id],
    }));
  };

  const copy = async (path: string) => {
    try {
      await navigator.clipboard.writeText(shareUrl(path));
      setNotice("Share link copied.");
    } catch {
      setNotice(shareUrl(path));
    }
  };

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const body = {
        clientUserId: draft.clientUserId || undefined,
        billingClientId: draft.billingClientId || undefined,
        clientName: draft.clientName.trim(),
        clientEmail: draft.clientEmail.trim() || undefined,
        mareIds: draft.mareIds,
        includePhotoCheckins: draft.includePhotoCheckins,
        includeShotReminders: draft.includeShotReminders,
        includeCameraSnapshots: draft.includeCameraSnapshots,
        notifyOnFoalingAlerts: draft.notifyOnFoalingAlerts,
        note: draft.note.trim() || undefined,
        sendInviteNotice: draft.sendInviteNotice && Boolean(draft.clientUserId),
      };
      if (editingId) {
        const saved = await api.patchClientShare(editingId, body);
        const share = parseShare(saved.share);
        if (share) setShares((current) => current.map((item) => (item.id === share.id ? share : item)));
        setCreatedPath(share?.sharePath ?? "");
        setNotice("Share updated.");
      } else {
        const saved = await api.createClientShare(body);
        const share = parseShare(saved.share);
        if (share) setShares((current) => [share, ...current.filter((item) => item.id !== share.id)]);
        setCreatedPath(saved.sharePath || share?.sharePath || "");
        setNotice(saved.noticeSent ? "Share created and the client was notified in Stayblz." : "Share created.");
      }
    } catch (reason) {
      setError(reproError(reason, "The client share couldn't be saved."));
    } finally {
      setBusy(false);
    }
  };

  const activeShares = shares.filter((share) => share.active);

  return (
    <ReproSheet title={editingId ? "Edit client share" : "Share with Client"} label="Share Foaling Tracker with client" onClose={onClose} wide>
      <div className="rp-form">
        <p className="rp-muted">Pick the client, check their mares, then copy the Foaling Tracker link. Recipients can open it without a Stayblz account.</p>
        {error ? <p role="alert">{error}</p> : null}
        {notice ? <p role="status">{notice}</p> : null}

        <div className="rp-field">
          <label htmlFor="rp-share-search">Find a Stayblz member or Barn Office client</label>
          <input
            id="rp-share-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name or email"
            autoComplete="off"
          />
        </div>
        {results.length ? (
          <ul className="rp-list rp-share-results">
            {results.map((item) => (
              <li key={`${item.kind}-${item.id}`}>
                <button type="button" className="rp-row" onClick={() => pick(item)}>
                  <div>
                    <strong>{item.displayName}</strong>
                    <p className="rp-muted">{item.kind === "member" ? "Stayblz member" : "Barn Office client"}{item.email ? ` · ${item.email}` : ""}</p>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="rp-fields">
          <div className="rp-field">
            <label htmlFor="rp-share-client-name">Client name</label>
            <input id="rp-share-client-name" value={draft.clientName} onChange={(event) => setDraft({ ...draft, clientName: event.target.value })} />
          </div>
          <div className="rp-field">
            <label htmlFor="rp-share-client-email">Client email</label>
            <input id="rp-share-client-email" type="email" value={draft.clientEmail} onChange={(event) => setDraft({ ...draft, clientEmail: event.target.value })} />
          </div>
        </div>

        <fieldset>
          <legend>Mares for this client</legend>
          {enrolled.length === 0 ? <p className="rp-muted">Enroll a mare first.</p> : enrolled.map((mare) => {
            const stallion = mareInFoalTo(mare, { pregnancies });
            const due = mareExpectedFoalingDate(mare, { pregnancies });
            return (
              <label key={mare.id} className="rp-share-mare">
                <input type="checkbox" checked={draft.mareIds.includes(mare.id)} onChange={() => toggleMare(mare.id)} />
                <span>
                  <strong>{mare.horseName}</strong>
                  <span className="rp-muted">
                    {stallion ? ` · ${stallion}` : " · Stallion not set yet"}
                    {due ? ` · Due ${formatDay(due)}` : ""}
                  </span>
                </span>
              </label>
            );
          })}
        </fieldset>

        <fieldset>
          <legend>What the client can see</legend>
          <label className="rp-share-toggle"><input type="checkbox" checked={draft.includePhotoCheckins} onChange={(event) => setDraft({ ...draft, includePhotoCheckins: event.target.checked })} /> Photo Check-ins</label>
          <label className="rp-share-toggle"><input type="checkbox" checked={draft.includeShotReminders} onChange={(event) => setDraft({ ...draft, includeShotReminders: event.target.checked })} /> Shot Reminders</label>
          <label className="rp-share-toggle"><input type="checkbox" checked={draft.includeCameraSnapshots} onChange={(event) => setDraft({ ...draft, includeCameraSnapshots: event.target.checked })} /> Camera Snapshots</label>
          <label className="rp-share-toggle"><input type="checkbox" checked={draft.notifyOnFoalingAlerts} onChange={(event) => setDraft({ ...draft, notifyOnFoalingAlerts: event.target.checked })} /> Foaling Alert notifications</label>
        </fieldset>

        <div className="rp-field">
          <label htmlFor="rp-share-note">Barn note</label>
          <textarea id="rp-share-note" value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} />
        </div>

        {draft.clientUserId ? (
          <label className="rp-share-toggle">
            <input type="checkbox" checked={draft.sendInviteNotice} onChange={(event) => setDraft({ ...draft, sendInviteNotice: event.target.checked })} />
            Notify in Stayblz
          </label>
        ) : null}

        <div className="rp-actions">
          <button
            type="button"
            className="rp-btn is-primary"
            disabled={busy || !draft.clientName.trim() || draft.mareIds.length === 0}
            onClick={() => void save()}
          >
            {editingId ? "Save share" : "Create share"}
          </button>
          <button
            type="button"
            className="rp-btn"
            onClick={() => {
              setEditingId("");
              setDraft(emptyDraft());
              setCreatedPath("");
              setNotice("");
            }}
          >
            {editingId ? "New share" : "Clear"}
          </button>
        </div>

        {createdPath ? (
          <p className="rp-share-link">
            Client link: <a href={createdPath}>{shareUrl(createdPath)}</a>{" "}
            <button type="button" className="rp-btn" onClick={() => void copy(createdPath)}>Copy Share Link</button>
          </p>
        ) : null}

        <h3>Active client shares</h3>
        {activeShares.length === 0 ? <p className="rp-muted">No active Foaling Tracker shares yet.</p> : (
          <ul className="rp-list">
            {activeShares.map((share) => (
              <li key={share.id} className="rp-row">
                <div>
                  <strong>{share.clientName}</strong>
                  <p className="rp-muted">{share.mares.length} mare{share.mares.length === 1 ? "" : "s"}{share.clientEmail ? ` · ${share.clientEmail}` : ""}</p>
                </div>
                <div className="rp-actions">
                  <button type="button" className="rp-btn" onClick={() => void copy(share.sharePath)}>Copy Share Link</button>
                  <button
                    type="button"
                    className="rp-btn"
                    onClick={() => {
                      setEditingId(share.id);
                      setDraft(draftFromShare(share));
                      setCreatedPath(share.sharePath);
                      setNotice("");
                    }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="rp-btn"
                    onClick={() =>
                      void api.revokeClientShare(share.id).then((body) => {
                        const next = parseShare(body.share);
                        setShares((current) => current.map((item) => (item.id === share.id ? next ?? { ...item, active: false } : item)));
                        if (editingId === share.id) {
                          setEditingId("");
                          setDraft(emptyDraft());
                        }
                        setNotice("Share revoked.");
                      }).catch((reason) => setError(reproError(reason, "The share couldn't be revoked.")))
                    }
                  >
                    Revoke
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </ReproSheet>
  );
}
