import { useRef, useState } from "react";
import { ApiError } from "../../../api";
import { useConfirm } from "../../ui/Confirm";
import { runPaidAction } from "../PaymentMethodRequired";
import { PaidFeatureRecord, usePaidFeature } from "../PaidFeature";
import { money } from "../billingApi";
import { useLoad } from "../useLoad";
import { useFeatures } from "../../../features/flags";
import { useStableBilling, type CollectionChase, type CollectionSettings } from "./stableBillingApi";
import SmsNotice, { SmsPayLink, smsBlock } from "./SmsNotice";
import { invoiceMailError } from "./invoiceEmail";

const BUCKETS = [
  { id: "current", label: "Current" },
  { id: "d1_30", label: "1–30" },
  { id: "d31_60", label: "31–60" },
  { id: "d61_90", label: "61–90" },
  { id: "d90", label: "90+" },
] as const;

const TONES = [
  { id: "friendly", label: "Friendly reminder" },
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

const RISK = { on_time: "On time", slow: "Slow", at_risk: "At risk" };

function Toggle({ pressed, label, onClick }: { pressed: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" className="col-toggle" aria-pressed={pressed} onClick={onClick}>
      {label}
    </button>
  );
}

export default function Collections() {
  const billing = useStableBilling();
  const confirm = useConfirm();
  const flags = useFeatures();
  const board = useLoad(() => billing.collections(), [billing]);
  const [clientId, setClientId] = useState("");
  const [tone, setTone] = useState<(typeof TONES)[number]["id"]>("friendly");
  const [draft, setDraft] = useState("");
  const [subject, setSubject] = useState("");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [channel, setChannel] = useState<"email" | "sms">("email");
  const [needPay, setNeedPay] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [promiseOn, setPromiseOn] = useState("");
  const [promiseAmount, setPromiseAmount] = useState("");
  const [note, setNote] = useState("");
  const [taskOn, setTaskOn] = useState("");

  const paid = usePaidFeature("ai_collections");
  const texting = usePaidFeature("sms");
  const data = board.data;
  const selected = data?.chase.find((row) => row.clientId === clientId) ?? null;
  const settingsRef = useRef<CollectionSettings | null>(null);
  const settingsQueue = useRef(Promise.resolve());
  if (data?.settings) settingsRef.current = data.settings;

  async function run(label: string, work: () => Promise<void>) {
    setBusy(label);
    setError("");
    try {
      await work();
    } catch (caught) {
      setError(invoiceMailError(caught, caught instanceof Error ? caught.message : "Collections is unavailable right now."));
    } finally {
      setBusy("");
    }
  }

  async function draftFor(row: CollectionChase, nextTone = tone) {
    setClientId(row.clientId);
    setTone(nextTone);
    await run("draft", async () => {
      const result = await billing.collectionDraft({ clientId: row.clientId, tone: nextTone });
      setSubject(result.subject);
      setDraft(result.body);
      setNotice("");
    });
  }

  async function saveSettings(patch: Partial<CollectionSettings> & { emailConfirm?: true }) {
    const work = settingsQueue.current.then(async () => {
      const current = settingsRef.current ?? data?.settings;
      if (!current) return;
      const next = { ...current, ...patch };
      await run("settings", async () => {
        const turningOn = next.enabled && !current.enabled;
        if (turningOn) {
          if (!(await paid.ensure())) return;
          await runPaidAction(() => billing.collectionSettings(next));
        } else {
          await billing.collectionSettings(next);
        }
        settingsRef.current = next;
        await board.reload();
      });
    });
    settingsQueue.current = work.then(() => undefined, () => undefined);
    await work;
  }

  async function askAutomaticEmails() {
    const ok = await confirm({
      title: "Email clients automatically?",
      message: "Clients will be emailed automatically on the cadence you choose. Quiet hours still apply. This is a new opt-in: barns that already had Autopilot on do not email until you confirm.",
      confirmLabel: "Email clients automatically",
    });
    if (!ok) return;
    await saveSettings({ emailOptIn: true, emailConfirm: true });
  }

  if (board.error) {
    return (
      <section className="col-panel gx-glass" aria-labelledby="col-h">
        <h2 id="col-h">Collections</h2>
        <p className="bl-error" role="alert">{board.error}</p>
        <button type="button" className="col-go" onClick={() => void board.reload()}>Try again</button>
      </section>
    );
  }
  if (!data) {
    return (
      <section className="col-panel gx-glass" aria-labelledby="col-h">
        <h2 id="col-h">Collections</h2>
        <p className="bl-muted" role="status">Loading what you're owed…</p>
      </section>
    );
  }

  const settings = data.settings;
  return (
    <div className="col-wrap">
      <section className="col-summary gx-glass" aria-labelledby="col-h">
        <p className="bl-kicker">COLLECTIONS</p>
        <h2 id="col-h">{data.summary.sentence}</h2>
        <p className="col-trend">{data.trend}</p>
      </section>

      <section className="col-panel gx-glass" aria-label="Aging">
        <h3>Aging</h3>
        <div className="col-buckets">
          {BUCKETS.map((bucket) => (
            <div key={bucket.id} className="col-bucket">
              <span>{bucket.label}</span>
              <strong>{money(data.aging[bucket.id])}</strong>
            </div>
          ))}
        </div>
      </section>

      <section className="col-panel gx-glass" aria-labelledby="col-chase">
        <h3 id="col-chase">Who to chase today</h3>
        {data.chase.length === 0 ? (
          <p className="col-empty">Every open invoice is paid up. Nothing to chase today.</p>
        ) : (
          <ul className="col-list">
            {data.chase.map((row) => (
              <li key={row.clientId}>
                <div>
                  <strong>{row.clientName}</strong>
                  <span className={`col-risk is-${row.risk}`}>{RISK[row.risk]}</span>
                  <p>{row.reason} {money(row.balanceCents)} · {row.days === 0 ? "not past due" : `${row.days} days past due`}</p>
                  {(row.imported || row.held) && <p className="bl-muted">{row.held ? "Held" : "Imported"}. Autopilot skips this until you turn that on.</p>}
                </div>
                <button type="button" className="col-go" disabled={busy === "draft"} onClick={() => void draftFor(row)}>
                  Draft reminder
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {selected && (
        <section className="col-panel gx-glass" aria-labelledby="col-draft">
          <h3 id="col-draft">Review before sending</h3>
          <div className="col-tones" role="group" aria-label="Tone">
            {TONES.map((item) => (
              <button key={item.id} type="button" aria-pressed={tone === item.id} disabled={busy === "draft"} onClick={() => void draftFor(selected, item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          <label className="col-field">
            Subject
            <input value={subject} onChange={(event) => setSubject(event.target.value)} />
          </label>
          <label className="col-field">
            Message
            <textarea value={draft} onChange={(event) => setDraft(event.target.value)} rows={6} />
          </label>
          {flags.sms ? (
            <>
              <SmsNotice />
              <PaidFeatureRecord feature={texting.feature} />
              <div className="col-tones" role="group" aria-label="How to send">
                <button type="button" aria-pressed={channel === "email"} onClick={() => setChannel("email")}>Email</button>
                <button type="button" aria-pressed={channel === "sms"} onClick={() => setChannel("sms")}>Text</button>
              </div>
            </>
          ) : (
            <p className="bl-muted">This sends as email after you tap Send.</p>
          )}
          <SmsPayLink show={needPay} />
          <button
            type="button"
            className="col-go"
            disabled={!draft.trim() || busy === "send"}
            onClick={() => void run("send", async () => {
              setNeedPay(false);
              const sendChannel = flags.sms ? channel : "email";
              let address = "";
              try {
                const page = await billing.client(selected.clientId);
                address = sendChannel === "sms" ? (page.client.phone ?? "").trim() : (page.client.email ?? "").trim();
              } catch {
                address = "";
              }
              const ok = await confirm({
                title: sendChannel === "sms" ? `Text ${selected.clientName}?` : `Email ${selected.clientName}?`,
                message:
                  sendChannel === "sms"
                    ? address
                      ? `This sends a text to ${address}.`
                      : "This sends a text to the phone on file."
                    : address
                      ? `This emails ${address}.`
                      : "This emails the address on file.",
                confirmLabel: "Send",
              });
              if (!ok) return;
              try {
                if (sendChannel === "sms" && !(await texting.ensure())) return;
                const sent = await billing.collectionSend({ clientId: selected.clientId, body: draft, channel: sendChannel, confirm: true });
                if (sent.delivered === false || (sent.delivered !== true && sent.sent !== true)) {
                  throw new Error("That didn't go through. Try again.");
                }
                setNotice(
                  sendChannel === "sms"
                    ? sent.deliveryNote || `Text sent to ${selected.clientName}.`
                    : sent.delivered === true
                      ? sent.deliveryNote || `Reminder emailed to ${selected.clientName}.`
                      : sent.deliveryNote || `Reminder saved for ${selected.clientName}.`,
                );
                await board.reload();
              } catch (caught) {
                if (smsBlock(caught) || (caught instanceof ApiError && caught.code === "PAYMENT_METHOD_REQUIRED")) setNeedPay(true);
                throw caught;
              }
            })}
          >
            Send
          </button>
          {notice && <p role="status">{notice}</p>}
        </section>
      )}

      <section className="col-panel gx-glass" aria-labelledby="col-ask">
        <h3 id="col-ask">Ask about your receivables</h3>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!question.trim()) return;
            void run("ask", async () => {
              const result = await billing.collectionAsk({ question });
              setAnswer(result.answer);
            });
          }}
        >
          <label className="col-field">
            Question
            <input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Who is furthest past due?" />
          </label>
          <button type="submit" className="col-go" disabled={busy === "ask" || !question.trim()}>Ask</button>
        </form>
        {answer && <p className="col-answer" role="status">{answer}</p>}
      </section>

      {selected && (
        <section className="col-panel gx-glass" aria-labelledby="col-log">
          <h3 id="col-log">Promise, note, follow-up</h3>
          <form
            className="col-form"
            onSubmit={(event) => {
              event.preventDefault();
              const amountCents = Math.round(Number(promiseAmount) * 100);
              if (!promiseOn || !Number.isFinite(amountCents)) return;
              void run("promise", async () => {
                await billing.collectionPromise({ clientId: selected.clientId, on: promiseOn, amountCents, note });
                setNotice("Promise saved.");
                await board.reload();
              });
            }}
          >
            <label className="col-field">Promise date<input type="date" value={promiseOn} onChange={(event) => setPromiseOn(event.target.value)} /></label>
            <label className="col-field">Amount<input inputMode="decimal" value={promiseAmount} onChange={(event) => setPromiseAmount(event.target.value)} placeholder="250.00" /></label>
            <label className="col-field">Note<textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} /></label>
            <button type="submit" className="btn btn-quiet">Save promise</button>
            <button
              type="button"
              className="btn btn-quiet"
              disabled={!note.trim() || busy === "note"}
              onClick={() => {
                if (!note.trim()) return;
                void run("note", async () => {
                  await billing.collectionNote({ clientId: selected.clientId, body: note });
                  setNotice("Note saved.");
                  await board.reload();
                });
              }}
            >
              Save note
            </button>
          </form>
          <form
            className="col-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!taskOn || !note.trim()) return;
              void run("task", async () => {
                await billing.collectionTask({ clientId: selected.clientId, on: taskOn, body: note });
                setNotice("Follow-up saved.");
                await board.reload();
              });
            }}
          >
            <label className="col-field">Follow-up date<input type="date" value={taskOn} onChange={(event) => setTaskOn(event.target.value)} /></label>
            <button type="submit" className="btn btn-quiet">Set follow-up</button>
          </form>
        </section>
      )}

      <section className="col-panel gx-glass" aria-labelledby="col-time">
        <h3 id="col-time">Activity</h3>
        {data.activity.length === 0 ? (
          <p className="col-empty">No reminders, promises, or notes yet. A sent reminder shows up here.</p>
        ) : (
          <ul className="col-activity">
            {data.activity.map((item) => (
              <li key={item.id}>
                <strong>{item.kind}</strong>
                <span>{item.detail || item.on || ""}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="col-panel gx-glass" aria-labelledby="col-auto">
        <h3 id="col-auto">Autopilot</h3>
        <PaidFeatureRecord feature={paid.feature} />
        <p>Off until you turn it on. You still review each draft above. Quiet hours are {settings.quietStartHour}:00 to {settings.quietEndHour}:00.</p>
        {settings.emailOptInReady === true ? (
          settings.emailOptIn ? (
            <p>Clients will be emailed automatically on the cadence. Quiet hours still apply.</p>
          ) : (
            <p>
              Autopilot does not email clients until you opt in.{" "}
              {settings.enabled ? "This barn already had Autopilot on from before automatic emails. " : ""}
              <button type="button" className="btn btn-quiet" onClick={() => void askAutomaticEmails()}>
                Email clients automatically
              </button>
            </p>
          )
        ) : (
          <p>Autopilot records reminders. It does not email clients.</p>
        )}
        {settings.emailOptIn ? (
          <button type="button" className="btn btn-quiet" onClick={() => void saveSettings({ emailOptIn: false })}>
            Stop automatic emails
          </button>
        ) : null}
        <div className="col-tones" role="group" aria-label="Autopilot">
          <Toggle pressed={settings.enabled} label={settings.enabled ? "Autopilot on" : "Autopilot off"} onClick={() => void saveSettings({ enabled: !(settingsRef.current ?? settings).enabled })} />
          <Toggle pressed={settings.includeImported} label="Include imported" onClick={() => void saveSettings({ includeImported: !(settingsRef.current ?? settings).includeImported })} />
          <Toggle pressed={settings.includeHeld} label="Include held" onClick={() => void saveSettings({ includeHeld: !(settingsRef.current ?? settings).includeHeld })} />
        </div>
        <div className="col-tones" role="group" aria-label="Cadence">
          {CADENCE.map((item) => (
            <Toggle
              key={item.day}
              pressed={settings.cadenceDays.includes(item.day)}
              label={item.label}
              onClick={() => {
                const current = settingsRef.current ?? settings;
                const cadenceDays = current.cadenceDays.includes(item.day)
                  ? current.cadenceDays.filter((day) => day !== item.day)
                  : [...current.cadenceDays, item.day].sort((a, b) => a - b);
                void saveSettings({ cadenceDays });
              }}
            />
          ))}
        </div>
      </section>
      {error && <p className="bl-error" role="alert">{error}</p>}
    </div>
  );
}
