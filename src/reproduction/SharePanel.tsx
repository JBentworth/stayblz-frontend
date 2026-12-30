import { useEffect, useMemo, useRef, useState } from "react";
import ReproSheet from "./ReproSheet";
import { useBarnClients } from "./BarnClientPicker";
import { useReproApi } from "./api";
import { reproError } from "./errors";
import { shareUrl, showWhen } from "./format";
import { SHARE_LABEL } from "./labels";
import {
  DEFAULT_SHARE_REPORT,
  MANUAL_SHARE_CLIENT,
  contactText,
  defaultShareChannel,
  displaySharePhone,
  mergeShareClients,
  preselectShareClient,
  shareActionLabel,
  shareConfirmation,
  shareContentBlock,
  shareSendBlock,
  type ShareChannel,
} from "./shareQuick";
import type { BarnClient } from "./service";
import type { Check, Media, Pregnancy, Share, ShareType } from "./types";
import "./share-panel.css";

export default function SharePanel({
  stableId,
  horseId,
  horseName,
  billingClientId,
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
  billingClientId?: string | null;
  clientName?: string | null;
  checks: Check[];
  media: Media[];
  pregnancy: Pregnancy | null;
  foalingId?: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const api = useReproApi(stableId);
  const barnClients = useBarnClients(stableId);
  const [reproClients, setReproClients] = useState<BarnClient[]>([]);
  const [shares, setShares] = useState<Share[]>([]);
  const [reportType, setReportType] = useState<ShareType>(DEFAULT_SHARE_REPORT);
  const [title, setTitle] = useState(`${horseName} update`);
  const [customNote, setCustomNote] = useState("");
  const [checkIds, setCheckIds] = useState<string[]>([]);
  const [mediaIds, setMediaIds] = useState<string[]>([]);
  const [pickedId, setPickedId] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [channel, setChannel] = useState<ShareChannel>("link");
  const [channelTouched, setChannelTouched] = useState(false);
  const [pickedTouched, setPickedTouched] = useState(false);
  const [createdPath, setCreatedPath] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(false);
  const [delivered, setDelivered] = useState(false);
  const noticeRef = useRef<HTMLParagraphElement | null>(null);
  const sendingRef = useRef(false);

  const clients = useMemo(() => mergeShareClients(barnClients, reproClients), [barnClients, reproClients]);
  const selected = clients.find((client) => client.id === pickedId) ?? null;
  const manual = pickedId === MANUAL_SHARE_CLIENT || (!clients.length && !selected);
  const phone = contactText(recipientPhone);
  const email = contactText(recipientEmail);
  const name = contactText(recipientName);
  const shownPhone = displaySharePhone(phone);
  const sendBlock = shareSendBlock(channel, phone, email);
  const contentBlock = shareContentBlock({ note: customNote, checkIds, mediaIds, reportType });
  const locked = created;

  useEffect(() => {
    if (!open) return;
    setReportType(DEFAULT_SHARE_REPORT);
    setTitle(`${horseName} update`);
    setCustomNote("");
    setCheckIds([]);
    setMediaIds([]);
    setPickedId("");
    setRecipientName(contactText(clientName));
    setRecipientEmail("");
    setRecipientPhone("");
    setChannel("link");
    setChannelTouched(false);
    setPickedTouched(false);
    setCreatedPath("");
    setNotice("");
    setError("");
    setBusy(false);
    setCreated(false);
    setDelivered(false);
    sendingRef.current = false;
  }, [open, horseId, horseName, clientName]);

  useEffect(() => {
    if (!open) return;
    api
      .shares(horseId)
      .then((body) => setShares(body.shares ?? []))
      .catch((reason) => setError(reproError(reason)));
    api
      .foalingClients()
      .then((body) => setReproClients(body.clients ?? []))
      .catch(() => setReproClients([]));
  }, [api, horseId, open]);

  useEffect(() => {
    if (!open || pickedTouched || created) return;
    const match = preselectShareClient(clients, billingClientId, clientName);
    if (match) {
      setPickedId(match.id);
      setRecipientName(match.name);
      setRecipientEmail(contactText(match.email));
      setRecipientPhone(contactText(match.phone));
      return;
    }
    if (!clients.length) {
      setPickedId(MANUAL_SHARE_CLIENT);
      setRecipientName(contactText(clientName));
    }
  }, [billingClientId, clientName, clients, created, open, pickedTouched]);

  useEffect(() => {
    if (!open || channelTouched || created) return;
    setChannel(defaultShareChannel(phone, email));
  }, [channelTouched, created, email, open, phone]);

  if (!open) return null;

  const toggle = (list: string[], id: string, set: (next: string[]) => void) => {
    set(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  };

  const pickClient = (id: string) => {
    setPickedTouched(true);
    setPickedId(id);
    setChannelTouched(false);
    if (id === MANUAL_SHARE_CLIENT || !id) {
      setRecipientName("");
      setRecipientEmail("");
      setRecipientPhone("");
      return;
    }
    const found = clients.find((client) => client.id === id);
    setRecipientName(found?.name ?? "");
    setRecipientEmail(contactText(found?.email));
    setRecipientPhone(contactText(found?.phone));
  };

  const create = async () => {
    if (sendingRef.current || created) return;
    const missing = shareContentBlock({ note: customNote, checkIds, mediaIds, reportType });
    if (missing) {
      setError(missing);
      return;
    }
    const block = shareSendBlock(channel, phone, email);
    if (block) {
      setError(block);
      return;
    }
    sendingRef.current = true;
    setBusy(true);
    setError("");
    try {
      const sendSms = channel === "sms";
      const sendEmail = channel === "email";
      const body = await api.createShare({
        memberHorseId: horseId,
        reportType,
        title: title.trim() || `${horseName} update`,
        customNote,
        includedCheckIds: checkIds,
        includedMediaIds: mediaIds,
        pregnancyId: pregnancy?.id ?? null,
        foalingRecordId: foalingId ?? null,
        billingClientId: selected?.id ?? null,
        recipientName: name,
        recipientEmail: email,
        recipientPhone: phone,
        sendEmail,
        sendSms,
      });
      const sentOk = channel === "link" || (sendSms && body.smsSent) || (sendEmail && body.emailSent);
      setCreatedPath(body.sharePath);
      setShares((current) => [body.share, ...current]);
      setCreated(true);
      setDelivered(sentOk);
      setNotice(
        shareConfirmation({
          name,
          phone,
          email,
          sendSms,
          sendEmail,
          smsSent: body.smsSent,
          emailSent: body.emailSent,
        }),
      );
      queueMicrotask(() => noticeRef.current?.scrollIntoView({ block: "nearest" }));
    } catch (reason) {
      sendingRef.current = false;
      setError(reproError(reason, "The update couldn't be sent."));
    } finally {
      setBusy(false);
    }
  };

  const copy = async (path: string) => {
    try {
      await navigator.clipboard.writeText(shareUrl(path));
      setNotice((current) => (created ? `${current} Link copied.` : "Link copied."));
    } catch {
      setNotice(shareUrl(path));
    }
  };

  return (
    <ReproSheet title="Share with client" label="Share update with client" onClose={onClose} wide>
      <div className="rp-form rp-share">
        <p className="rp-muted">Send a quick update from this mare. Recipients do not need a Stayblz account.</p>
        {error ? <p role="alert">{error}</p> : null}
        {notice ? <p ref={noticeRef} role="status">{notice}</p> : null}

        {clients.length ? (
          <div className="rp-field">
            <label htmlFor="rp-share-owner">Owner</label>
            <select id="rp-share-owner" value={pickedId} onChange={(e) => pickClient(e.target.value)} disabled={locked}>
              <option value="">Choose an owner</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>{client.name}</option>
              ))}
              <option value={MANUAL_SHARE_CLIENT}>Someone else</option>
            </select>
          </div>
        ) : null}

        {selected ? (
          <div className="rp-share-contact" aria-live="polite">
            <p><strong>{selected.name}</strong></p>
            <p>{shownPhone ? `Phone ${shownPhone}` : "No phone on file"}</p>
            <p>{email ? `Email ${email}` : "No email on file"}</p>
          </div>
        ) : null}

        {manual ? (
          <div className="rp-fields">
            <div className="rp-field">
              <label htmlFor="rp-share-name">Recipient name</label>
              <input id="rp-share-name" value={recipientName} onChange={(e) => setRecipientName(e.target.value)} disabled={locked} />
            </div>
            <div className="rp-field">
              <label htmlFor="rp-share-phone">Recipient phone</label>
              <input id="rp-share-phone" value={recipientPhone} onChange={(e) => { setRecipientPhone(e.target.value); setChannelTouched(false); }} disabled={locked} />
            </div>
            <div className="rp-field">
              <label htmlFor="rp-share-email">Recipient email</label>
              <input id="rp-share-email" type="email" value={recipientEmail} onChange={(e) => { setRecipientEmail(e.target.value); setChannelTouched(false); }} disabled={locked} />
            </div>
          </div>
        ) : null}

        <div className="rp-field is-wide">
          <label htmlFor="rp-share-note">Update</label>
          <textarea id="rp-share-note" value={customNote} onChange={(e) => setCustomNote(e.target.value)} disabled={locked} />
        </div>

        <div className="rp-share-toggle" role="group" aria-label="Send by">
          <button type="button" className={channel === "sms" ? "is-on" : ""} aria-pressed={channel === "sms"} disabled={locked} onClick={() => { setChannel("sms"); setChannelTouched(true); }}>
            Text
          </button>
          <button type="button" className={channel === "email" ? "is-on" : ""} aria-pressed={channel === "email"} disabled={locked} onClick={() => { setChannel("email"); setChannelTouched(true); }}>
            Email
          </button>
          <button type="button" className={channel === "link" ? "is-on" : ""} aria-pressed={channel === "link"} disabled={locked} onClick={() => { setChannel("link"); setChannelTouched(true); }}>
            Link only
          </button>
        </div>
        {channel === "link" ? <p className="rp-muted">This creates a client link and does not send a text or email.</p> : null}
        {sendBlock && channel !== "link" ? <p className="rp-muted">{sendBlock}</p> : null}
        {contentBlock ? <p className="rp-muted">{contentBlock}</p> : null}

        {checks.length ? (
          <fieldset>
            <legend>Mare checks to include</legend>
            {checks.map((check) => (
              <label key={check.id}>
                <input type="checkbox" checked={checkIds.includes(check.id)} disabled={locked} onChange={() => toggle(checkIds, check.id, setCheckIds)} />{" "}
                {showWhen(check.checkedAt)} · {check.checkType}
              </label>
            ))}
          </fieldset>
        ) : null}
        {media.length ? (
          <fieldset>
            <legend>Ultrasound images to include</legend>
            {media.map((item) => (
              <label key={item.id}>
                <input type="checkbox" checked={mediaIds.includes(item.id)} disabled={locked} onChange={() => toggle(mediaIds, item.id, setMediaIds)} />{" "}
                {showWhen(item.createdAt)}
              </label>
            ))}
          </fieldset>
        ) : null}

        <details className="rp-share-more">
          <summary>More options</summary>
          <div className="rp-fields">
            <div className="rp-field">
              <label htmlFor="rp-share-type">Report type</label>
              <select id="rp-share-type" value={reportType} onChange={(e) => setReportType(e.target.value as ShareType)} disabled={locked}>
                {Object.entries(SHARE_LABEL).map(([id, label]) => (
                  <option key={id} value={id}>{label}</option>
                ))}
              </select>
            </div>
            <div className="rp-field">
              <label htmlFor="rp-share-title">Title</label>
              <input id="rp-share-title" value={title} onChange={(e) => setTitle(e.target.value)} disabled={locked} />
            </div>
            {!manual ? (
              <>
                <div className="rp-field">
                  <label htmlFor="rp-share-name">Recipient name</label>
                  <input id="rp-share-name" value={recipientName} onChange={(e) => setRecipientName(e.target.value)} disabled={locked} />
                </div>
                <div className="rp-field">
                  <label htmlFor="rp-share-email">Recipient email</label>
                  <input id="rp-share-email" type="email" value={recipientEmail} onChange={(e) => { setRecipientEmail(e.target.value); setChannelTouched(false); }} disabled={locked} />
                </div>
                <div className="rp-field">
                  <label htmlFor="rp-share-phone">Recipient phone</label>
                  <input id="rp-share-phone" value={recipientPhone} onChange={(e) => { setRecipientPhone(e.target.value); setChannelTouched(false); }} disabled={locked} />
                </div>
              </>
            ) : null}
          </div>
        </details>

        <div className="rp-actions">
          <button
            type="button"
            className="rp-btn is-primary"
            disabled={busy || locked || Boolean(sendBlock) || Boolean(contentBlock)}
            onClick={() => void create()}
          >
            {shareActionLabel(channel, busy, created, delivered)}
          </button>
          <button type="button" className="rp-btn" onClick={onClose}>Close</button>
        </div>
        {createdPath ? (
          <div className="rp-share-link">
            <p>Client link: <a href={createdPath}>{shareUrl(createdPath)}</a></p>
            <button type="button" className="rp-btn" onClick={() => void copy(createdPath)}>Copy link</button>
          </div>
        ) : null}
        {shares.length ? (
          <>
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
          </>
        ) : null}
      </div>
    </ReproSheet>
  );
}
