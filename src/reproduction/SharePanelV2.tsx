import { useEffect, useMemo, useState } from "react";
import ReproSheet from "./ReproSheet";
import { useReproApi } from "./api";
import { isFeatureOff, reproError } from "./errors";
import { shareUrl } from "./format";
import {
  canRemind,
  deliveryLabel,
  localCompose,
  normalizeRecipient,
  normalizeShare,
  remindedToday,
  sectionLabel,
  seenLine,
  sourceLabel,
} from "./ownerShares";
import type { Check, Media, Pregnancy, Share, ShareCompose, ShareRecipient } from "./types";

type DraftRecipient = ShareRecipient & { selected: boolean };

export default function SharePanelV2({
  stableId,
  horseId,
  horseName,
  clientName,
  checks,
  media,
  pregnancy,
  foalingId,
  open,
  onClose,
}: {
  stableId: string;
  horseId: string;
  horseName: string;
  clientName?: string;
  checks: Check[];
  media: Media[];
  pregnancy: Pregnancy | null;
  foalingId?: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const api = useReproApi(stableId);
  const fallback = useMemo(
    () => localCompose({ horseName, clientName, pregnancy, checks, media }),
    [horseName, clientName, pregnancy, checks, media],
  );
  const [compose, setCompose] = useState<ShareCompose>(fallback);
  const [shares, setShares] = useState<Share[]>([]);
  const [summary, setSummary] = useState(fallback.summary);
  const [autoUpdate, setAutoUpdate] = useState(false);
  const [recipients, setRecipients] = useState<DraftRecipient[]>([]);
  const [sections, setSections] = useState<Record<string, boolean>>({});
  const [extraName, setExtraName] = useState("");
  const [extraEmail, setExtraEmail] = useState("");
  const [extraPhone, setExtraPhone] = useState("");
  const [createdPath, setCreatedPath] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [openViews, setOpenViews] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!open) return;
    let live = true;
    setError("");
    Promise.all([
      api.shares(horseId).catch((reason) => {
        throw reason;
      }),
      api.shareCompose(horseId).catch(async (reason) => {
        if (!isFeatureOff(reason) && !(reason instanceof Error && /404|not found/i.test(reason.message))) {
          try {
            const suggested = await api.suggestedShareRecipients(horseId);
            return { ...fallback, recipients: suggested.recipients ?? fallback.recipients };
          } catch {
            return fallback;
          }
        }
        try {
          const suggested = await api.suggestedShareRecipients(horseId);
          return { ...fallback, recipients: suggested.recipients ?? fallback.recipients };
        } catch {
          return fallback;
        }
      }),
    ])
      .then(([shareBody, nextCompose]) => {
        if (!live) return;
        const normalized = {
          ...fallback,
          ...nextCompose,
          recipients: (nextCompose.recipients ?? []).map((item, index) => normalizeRecipient(item, index)).filter((item): item is ShareRecipient => !!item),
          sections: (nextCompose.sections ?? fallback.sections).filter((section) => section.available !== false),
        };
        setShares((shareBody.shares ?? []).map(normalizeShare));
        setCompose(normalized);
        setSummary(normalized.summary || fallback.summary);
        setAutoUpdate(!!normalized.autoUpdateOwners);
        setRecipients(
          normalized.recipients.map((item) => ({
            ...item,
            selected: true,
            sendEmail: item.sendEmail ?? !!item.email,
            sendSms: item.sendSms ?? false,
          })),
        );
        const nextSections: Record<string, boolean> = {};
        for (const section of normalized.sections) nextSections[section.id] = section.selected !== false;
        setSections(nextSections);
      })
      .catch((reason) => {
        if (live) setError(reproError(reason));
      });
    return () => {
      live = false;
    };
  }, [api, fallback, horseId, open]);

  if (!open) return null;

  const visibleSections = compose.sections.filter((section) => section.available !== false);
  const chosen = recipients.filter((item) => item.selected);

  const addPerson = () => {
    const name = extraName.trim();
    const email = extraEmail.trim();
    const phone = extraPhone.trim();
    if (!name && !email && !phone) return;
    setRecipients((current) => [
      ...current,
      {
        id: `manual-${Date.now()}`,
        name: name || email || phone,
        email,
        phone,
        source: "manual",
        selected: true,
        sendEmail: !!email,
        sendSms: !!phone,
      },
    ]);
    setExtraName("");
    setExtraEmail("");
    setExtraPhone("");
  };

  const create = async () => {
    setBusy(true);
    setError("");
    try {
      const selectedSections = visibleSections.filter((section) => sections[section.id]);
      const checkIds = selectedSections.some((section) => section.id === "mare_checks") ? checks.map((check) => check.id) : [];
      const mediaIds = selectedSections.some((section) => section.id === "ultrasounds") ? media.map((item) => item.id) : [];
      const body = await api.createShare({
        memberHorseId: horseId,
        reportType: pregnancy ? "pregnancy_report" : "update",
        title: `${horseName} update`,
        customNote: summary,
        summary,
        includedCheckIds: checkIds,
        includedMediaIds: mediaIds,
        pregnancyId: pregnancy?.id ?? null,
        foalingRecordId: foalingId ?? null,
        recipients: chosen.map((item) => ({
          name: item.name,
          email: item.email,
          phone: item.phone,
          sendEmail: !!item.sendEmail && !!item.email,
          sendSms: !!item.sendSms && !!item.phone,
          source: item.source,
        })),
        sections: selectedSections.map((section) => section.id),
        autoUpdateOwners: autoUpdate,
        recipientName: chosen[0]?.name ?? "",
        recipientEmail: chosen[0]?.email ?? "",
        recipientPhone: chosen[0]?.phone ?? "",
        sendEmail: chosen.some((item) => item.sendEmail && item.email),
        sendSms: chosen.some((item) => item.sendSms && item.phone),
      });
      setCreatedPath(body.sharePath);
      setShares((current) => [normalizeShare(body.share), ...current]);
      setNotice("Share created.");
    } catch (reason) {
      setError(reproError(reason, "The share couldn't be created."));
    } finally {
      setBusy(false);
    }
  };

  const copy = async (path: string) => {
    try {
      await navigator.clipboard.writeText(shareUrl(path));
      setNotice("Link copied.");
    } catch {
      setNotice(shareUrl(path));
    }
  };

  const saveAuto = async (next: boolean) => {
    setAutoUpdate(next);
    try {
      await api.patchShareSettings(horseId, { autoUpdateOwners: next });
    } catch (reason) {
      if (!isFeatureOff(reason)) setError(reproError(reason, "Auto-update couldn't be saved."));
    }
  };

  return (
    <ReproSheet title="Share with owners" label="Share update with owners" onClose={onClose} wide>
      <div className="rp-form rp-share-v2">
        {compose.example ? <p className="rp-example">Example data</p> : null}
        <p className="rp-muted">Owners get a private link. Pick who to send it to, then check what Stayblz already filled in.</p>
        {error ? <p role="alert">{error}</p> : null}
        {notice ? <p role="status">{notice}</p> : null}

        <div className="rp-field is-wide">
          <label htmlFor="rp-share-summary">Summary</label>
          <textarea id="rp-share-summary" value={summary} onChange={(e) => setSummary(e.target.value)} />
        </div>

        <label className="rp-switch">
          <input type="checkbox" checked={autoUpdate} onChange={(e) => void saveAuto(e.target.checked)} />
          Auto-update owners
        </label>

        <fieldset>
          <legend>Recipients</legend>
          {recipients.length === 0 ? <p className="rp-muted">No owners or billed clients on file yet. Add someone below.</p> : null}
          <ul className="rp-recipient-list">
            {recipients.map((person) => (
              <li key={person.id} className={`rp-recipient${person.selected ? " is-on" : ""}`}>
                <label className="rp-recipient-pick">
                  <input
                    type="checkbox"
                    checked={person.selected}
                    onChange={() =>
                      setRecipients((current) => current.map((item) => (item.id === person.id ? { ...item, selected: !item.selected } : item)))
                    }
                  />
                  <span>
                    <strong>{person.name}</strong>
                    <small>{[sourceLabel(person.source, person.ownershipPercent), person.email, person.phone].filter(Boolean).join(" · ")}</small>
                  </span>
                </label>
                {person.selected ? (
                  <div className="rp-recipient-channels">
                    <label>
                      <input
                        type="checkbox"
                        checked={!!person.sendEmail}
                        disabled={!person.email}
                        onChange={(e) =>
                          setRecipients((current) => current.map((item) => (item.id === person.id ? { ...item, sendEmail: e.target.checked } : item)))
                        }
                      />
                      Email
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={!!person.sendSms}
                        disabled={!person.phone}
                        onChange={(e) =>
                          setRecipients((current) => current.map((item) => (item.id === person.id ? { ...item, sendSms: e.target.checked } : item)))
                        }
                      />
                      Text
                    </label>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          <div className="rp-fields">
            <div className="rp-field">
              <label htmlFor="rp-share-add-name">Add a person</label>
              <input id="rp-share-add-name" value={extraName} onChange={(e) => setExtraName(e.target.value)} placeholder="Name" />
            </div>
            <div className="rp-field">
              <label htmlFor="rp-share-add-email">Email</label>
              <input id="rp-share-add-email" type="email" value={extraEmail} onChange={(e) => setExtraEmail(e.target.value)} />
            </div>
            <div className="rp-field">
              <label htmlFor="rp-share-add-phone">Phone</label>
              <input id="rp-share-add-phone" value={extraPhone} onChange={(e) => setExtraPhone(e.target.value)} />
            </div>
          </div>
          <button type="button" className="rp-btn" onClick={addPerson}>Add person</button>
        </fieldset>

        {visibleSections.length ? (
          <fieldset>
            <legend>What to share</legend>
            {visibleSections.map((section) => (
              <label key={section.id}>
                <input
                  type="checkbox"
                  checked={!!sections[section.id]}
                  onChange={() => setSections((current) => ({ ...current, [section.id]: !current[section.id] }))}
                />{" "}
                {sectionLabel(section.id, section.label)}
              </label>
            ))}
          </fieldset>
        ) : null}

        <div className="rp-actions">
          <button type="button" className="rp-btn is-primary" disabled={busy || chosen.length === 0} onClick={() => void create()}>
            Send to {chosen.length || 0} {chosen.length === 1 ? "person" : "people"}
          </button>
          <button type="button" className="rp-btn" onClick={onClose}>Close</button>
        </div>
        {createdPath ? (
          <p>
            Owner link: <a href={createdPath}>{shareUrl(createdPath)}</a>{" "}
            <button type="button" className="rp-btn" onClick={() => void copy(createdPath)}>Copy link</button>
          </p>
        ) : null}

        <h3>Past shares</h3>
        <ul className="rp-list">
          {shares.map((share) => (
            <li key={share.id} className="rp-row rp-share-past">
              <div>
                <strong>{share.title || `${horseName} update`}</strong>
                <p className="rp-muted">{share.active ? "Active" : "Revoked"}</p>
                <ul className="rp-past-recipients">
                  {(share.recipients ?? []).map((person) => {
                    const key = `${share.id}:${person.id}`;
                    const viewsOpen = !!openViews[key];
                    const remindable = share.active && canRemind(person, share.sentAt);
                    const reminded = remindedToday(person);
                    return (
                      <li key={person.id}>
                        <div>
                          <strong>{person.name}</strong>
                          <span className="rp-muted"> · {deliveryLabel(person)}</span>
                        </div>
                        <button
                          type="button"
                          className="rp-seen"
                          onClick={() => setOpenViews((current) => ({ ...current, [key]: !current[key] }))}
                        >
                          {seenLine(person)}
                        </button>
                        {viewsOpen && person.firstViewedAt ? (
                          <p className="rp-muted">{person.viewCount ?? 1} view{(person.viewCount ?? 1) === 1 ? "" : "s"}</p>
                        ) : null}
                        {remindable ? (
                          <button
                            type="button"
                            className="rp-btn"
                            disabled={reminded || busy}
                            onClick={() => {
                              setBusy(true);
                              void api
                                .remindShareRecipient(share.id, person.id)
                                .then((body) => {
                                  setShares((current) => current.map((item) => (item.id === share.id ? normalizeShare(body.share) : item)));
                                  setNotice(`Reminder sent to ${person.name}.`);
                                })
                                .catch((reason) => setError(reproError(reason, "The reminder couldn't be sent.")))
                                .finally(() => setBusy(false));
                            }}
                          >
                            {reminded ? "Reminded" : "Remind"}
                          </button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div className="rp-actions">
                {share.active ? <button type="button" className="rp-btn" onClick={() => void copy(share.sharePath)}>Copy</button> : null}
                {share.active ? (
                  <button
                    type="button"
                    className="rp-btn"
                    onClick={() =>
                      void api.revokeShare(share.id).then((body) => {
                        setShares((current) => current.map((item) => (item.id === share.id ? normalizeShare(body.share) : item)));
                      })
                    }
                  >
                    Revoke
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </ReproSheet>
  );
}
