import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useConfirm } from "../../ui/Confirm";
import { categoryLabel, dateText, invoiceStatusLabel, money, percent, type Invoice } from "../billingApi";
import { useLoad } from "../useLoad";
import ClientDialog from "./ClientDialog";
import { horsesOnClientPage, invoicesNeedLines } from "./invoiceClient";
import { useStableBilling } from "./stableBillingApi";
import { useFeatures } from "../../../features/flags";
import { ApiError } from "../../../api";
import SmsNotice, { SmsPayLink, smsBlock, smsNeedsNumber } from "./SmsNotice";
import { PaidFeatureRecord, usePaidFeature } from "../PaidFeature";

/**
 * One customer (an owner, partnership or breeder the stable bills): contact details, what they owe and have paid,
 * their horses and shares, every invoice, and charges still waiting to be billed — with quick actions.
 */
export default function ClientDetail({ id }: { id: string }) {
  const billing = useStableBilling();
  const flags = useFeatures();
  const texting = usePaidFeature("sms");
  const texts = useLoad(() => (flags.sms ? billing.clientSms(id) : Promise.resolve(null)), [billing, flags.sms, id]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [needPay, setNeedPay] = useState(false);
  const confirm = useConfirm();
  const navigate = useNavigate();
  const page = useLoad(() => billing.client(id), [billing, id]);
  const [invoiceLines, setInvoiceLines] = useState<Record<string, Invoice["lines"]>>({});
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const invoices = page.data?.invoices ?? [];
    if (!invoicesNeedLines(invoices)) return;
    let cancelled = false;
    void Promise.all(
      invoices
        .filter((invoice) => invoice.lines == null)
        .map((invoice) =>
          billing
            .invoice(invoice.id)
            .then((body) => [invoice.id, body.invoice.lines ?? []] as const)
            .catch(() => [invoice.id, [] as NonNullable<Invoice["lines"]>] as const),
        ),
    ).then((rows) => {
      if (cancelled) return;
      setInvoiceLines((current) => {
        const next = { ...current };
        for (const [invoiceId, lines] of rows) next[invoiceId] = lines;
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [billing, page.data]);

  if (page.error && !page.data)
    return (
      <section className="bl-card gx-glass" role="alert">
        <p className="bl-error">{page.error}</p>
        <div className="bl-actions">
          <Link className="btn btn-quiet" to="/workspace/billing/clients">
            All clients
          </Link>
          <button type="button" className="btn btn-primary" onClick={() => void page.reload()}>
            Try again
          </button>
        </div>
      </section>
    );
  if (!page.data) return <p className="bl-muted" role="status">Loading the client…</p>;
  const { client, horses, invoices, charges, totals } = page.data;
  const waiting = charges.reduce((n, c) => n + c.amount, 0);
  const issuedCount = invoices.filter((i) => i.status !== "draft" && i.status !== "void").length;
  const invoicesWithLines = invoices.map((invoice) => ({ ...invoice, lines: invoice.lines ?? invoiceLines[invoice.id] }));
  const clientHorses = horsesOnClientPage(horses, invoicesWithLines);

  return (
    <>
      <section className="bl-card gx-glass" aria-labelledby="sb-client-h">
        <div className="bl-card-head">
          <div>
            <span className="bl-kicker">CLIENT</span>
            <h2 id="sb-client-h">
              {client.name} {client.archived && <span className="bl-pill">Archived</span>}
            </h2>
          </div>
          <div className="bl-actions">
            <Link className="btn bl-glass-btn" to={`/workspace/billing/invoices/new?clientId=${client.id}`}>
              New invoice
            </Link>
            <button type="button" className="btn btn-quiet" onClick={() => setEditing(true)}>
              Edit
            </button>
          </div>
        </div>
        {notice && <p className="bl-ok" role="status">{notice}</p>}
        {error && <p className="bl-error" role="alert">{error}</p>}
        <p className="bl-muted">
          {[client.company, client.email, client.phone].filter(Boolean).join(" · ") || "No contact details yet."}
        </p>
        {client.notes && <p className="bl-memo">{client.notes}</p>}
      </section>
      {flags.sms && (
        <section className="bl-card gx-glass" aria-labelledby="sb-sms-h">
          <div className="bl-card-head">
            <h2 id="sb-sms-h">Text client {texts.data?.optedOut && <span className="bl-pill">Opted out</span>}</h2>
          </div>
          <SmsNotice />
          <PaidFeatureRecord feature={texting.feature} />
          {!client.phone && <p>Add a phone number before texting this client.</p>}
          {texts.data?.optedOut && <p>This client replied STOP to this barn's number. Texts stay off until they reply START.</p>}
          <button type="button" className="btn" onClick={() => void billing.emailSmsOptIn(client.id).then((saved) => setNotice(saved.emailed ? "Opt-in email sent." : "Opt-in link ready. Email is not connected, so copy the link from the client.")).catch((caught) => setError(caught instanceof Error ? caught.message : "The opt-in email could not be sent."))}>
            Email opt-in link
          </button>
          <SmsPayLink show={needPay} />
          <form
            className="bl-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!text.trim() || texts.data?.optedOut) return;
              setSending(true);
              setNeedPay(false);
              setError("");
              void texting.ensure().then((ok) => (ok ? billing.sendClientSms(client.id, text.trim()) : null))
                .then((sent) => {
                  if (!sent) return;
                  setText("");
                  setNotice("Text sent.");
                  void texts.reload();
                })
                .catch((caught) => {
                  if (smsNeedsNumber(caught)) {
                    navigate(`/workspace/billing/texting?returnTo=${encodeURIComponent(`/workspace/billing/clients/${id}`)}`);
                    return;
                  }
                  if (smsBlock(caught) || (caught instanceof ApiError && caught.code === "PAYMENT_METHOD_REQUIRED")) setNeedPay(true);
                  setError(caught instanceof Error ? caught.message : "The text could not be sent.");
                })
                .finally(() => setSending(false));
            }}
          >
            <label className="bl-field">
              <span>Message</span>
              <textarea value={text} onChange={(event) => setText(event.target.value)} rows={3} />
            </label>
            <button type="submit" className="btn btn-primary" disabled={sending || !client.phone || texts.data?.optedOut || !text.trim()}>
              {sending ? "Sending…" : "Send text"}
            </button>
          </form>
          {texts.data && texts.data.messages.length > 0 && (
            <ul className="bl-list">
              {texts.data.messages.map((row) => (
                <li key={row.id}>
                  <strong>{row.direction === "inbound" ? "Them" : "You"}</strong> {row.body}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="bl-stats" aria-label="Account">
        <div className={`bl-stat${totals.overdue ? " is-warn" : ""}`}>
          <span>Still owes</span>
          <strong>{money(totals.owed)}</strong>
          <small>{totals.overdue ? `${money(totals.overdue)} overdue` : "Nothing overdue"}</small>
        </div>
        <div className="bl-stat">
          <span>Paid so far</span>
          <strong>{money(totals.paid)}</strong>
          <small>{totals.lastPaidAt ? `Last paid ${dateText(totals.lastPaidAt)}` : "No payments yet"}</small>
        </div>
        <div className="bl-stat">
          <span>Billed so far</span>
          <strong>{money(totals.billed)}</strong>
          <small>
            {issuedCount} invoice{issuedCount === 1 ? "" : "s"}
          </small>
        </div>
        <div className="bl-stat">
          <span>Not billed yet</span>
          <strong>{money(waiting)}</strong>
          <small>
            {charges.length} charge{charges.length === 1 ? "" : "s"} waiting
          </small>
        </div>
      </section>

      <div className="bl-two">
        <section className="bl-card gx-glass" aria-labelledby="sb-client-inv-h">
          <div className="bl-card-head">
            <h2 id="sb-client-inv-h">Invoices</h2>
          </div>
          {invoices.length === 0 ? (
            <p className="bl-muted">No invoices yet.</p>
          ) : (
            <div className="bl-table-wrap">
              <table className="bl-table">
                <caption className="sr-only">Invoices for {client.name}</caption>
                <thead>
                  <tr>
                    <th scope="col">Invoice</th>
                    <th scope="col">Due</th>
                    <th scope="col" className="num">Total</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((i) => {
                    const s = invoiceStatusLabel(i);
                    return (
                      <tr key={i.id} className={s.text === "Overdue" ? "is-flag" : undefined}>
                        <td>
                          <Link to={`/workspace/billing/invoices/${i.id}`}>{i.number ?? "Draft"}</Link>
                          <small>{dateText(i.issuedAt ?? i.createdAt)}</small>
                        </td>
                        <td>{i.status === "open" ? dateText(i.dueOn) : ""}</td>
                        <td className="num">{money(i.total)}</td>
                        <td>
                          <span className={`bl-pill is-${s.tone}`}>{s.text}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <div className="bl-page">
          <section className="bl-card gx-glass" aria-labelledby="sb-client-horses-h">
            <h2 id="sb-client-horses-h">Horses</h2>
            {clientHorses.length === 0 ? (
              <p className="bl-muted">
                No horses for this client yet. Add a horse on <Link to="/inventory?new=1">Horses</Link>, then choose who pays on <Link to="/workspace/billing/clients">Clients</Link>.
              </p>
            ) : (
              <ul className="bl-list">
                {clientHorses.map((h) => (
                  <li key={h.horseId}>
                    <span className="bl-list-main">
                      <strong>{h.name}</strong>
                    </span>
                    <span className="bl-amount">{h.shareBps != null ? `${percent(h.shareBps)} share` : "Billed on an invoice"}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="bl-card gx-glass" aria-labelledby="sb-client-charges-h">
            <h2 id="sb-client-charges-h">Charges not billed yet</h2>
            {charges.length === 0 ? (
              <p className="bl-muted">No charges waiting for this client.</p>
            ) : (
              <ul className="bl-list">
                {charges.map((c) => (
                  <li key={c.id}>
                    <span className="bl-list-main">
                      <strong>{c.description}</strong>
                      <small>
                        {categoryLabel[c.category]} · {dateText(c.serviceOn)}
                      </small>
                    </span>
                    <span className="bl-amount">{money(c.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
            <Link className="btn btn-quiet" to="/workspace/billing/charges">
              Charges
            </Link>
          </section>
        </div>
      </div>
      {flags.sms && (
        <section className="bl-card gx-glass" aria-labelledby="sb-sms-h">
          <div className="bl-card-head">
            <h2 id="sb-sms-h">Text client {texts.data?.optedOut && <span className="bl-pill">Opted out</span>}</h2>
          </div>
          <SmsNotice />
          <PaidFeatureRecord feature={texting.feature} />
          {!client.phone && <p>Add a phone number before texting this client.</p>}
          {texts.data?.optedOut && <p>This client replied STOP to this barn's number. Texts stay off until they reply START.</p>}
          <SmsPayLink show={needPay} />
          <form
            className="bl-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!text.trim() || texts.data?.optedOut) return;
              void (async () => {
                const ok = await confirm({
                  title: `Send this text to ${client.name}?`,
                  message: "The text goes to their phone now.",
                  confirmLabel: "Send text",
                });
                if (!ok) return;
                setSending(true);
                setNeedPay(false);
                setError("");
                try {
                  if (!(await texting.ensure())) return;
                  await billing.sendClientSms(client.id, text.trim());
                  setText("");
                  setNotice("Text sent.");
                  void texts.reload();
                } catch (caught) {
                  if (smsBlock(caught) || (caught instanceof ApiError && caught.code === "PAYMENT_METHOD_REQUIRED")) setNeedPay(true);
                  setError(caught instanceof Error ? caught.message : "The text could not be sent.");
                } finally {
                  setSending(false);
                }
              })();
            }}
          >
            <label className="bl-field">
              <span>Message</span>
              <textarea value={text} onChange={(event) => setText(event.target.value)} rows={3} />
            </label>
            <button type="submit" className="btn btn-primary" disabled={sending || !client.phone || texts.data?.optedOut || !text.trim()}>
              {sending ? "Sending…" : "Send text"}
            </button>
          </form>
          {texts.data && texts.data.messages.length > 0 && (
            <ul className="bl-list">
              {texts.data.messages.map((row) => (
                <li key={row.id}>
                  <strong>{row.direction === "inbound" ? "Them" : "You"}</strong> {row.body}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <p className="bl-client-archive">
        <button
          type="button"
          className="bl-link"
          onClick={async () => {
            const ok = await confirm({
              title: client.archived ? `Bring back ${client.name}?` : `Archive ${client.name}?`,
              message: client.archived ? undefined : "They'll be hidden from lists and new bills. Their invoices and history stay.",
              confirmLabel: client.archived ? "Bring back" : "Archive",
            });
            if (!ok) return;
            try {
              await billing.archiveClient(client.id, !client.archived);
              if (client.archived) void page.reload();
              else navigate("/workspace/billing/clients");
            } catch (e) {
              setError(e instanceof Error ? e.message : "That didn't work.");
            }
          }}
        >
          {client.archived ? "Bring back" : "Archive"}
        </button>
      </p>
      {editing && (
        <ClientDialog
          client={client}
          onClose={() => setEditing(false)}
          onSaved={(c) => {
            setEditing(false);
            setNotice(`${c.name} saved.`);
            void page.reload();
          }}
        />
      )}
    </>
  );
}
