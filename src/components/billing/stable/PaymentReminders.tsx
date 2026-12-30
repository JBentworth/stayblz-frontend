import { useEffect, useRef, useState } from "react";
import Modal from "../../Modal";
import DialogHead from "../../ui/DialogHead";
import { useConfirm } from "../../ui/Confirm";
import { dateText, money } from "../billingApi";
import { useLoad } from "../useLoad";
import { useFeatures } from "../../../features/flags";
import { useStableBilling, type ReminderActivity, type ReminderDraft, type ReminderInvoiceRow, type ReminderRule, type ReminderSettings } from "./stableBillingApi";
import SmsNotice, { SmsPayLink, smsBlock } from "./SmsNotice";
import { invoiceMailError } from "./invoiceEmail";
import "./reminders.css";

const TONES = [
  { id: "friendly", label: "Friendly" },
  { id: "firm", label: "Firm" },
  { id: "final", label: "Final notice" },
] as const;

const DAY_CHOICES = [
  { day: -3, label: "3 days before due" },
  { day: 0, label: "On due date" },
  { day: 7, label: "7 days after" },
  { day: 14, label: "14 days after" },
  { day: 30, label: "30 days after" },
];

const MERGE_FIELDS = ["[Client name]", "[Amount]", "[Due date]", "[Pay link]"] as const;

function hourLabel(hour: number) {
  const suffix = hour >= 12 ? "PM" : "AM";
  return `${hour % 12 || 12}:00 ${suffix}`;
}

function dayLabel(day: number) {
  return DAY_CHOICES.find((item) => item.day === day)?.label ?? `${day} days`;
}

function plainDatesIn(text: string) {
  return text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, (iso) => dateText(iso));
}

function channelWord(channel: string) {
  if (channel === "sms") return "text";
  if (channel === "in_app") return "in-app";
  if (channel === "email") return "email";
  return channel;
}

function historyLine(item: ReminderActivity) {
  const channel = item.channel ? channelWord(item.channel) : "";
  const slot = item.ruleSlot && item.ruleSlot >= 1 && item.ruleSlot <= 3 ? `Reminder ${item.ruleSlot} of 3` : "Reminder";
  if (item.kind === "drafted") return channel ? `${slot} · drafted for ${channel}` : `${slot} · drafted`;
  if (item.kind === "sent") return channel ? `${slot} · sent by ${channel}` : `${slot} · sent`;
  if (item.kind === "viewed") return "Pay link viewed";
  if (item.kind === "dismissed" || item.kind === "skipped") return `${slot} · skipped`;
  return channel ? `${slot} · ${item.kind} · ${channel}` : `${slot} · ${item.kind}`;
}

function cloneSettings(settings: ReminderSettings): ReminderSettings {
  return { ...settings, rules: settings.rules.map((rule) => ({ ...rule })) };
}

