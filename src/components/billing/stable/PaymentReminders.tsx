import { useState } from "react";
import { useConfirm } from "../../ui/Confirm";
import { useLoad } from "../useLoad";
import { useFeatures } from "../../../features/flags";
import { useStableBilling, type ReminderDraft, type ReminderSettings } from "./stableBillingApi";
import SmsNotice, { SmsPayLink, smsBlock } from "./SmsNotice";
import { invoiceMailError } from "./invoiceEmail";

const TONES = [
  { id: "friendly", label: "Friendly" },
  { id: "firm", label: "Firm" },
  { id: "final", label: "Final notice" },
] as const;

const CADENCE = [
  { day: -3, label: "3 days before" },
  { day: 0, label: "Due date" },
  { day: 7, label: "+7" },
  { day: 14, label: "+14" },
  { day: 30, label: "+30" },
];

export default function PaymentReminders() {
  const billing = useStableBilling();
  const confirm = useConfirm();
  const flags = useFeatures();
  const board = useLoad(() => billing.reminders(), [billing]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [needPay, setNeedPay] = useState(false);
  const [edits, setEdits] = useState<Record<string, ReminderDraft>>({});

  const data = board.data;
  const drafts = (data?.drafts ?? []).map((draft) => edits[draft.id] ?? draft);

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

  function patch(id: string, next: Partial<ReminderDraft>) {
    const current = drafts.find((draft) => draft.id === id);
    if (!current) return;
    setEdits((now) => ({ ...now, [id]: { ...current, ...next } }));
  }

  async function saveSettings(next: Partial<ReminderSettings>) {
    await run("settings", async () => {
      await billing.reminderSettings(next);
      await board.reload();
    });
  }

  if (board.error) {
    return (
      <section className="col-panel gx-glass" aria-labelledby="rem-h">
        <h2 id="rem-h">Payment reminders</h2>
        <p className="bl-error" role="alert">{board.error}</p>
        <button type="button" className="col-go" onClick={() => void board.reload()}>Try again</button>
      </section>
    );
  }
  if (!data) {
    return (
      <section className="col-panel gx-glass" aria-labelledby="rem-h">
        <h2 id="rem-h">Payment reminders</h2>
        <p className="bl-muted" role="status">Loading suggested reminders…</p>
      </section>
    );
  }

  return (
    <div className="col-wrap">
      <section className="col-panel gx-glass" aria-labelledby="rem-h">
        <p className="bl-kicker">REMINDERS</p>
        <h2 id="rem-h">Review before anything is sent</h2>
        <p>Stayblz can draft a polite reminder for each unpaid client. You edit the message, then confirm. Nothing goes out on its own.</p>
        <div className="col-tones" role="group" aria-label="Suggested reminders">
          <button
            type="button"
            className="col-toggle"
            aria-pressed={data.settings.enabled}
            disabled={busy === "settings"}
            onClick={() => void saveSettings({ enabled: !data.settings.enabled })}
          >
            {data.settings.enabled ? "Suggestions on" : "Suggestions off"}
          </button>
          <button
            type="button"
            className="col-go"
            disabled={!data.settings.enabled || busy === "generate"}
            onClick={() => void run("generate", async () => {
              await billing.reminderGenerate();
              setEdits({});
              await board.reload();
            })}
          >
            Suggest reminders
          </button>
        </div>
        <p className="bl-muted">Default tone and schedule apply to new suggestions. You can still change the tone on each draft. Quiet hours are {data.settings.quietStartHour}:00 to {data.settings.quietEndHour}:00 Mountain Time. The hourly check only drafts on the days you pick. Nothing is sent until you confirm.</p>
        <div className="col-tones" role="group" aria-label="Default tone">
          {TONES.map((item) => (
            <button key={item.id} type="button" aria-pressed={data.settings.defaultTone === item.id} disabled={busy === "settings"} onClick={() => void saveSettings({ defaultTone: item.id })}>
              {item.label}
            </button>
          ))}
        </div>
        <div className="col-tones" role="group" aria-label="Schedule">
          {CADENCE.map((item) => (
            <button
              key={item.day}
              type="button"
              className="col-toggle"
              aria-pressed={data.settings.cadenceDays.includes(item.day)}
              disabled={busy === "settings"}
              onClick={() => {
                const cadenceDays = data.settings.cadenceDays.includes(item.day)
                  ? data.settings.cadenceDays.filter((day) => day !== item.day)
                  : [...data.settings.cadenceDays, item.day].sort((a, b) => a - b);
                if (!cadenceDays.length) return;
                void saveSettings({ cadenceDays });
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {drafts.length === 0 ? (
        <section className="col-panel gx-glass">
          <p className="col-empty">{data.settings.enabled ? "No reminders waiting. Suggest reminders when you want a fresh set." : "Turn suggestions on to draft reminders for review."}</p>
        </section>
      ) : (
        drafts.map((draft) => (
          <section key={draft.id} className="col-panel gx-glass" aria-labelledby={`rem-${draft.id}`}>
            <h3 id={`rem-${draft.id}`}>{draft.clientName}</h3>
            <div className="col-tones" role="group" aria-label="Tone">
              {TONES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={draft.tone === item.id}
                  disabled={busy === `tone-${draft.id}`}
                  onClick={() => void run(`tone-${draft.id}`, async () => {
                    const saved = await billing.reminderUpdate(draft.id, { tone: item.id });
                    setEdits((now) => ({ ...now, [draft.id]: saved.draft }));
                  })}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <label className="col-field">
              Subject
              <input value={draft.subject} onChange={(event) => patch(draft.id, { subject: event.target.value })} />
            </label>
            <label className="col-field">
              Message
              <textarea value={draft.body} onChange={(event) => patch(draft.id, { body: event.target.value })} rows={6} />
            </label>
            <div className="col-tones" role="group" aria-label="How to send">
              <button type="button" aria-pressed={draft.channel === "email"} onClick={() => patch(draft.id, { channel: "email" })}>Email</button>
              {flags.sms ? <button type="button" aria-pressed={draft.channel === "sms"} onClick={() => patch(draft.id, { channel: "sms" })}>Text</button> : null}
              <button type="button" aria-pressed={draft.channel === "in_app"} onClick={() => patch(draft.id, { channel: "in_app" })}>In-app</button>
            </div>
            {draft.channel === "sms" ? <SmsNotice /> : null}
            <SmsPayLink show={needPay} />
            <div className="col-tones">
              <button
                type="button"
                className="col-go"
                disabled={!draft.body.trim() || busy === draft.id}
                onClick={() => void run(draft.id, async () => {
                  setNeedPay(false);
                  await billing.reminderUpdate(draft.id, { body: draft.body, subject: draft.subject, channel: draft.channel, tone: draft.tone });
                  const ok = await confirm({
                    title: `Send this reminder to ${draft.clientName}?`,
                    message: "This sends the message you reviewed. You can still cancel.",
                    confirmLabel: "Send",
                  });
                  if (!ok) return;
                  try {
                    const sent = await billing.reminderSend(draft.id);
                    setNotice(sent.deliveryNote || `Reminder sent to ${draft.clientName}.`);
                    setEdits((now) => {
                      const copy = { ...now };
                      delete copy[draft.id];
                      return copy;
                    });
                    await board.reload();
                  } catch (caught) {
                    if (smsBlock(caught)) setNeedPay(true);
                    throw caught;
                  }
                })}
              >
                Review and send
              </button>
              <button
                type="button"
                className="btn btn-quiet"
                disabled={busy === `dismiss-${draft.id}`}
                onClick={() => void run(`dismiss-${draft.id}`, async () => {
                  await billing.reminderDismiss(draft.id);
                  await board.reload();
                })}
              >
                Dismiss
              </button>
            </div>
          </section>
        ))
      )}
      {notice && <p role="status">{notice}</p>}
      {error && <p className="bl-error" role="alert">{error}</p>}
    </div>
  );
}
