import { useState } from "react";
import Modal from "../../Modal";
import DialogHead from "../../ui/DialogHead";
import { useConfirm } from "../../ui/Confirm";
import { money } from "../billingApi";
import { useLoad } from "../useLoad";
import { useFeatures } from "../../../features/flags";
import { useStableBilling, type ReminderDraft, type ReminderInvoiceRow, type ReminderSettings } from "./stableBillingApi";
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

function hourLabel(hour: number) {
  const suffix = hour >= 12 ? "PM" : "AM";
  return `${hour % 12 || 12}:00 ${suffix}`;
}

function dayLabel(day: number) {
  return DAY_CHOICES.find((item) => item.day === day)?.label ?? `${day} days`;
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
  const [preview, setPreview] = useState<ReminderDraft | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<ReminderInvoiceRow | null>(null);
  const [editing, setEditing] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);

  const data = board.data;
  const invoices = data?.invoices ?? [];
  const openInvoices = invoices.filter((row) => !row.paid);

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

  async function saveSettings(next: Partial<ReminderSettings>) {
    await run("settings", async () => {
      await billing.reminderSettings(next);
      await board.reload();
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
            <button
              type="button"
              className="rem-switch"
              aria-pressed={data.settings.enabled}
              disabled={busy === "settings"}
              onClick={() => void saveSettings({ enabled: !data.settings.enabled })}
            >
              <span className="rem-switch-track" aria-hidden="true"><span className="rem-switch-knob" /></span>
              Draft reminders automatically
            </button>
            <button
              type="button"
              className="bl-glass-btn"
              disabled={!data.settings.enabled || busy === "generate"}
              onClick={() => void run("generate", async () => {
                await billing.reminderGenerate();
                await board.reload();
              })}
            >
              Draft now
            </button>
            {data.settings.rules.map((rule) => (
              <fieldset key={rule.slot} className="rem-rule">
                <legend>Reminder {rule.slot}</legend>
                <button
                  type="button"
                  className="rem-switch"
                  aria-pressed={rule.enabled}
                  disabled={busy === "settings"}
                  onClick={() => void saveSettings({
                    rules: data.settings.rules.map((item) => item.slot === rule.slot ? { ...item, enabled: !item.enabled } : item),
                  })}
                >
                  <span className="rem-switch-track" aria-hidden="true"><span className="rem-switch-knob" /></span>
                  {rule.enabled ? "Rule on" : "Rule off"}
                </button>
                <label className="rem-field">
                  When
                  <select
                    value={rule.offsetDays}
                    disabled={busy === "settings"}
                    onChange={(event) => void saveSettings({
                      rules: data.settings.rules.map((item) => item.slot === rule.slot ? { ...item, offsetDays: Number(event.target.value) } : item),
                    })}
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
                        onClick={() => void saveSettings({
                          rules: data.settings.rules.map((entry) => entry.slot === rule.slot ? { ...entry, tone: item.id } : entry),
                        })}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rem-seg" role="radiogroup" aria-label={`Reminder ${rule.slot} sending`}>
                  <button type="button" role="radio" aria-checked={rule.sendMode === "review"} className={rule.sendMode === "review" ? "is-on" : ""} onClick={() => void saveSettings({ rules: data.settings.rules.map((item) => item.slot === rule.slot ? { ...item, sendMode: "review" } : item) })}>
                    Draft for me to review
                  </button>
                  <button type="button" role="radio" aria-checked={rule.sendMode === "automatic"} className={rule.sendMode === "automatic" ? "is-on" : ""} onClick={() => void saveSettings({ rules: data.settings.rules.map((item) => item.slot === rule.slot ? { ...item, sendMode: "automatic" } : item) })}>
                    Send automatically
                  </button>
                </div>
                <label className="rem-field">
                  Message
                  <textarea
                    defaultValue={rule.body}
                    rows={4}
                    onBlur={(event) => {
                      if (event.target.value.trim() === rule.body) return;
                      void saveSettings({
                        rules: data.settings.rules.map((item) => item.slot === rule.slot ? { ...item, body: event.target.value } : item),
                      });
                    }}
                  />
                </label>
                <p className="rem-note">Merge fields: [Client name], [Amount], [Due date], [Pay link]. {dayLabel(rule.offsetDays)}.</p>
              </fieldset>
            ))}
            <p className="rem-note">Quiet hours are {hourLabel(data.settings.quietStartHour)} to {hourLabel(data.settings.quietEndHour)} Mountain Time. Stayblz does not draft or send during quiet hours.</p>
          </div>
        </Modal>
      ) : null}

      {preview ? (
        <Modal label={`Reminder for ${preview.clientName}`} className="rem-sheet gx-layer" onClose={() => setPreview(null)}>
          <DialogHead title={preview.clientName} kicker={previewInvoice ? money(previewInvoice.amountCents) : "Reminder"} onClose={() => setPreview(null)} />
          <div className="rem-sheet-body">
            {previewInvoice ? <span className={`rem-chip${previewInvoice.chip.startsWith("Overdue") ? " is-overdue" : " is-upcoming"}`}>{previewInvoice.chip}</span> : null}
            {editing ? (
              <label className="rem-field">
                Message
                <textarea value={preview.body} onChange={(event) => setPreview({ ...preview, body: event.target.value })} rows={7} />
              </label>
            ) : (
              <p className="rem-message">{preview.body}</p>
            )}
            <button type="button" className="btn btn-quiet rem-edit" onClick={() => setEditing((value) => !value)}>{editing ? "Done editing" : "Edit"}</button>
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
              <ol className="rem-history">
                {previewInvoice.history.map((item) => (
                  <li key={item.id}>{item.kind}{item.channel ? ` · ${item.channel}` : ""}</li>
                ))}
              </ol>
            ) : <p className="rem-note">No reminder activity on this invoice yet.</p>}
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
              className="rem-skip"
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
            <button type="button" className="rem-skip" onClick={() => setBatchOpen(false)}>Skip</button>
          </div>
        </Modal>
      ) : null}

      {notice && <p role="status">{notice}</p>}
      {error && <p className="bl-error" role="alert">{error}</p>}
    </div>
  );
}