export default function PaymentReminders() {
  const billing = useStableBilling();
  const confirm = useConfirm();
  const flags = useFeatures();
  const board = useLoad(() => billing.reminders(), [billing]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [needPay, setNeedPay] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftSettings, setDraftSettings] = useState<ReminderSettings | null>(null);
  const [preview, setPreview] = useState<ReminderDraft | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<ReminderInvoiceRow | null>(null);
  const [editing, setEditing] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);
  const messageRefs = useRef<Record<number, HTMLTextAreaElement | null>>({});

  const data = board.data;
  const invoices = data?.invoices ?? [];
  const openInvoices = invoices.filter((row) => !row.paid);

  useEffect(() => {
    if (settingsOpen && data && !draftSettings) setDraftSettings(cloneSettings(data.settings));
    if (!settingsOpen && draftSettings) setDraftSettings(null);
  }, [settingsOpen, data, draftSettings]);

  async function run(label: string, work: () => Promise<void>) {
    setBusy(label);
    setError("");
    try {
      await work();
    } catch (caught) {
      setError(invoiceMailError(caught, caught instanceof Error ? caught.message : "Payment reminders are unavailable right now."));
    } finally {
      setBusy("");
    }
  }

  function patchRule(slot: number, patch: Partial<ReminderRule>) {
    setDraftSettings((now) => now ? { ...now, rules: now.rules.map((rule) => rule.slot === slot ? { ...rule, ...patch } : rule) } : now);
  }

  function insertMerge(slot: number, token: string) {
    const field = messageRefs.current[slot];
    const rule = draftSettings?.rules.find((item) => item.slot === slot);
    if (!rule) return;
    const start = field?.selectionStart ?? rule.body.length;
    const end = field?.selectionEnd ?? rule.body.length;
    const next = `${rule.body.slice(0, start)}${token}${rule.body.slice(end)}`;
    patchRule(slot, { body: next });
    requestAnimationFrame(() => {
      const area = messageRefs.current[slot];
      if (!area) return;
      const cursor = start + token.length;
      area.focus();
      area.setSelectionRange(cursor, cursor);
    });
  }

  async function openInvoice(row: ReminderInvoiceRow) {
    await run(`open-${row.id}`, async () => {
      const made = await billing.reminderDraftInvoice(row.id);
      setPreview(made.draft);
      setPreviewInvoice(row);
      setEditing(false);
      setNeedPay(false);
    });
  }

  async function sendDraft(draft: ReminderDraft) {
    await billing.reminderUpdate(draft.id, { body: draft.body, subject: draft.subject, channel: draft.channel, tone: draft.tone });
    const ok = await confirm({
      title: `Send this reminder to ${draft.clientName}?`,
      message: "This sends the message you reviewed. You can still cancel.",
      confirmLabel: "Send",
    });
    if (!ok) return false;
    const sent = await billing.reminderSend(draft.id);
    setNotice(sent.deliveryNote || `Reminder sent to ${draft.clientName}.`);
    return true;
  }

  if (board.error) {
    return (
      <section className="rem-panel gx-glass" aria-labelledby="rem-h">
        <h2 id="rem-h">Payment reminders</h2>
        <p className="bl-error" role="alert">{board.error}</p>
        <button type="button" className="bl-glass-btn" onClick={() => void board.reload()}>Try again</button>
      </section>
    );
  }
  if (!data) {
    return (
      <section className="rem-panel gx-glass" aria-labelledby="rem-h">
        <h2 id="rem-h">Payment reminders</h2>
        <p className="bl-muted" role="status">Loading reminders…</p>
      </section>
    );
  }

  const channels = [
    { id: "email" as const, label: "Email", available: true },
    { id: "sms" as const, label: "Text", available: flags.sms === true },
    { id: "in_app" as const, label: "In-app", available: true },
  ];
  const automatic = data.settings.rules.some((rule) => rule.enabled && rule.sendMode === "automatic");
  const settings = draftSettings ?? data.settings;

  return (
    <div className="rem-wrap">
      <section className="rem-panel gx-glass" aria-labelledby="rem-h">
        <div className="rem-top">
          <div>
            <p className="bl-kicker">REMINDERS</p>
            <h2 id="rem-h">Invoices to remind</h2>
          </div>
          <button type="button" className="bl-glass-btn rem-gear" aria-label="Reminder settings" onClick={() => setSettingsOpen(true)}>
            Reminder settings
          </button>
        </div>
        <p className="rem-lead">
          {automatic
            ? "Stayblz drafts a reminder for each unpaid invoice. A rule set to Send automatically can send on its day. Every other reminder waits until you tap Send."
            : "Stayblz drafts a reminder for each unpaid invoice. Nothing is sent until you tap Send."}
        </p>
        {selected.length ? (
          <button type="button" className="btn btn-primary rem-bulk" onClick={() => setBatchOpen(true)}>
            Send reminder ({selected.length})
          </button>
        ) : null}

        {openInvoices.length === 0 ? (
          <p className="rem-empty"><strong>Everyone's paid up.</strong>New reminders show up here when an invoice is still open.</p>
        ) : (
          <ul className="rem-list">
            {openInvoices.map((row) => (
              <li key={row.id}>
                <label className="rem-check">
                  <input
                    type="checkbox"
                    checked={selected.includes(row.id)}
                    onChange={() => setSelected((now) => now.includes(row.id) ? now.filter((id) => id !== row.id) : [...now, row.id])}
                  />
                  <span className="sr-only">Select {row.clientName}</span>
                </label>
                <button type="button" className="rem-row" onClick={() => void openInvoice(row)}>
                  <span className="rem-row-main">
                    <strong>{row.clientName}</strong>
                    <span className="rem-row-amount">{money(row.amountCents)}</span>
                    <small>{row.number || "Invoice"}</small>
                  </span>
                  <span className={`rem-chip${row.chip.startsWith("Overdue") ? " is-overdue" : row.chip.startsWith("Due") || row.chip.startsWith("Viewed") ? " is-upcoming" : ""}`}>{row.chip}</span>
                </button>
                <button type="button" className="bl-glass-btn rem-send" disabled={busy === `open-${row.id}`} onClick={() => void openInvoice(row)}>
                  Send reminder
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {settingsOpen ? (
        <Modal label="Reminder settings" className="rem-sheet gx-layer" onClose={() => setSettingsOpen(false)}>
          <DialogHead title="Reminder settings" onClose={() => setSettingsOpen(false)} />
          <div className="rem-sheet-body">
            <div className="rem-settings-top">
              <button
                type="button"
                className="rem-switch"
                aria-pressed={settings.enabled}
                disabled={busy === "settings"}
                onClick={() => setDraftSettings({ ...settings, enabled: !settings.enabled })}
              >
                <span className="rem-switch-track" aria-hidden="true"><span className="rem-switch-knob" /></span>
                Draft reminders automatically
              </button>
              <button
                type="button"
                className="btn btn-quiet rem-draft-now"
                disabled={!settings.enabled || busy === "generate"}
                onClick={() => void run("generate", async () => {
                  await billing.reminderGenerate();
                  await board.reload();
                })}
              >
                Draft now
              </button>
            </div>
            {settings.rules.map((rule) => (
              <section key={rule.slot} className="rem-rule">
                <div className="rem-rule-head">
                  <h3>Reminder {rule.slot}</h3>
                  <button
                    type="button"
                    className="rem-switch rem-switch-icon"
                    aria-pressed={rule.enabled}
                    aria-label={`Reminder ${rule.slot} ${rule.enabled ? "on" : "off"}`}
                    disabled={busy === "settings"}
                    onClick={() => patchRule(rule.slot, { enabled: !rule.enabled })}
                  >
                    <span className="rem-switch-track" aria-hidden="true"><span className="rem-switch-knob" /></span>
                  </button>
                </div>
                <label className="rem-field">
                  When
                  <select
                    value={rule.offsetDays}
                    disabled={busy === "settings"}
                    onChange={(event) => patchRule(rule.slot, { offsetDays: Number(event.target.value) })}
                  >
                    {DAY_CHOICES.map((item) => <option key={item.day} value={item.day}>{item.label}</option>)}
                  </select>
                </label>
                <div className="rem-group">
                  <p className="rem-label">Tone</p>
                  <div className="rem-seg" role="radiogroup" aria-label={`Reminder ${rule.slot} tone`}>
                    {TONES.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        role="radio"
                        aria-checked={rule.tone === item.id}
                        className={rule.tone === item.id ? "is-on" : ""}
                        disabled={busy === "settings"}
                        onClick={() => patchRule(rule.slot, { tone: item.id })}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rem-group">
                  <p className="rem-label">Delivery</p>
                  <div className="rem-seg rem-seg-2" role="radiogroup" aria-label={`Reminder ${rule.slot} delivery`}>
                    <button type="button" role="radio" aria-checked={rule.sendMode === "review"} className={rule.sendMode === "review" ? "is-on" : ""} onClick={() => patchRule(rule.slot, { sendMode: "review" })}>
                      Draft for me to review
                    </button>
                    <button type="button" role="radio" aria-checked={rule.sendMode === "automatic"} className={rule.sendMode === "automatic" ? "is-on" : ""} onClick={() => patchRule(rule.slot, { sendMode: "automatic" })}>
                      Send automatically
                    </button>
                  </div>
                </div>
                <div className="rem-field">
                  <span>Message</span>
                  <div className="rem-merge" role="group" aria-label={`Reminder ${rule.slot} merge fields`}>
                    {MERGE_FIELDS.map((token) => (
                      <button key={token} type="button" className="rem-merge-chip" onClick={() => insertMerge(rule.slot, token)}>
                        {token}
                      </button>
                    ))}
                  </div>
                  <textarea
                    ref={(node) => { messageRefs.current[rule.slot] = node; }}
                    value={rule.body}
                    rows={3}
                    aria-label={`Reminder ${rule.slot} message`}
                    onChange={(event) => patchRule(rule.slot, { body: event.target.value })}
                  />
                </div>
                <p className="rem-note">{dayLabel(rule.offsetDays)}. Tap a merge field to add it to the message.</p>
              </section>
            ))}
            <p className="rem-note">Quiet hours are {hourLabel(settings.quietStartHour)} to {hourLabel(settings.quietEndHour)} Mountain Time. Stayblz does not draft or send during quiet hours.</p>
          </div>
          <div className="rem-sheet-foot">
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy === "settings"}
              onClick={() => void run("settings", async () => {
                await billing.reminderSettings(settings);
                await board.reload();
                setSettingsOpen(false);
              })}
            >
              Save
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setSettingsOpen(false)}>Cancel</button>
          </div>
        </Modal>
      ) : null}

      {preview ? (
        <Modal label={`Reminder for ${preview.clientName}`} className="rem-sheet gx-layer" onClose={() => setPreview(null)}>
          <DialogHead title={preview.clientName} kicker="Reminder" onClose={() => setPreview(null)} />
          <div className="rem-sheet-body">
            {previewInvoice ? (
              <p className="rem-preview-meta">
                <strong>{money(previewInvoice.amountCents)}</strong>
                <span className={`rem-chip${previewInvoice.chip.startsWith("Overdue") ? " is-overdue" : " is-upcoming"}`}>{previewInvoice.chip}</span>
              </p>
            ) : null}
            {editing ? (
              <label className="rem-field">
                Message
                <textarea value={preview.body} onChange={(event) => setPreview({ ...preview, body: event.target.value })} rows={7} />
              </label>
            ) : (
              <p className="rem-message">{plainDatesIn(preview.body)}</p>
            )}
            <button type="button" className="rem-edit" onClick={() => setEditing((value) => !value)}>{editing ? "Done editing" : "Edit"}</button>
            <div className="rem-seg" role="radiogroup" aria-label="How to send">
              {channels.map((channel) => (
                <button
                  key={channel.id}
                  type="button"
                  role="radio"
                  aria-checked={preview.channel === channel.id}
                  className={preview.channel === channel.id ? "is-on" : ""}
                  disabled={!channel.available}
                  onClick={() => setPreview({ ...preview, channel: channel.id })}
                >
                  {channel.label}
                  {!channel.available ? <small>Unavailable</small> : null}
                </button>
              ))}
            </div>
            {preview.channel === "sms" ? <SmsNotice /> : null}
            <SmsPayLink show={needPay} />
            <div className="rem-group">
              <p className="rem-label">Tone</p>
              <div className="rem-seg" role="radiogroup" aria-label="Tone">
                {TONES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={preview.tone === item.id}
                    className={preview.tone === item.id ? "is-on" : ""}
                    onClick={() => void run("tone", async () => {
                      const saved = await billing.reminderUpdate(preview.id, { tone: item.id });
                      setPreview(saved.draft);
                    })}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            {previewInvoice?.history.length ? (
              <ul className="rem-history">
                {previewInvoice.history.map((item) => (
                  <li key={item.id}>{historyLine(item)}</li>
                ))}
              </ul>
            ) : <p className="rem-note">No reminder activity on this invoice yet.</p>}
          </div>
          <div className="rem-sheet-foot">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!preview.body.trim() || busy === "send"}
              onClick={() => void run("send", async () => {
                try {
                  const sent = await sendDraft(preview);
                  if (!sent) return;
                  setPreview(null);
                  await board.reload();
                } catch (caught) {
                  if (smsBlock(caught)) setNeedPay(true);
                  throw caught;
                }
              })}
            >
              Send
            </button>
            <button
              type="button"
              className="btn btn-quiet rem-skip"
              onClick={() => void run("skip", async () => {
                await billing.reminderDismiss(preview.id);
                setPreview(null);
                await board.reload();
              })}
            >
              Skip
            </button>
          </div>
        </Modal>
      ) : null}

      {batchOpen ? (
        <Modal label="Send reminders" className="rem-sheet gx-layer" onClose={() => setBatchOpen(false)}>
          <DialogHead title="Send reminders" onClose={() => setBatchOpen(false)} />
          <div className="rem-sheet-body">
            <p className="rem-lead">{selected.length} invoice{selected.length === 1 ? "" : "s"} selected. Each message is drafted first. Nothing is sent until you confirm.</p>
          </div>
          <div className="rem-sheet-foot">
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy === "batch"}
              onClick={() => void run("batch", async () => {
                const ok = await confirm({
                  title: `Send ${selected.length} reminder${selected.length === 1 ? "" : "s"}?`,
                  message: "Stayblz drafts each message, then sends it. You can still cancel.",
                  confirmLabel: "Send",
                });
                if (!ok) return;
                for (const invoiceId of selected) {
                  const made = await billing.reminderDraftInvoice(invoiceId);
                  await billing.reminderSend(made.draft.id);
                }
                setSelected([]);
                setBatchOpen(false);
                setNotice("Reminders sent.");
                await board.reload();
              })}
            >
              Send
            </button>
            <button type="button" className="btn btn-quiet rem-skip" onClick={() => setBatchOpen(false)}>Skip</button>
          </div>
        </Modal>
      ) : null}

      {notice && <p role="status">{notice}</p>}
      {error && <p className="bl-error" role="alert">{error}</p>}
    </div>
  );
}
