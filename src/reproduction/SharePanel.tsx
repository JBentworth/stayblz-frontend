import { useEffect, useState } from "react";
import { useFeatures } from "../features/flags";
import ReproSheet from "./ReproSheet";
import SharePanelV2 from "./SharePanelV2";
import { useReproApi } from "./api";
import { reproError } from "./errors";
import { shareUrl, showWhen } from "./format";
import { SHARE_LABEL } from "./labels";
import type { Check, Media, Pregnancy, Share, ShareType } from "./types";

export default function SharePanel({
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
  const flags = useFeatures();
  const api = useReproApi(stableId);
  const [shares, setShares] = useState<Share[]>([]);
  const [reportType, setReportType] = useState<ShareType>("update");
  const [title, setTitle] = useState(`${horseName} update`);
  const [customNote, setCustomNote] = useState("");
  const [checkIds, setCheckIds] = useState<string[]>([]);
  const [mediaIds, setMediaIds] = useState<string[]>([]);
  const [recipientName, setRecipientName] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [sendEmail, setSendEmail] = useState(false);
  const [sendSms, setSendSms] = useState(false);
  const [createdPath, setCreatedPath] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    api
      .shares(horseId)
      .then((body) => setShares(body.shares ?? []))
      .catch((reason) => setError(reproError(reason)));
  }, [api, horseId, open]);

  if (flags.ownerSharesV2) {
    return (
      <SharePanelV2
        stableId={stableId}
        horseId={horseId}
        horseName={horseName}
        clientName={clientName}
        checks={checks}
        media={media}
        pregnancy={pregnancy}
        foalingId={foalingId}
        open={open}
        onClose={onClose}
      />
    );
  }

  if (!open) return null;

  const toggle = (list: string[], id: string, set: (next: string[]) => void) => {
    set(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  };

  const create = async () => {
    setBusy(true);
    setError("");
    try {
      const body = await api.createShare({
        memberHorseId: horseId,
        reportType,
        title,
        customNote,
        includedCheckIds: checkIds,
        includedMediaIds: mediaIds,
        pregnancyId: pregnancy?.id ?? null,
        foalingRecordId: foalingId ?? null,
        recipientName,
        recipientEmail,
        recipientPhone,
        sendEmail,
        sendSms,
      });
      setCreatedPath(body.sharePath);
      setShares((current) => [body.share, ...current]);
      setNotice(
        `Share created.${body.emailSent ? " Email sent." : ""}${body.smsSent ? " Text sent." : ""}`,
      );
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

  return (
    <ReproSheet title="Share with client" label="Share update with client" onClose={onClose} wide>
      <div className="rp-form">
        <p className="rp-muted">The report stays private until you create a link. Recipients do not need a Stayblz account.</p>
        {error ? <p role="alert">{error}</p> : null}
        {notice ? <p role="status">{notice}</p> : null}
        <div className="rp-fields">
          <div className="rp-field">
            <label htmlFor="rp-share-type">Report type</label>
            <select id="rp-share-type" value={reportType} onChange={(e) => setReportType(e.target.value as ShareType)}>
              {Object.entries(SHARE_LABEL).map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </div>
          <div className="rp-field">
            <label htmlFor="rp-share-title">Title</label>
            <input id="rp-share-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="rp-field is-wide">
            <label htmlFor="rp-share-note">Barn note</label>
            <textarea id="rp-share-note" value={customNote} onChange={(e) => setCustomNote(e.target.value)} />
          </div>
          <div className="rp-field">
            <label htmlFor="rp-share-name">Recipient name</label>
            <input id="rp-share-name" value={recipientName} onChange={(e) => setRecipientName(e.target.value)} />
          </div>
          <div className="rp-field">
            <label htmlFor="rp-share-email">Recipient email</label>
            <input id="rp-share-email" type="email" value={recipientEmail} onChange={(e) => setRecipientEmail(e.target.value)} />
          </div>
          <div className="rp-field">
            <label htmlFor="rp-share-phone">Recipient phone</label>
            <input id="rp-share-phone" value={recipientPhone} onChange={(e) => setRecipientPhone(e.target.value)} />
          </div>
        </div>
        <fieldset>
          <legend>Mare checks to include</legend>
          {checks.length === 0 ? <p className="rp-muted">No checks yet.</p> : checks.map((check) => (
            <label key={check.id}>
              <input type="checkbox" checked={checkIds.includes(check.id)} onChange={() => toggle(checkIds, check.id, setCheckIds)} />{" "}
              {showWhen(check.checkedAt)} · {check.checkType}
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Ultrasound images to include</legend>
          {media.length === 0 ? <p className="rp-muted">No images on this mare yet.</p> : media.map((item) => (
            <label key={item.id}>
              <input type="checkbox" checked={mediaIds.includes(item.id)} onChange={() => toggle(mediaIds, item.id, setMediaIds)} />{" "}
              {showWhen(item.createdAt)}
            </label>
          ))}
        </fieldset>
        <label><input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} /> Send email</label>
        <label><input type="checkbox" checked={sendSms} onChange={(e) => setSendSms(e.target.checked)} /> Send text</label>
        <div className="rp-actions">
          <button type="button" className="rp-btn is-primary" disabled={busy} onClick={() => void create()}>Create share</button>
          <button type="button" className="rp-btn" onClick={onClose}>Close</button>
        </div>
        {createdPath ? (
          <p>
            Client link: <a href={createdPath}>{shareUrl(createdPath)}</a>{" "}
            <button type="button" className="rp-btn" onClick={() => void copy(createdPath)}>Copy link</button>
          </p>
        ) : null}
        <h3>Past shares</h3>
        <ul className="rp-list">
          {shares.map((share) => (
            <li key={share.id} className="rp-row">
              <div>
                <strong>{share.title || SHARE_LABEL[share.reportType]}</strong>
                <p className="rp-muted">{share.viewCount} view{share.viewCount === 1 ? "" : "s"} · {share.active ? "Active" : "Revoked"}</p>
              </div>
              <div className="rp-actions">
                {share.active ? <button type="button" className="rp-btn" onClick={() => void copy(share.sharePath)}>Copy</button> : null}
                {share.active ? (
                  <button
                    type="button"
                    className="rp-btn"
                    onClick={() =>
                      void api.revokeShare(share.id).then((body) => {
                        setShares((current) => current.map((item) => (item.id === share.id ? body.share : item)));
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
