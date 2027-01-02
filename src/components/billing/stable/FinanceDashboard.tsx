import { useEffect, useState } from "react";
import { afterShellIdle } from "../../../shellIdle";
import { Link } from "react-router-dom";
import { dateText, money, type Invoice, type Payment } from "../billingApi";
import { api } from "../../../api";
import { useFeatures } from "../../../features/flags";
import PaymentsNotice from "./PaymentsNotice";
import { useStableBilling, type Client, type StableOverviewData } from "./stableBillingApi";
import { followUpHref, followUpRows, isBrandNewBarn, needsFirstInvoice } from "./barnOfficeHome";
import { bounds, dayOf, inSpan, isoDate, monthKeys, priorBounds, utahToday, type PeriodId } from "./financeMath";
import { collectedInclFeeLabel, paymentNetCents, sumCardFees, sumCharged, sumNetPaid } from "./collectedTotals";
import { billingPaymentsVisitKey, peekVisit, rememberVisit } from "../../../visitCache";
import "./finance.css";

const PERIODS: { id: PeriodId; label: string }[] = [
  { id: "30", label: "30 days" },
  { id: "90", label: "90 days" },
  { id: "ytd", label: "Year to date" },
  { id: "all", label: "All time" },
];

type BankAccount = {
  id: string;
  item_id: string;
  name: string;
  mask: string;
  current_cents: number | null;
};
type BankItem = { id: string; institution_name: string; last_synced_at: string | null };
type BankTxn = { amountCents: number; bookedOn: string; removed?: boolean; pending?: boolean; personal?: boolean; excluded?: boolean };
type MonthBar = { month: string; income: number; expense: number | null };

export default function FinanceDashboard({ data }: { data: StableOverviewData }) {
  const billing = useStableBilling();
  const flags = useFeatures();
  const bankOn = flags.bankLink;
  const [period, setPeriod] = useState<PeriodId>("30");
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const paymentsKey = billingPaymentsVisitKey(billing.stableId);
  const [payments, setPayments] = useState<Payment[] | null>(() => peekVisit<Payment[]>(paymentsKey) ?? null);
  const [clients, setClients] = useState<Client[] | null>(null);
  const [accounts, setAccounts] = useState<BankAccount[] | null>(null);
  const [items, setItems] = useState<BankItem[]>([]);
  const [bankTxns, setBankTxns] = useState<BankTxn[] | null>(null);
  const [listError, setListError] = useState("");

  useEffect(() => {
    let gone = false;
    setListError("");
    Promise.all([
      billing.invoices().then((r) => r.invoices),
      billing.payments().then((r) => r.payments),
      billing.clients().then((r) => r.clients),
    ]).then(([nextInvoices, nextPayments, nextClients]) => {
      if (gone) return;
      setInvoices(nextInvoices);
      setPayments(nextPayments);
      rememberVisit(paymentsKey, nextPayments);
      setClients(nextClients);
    }).catch(() => {
      if (!gone) setListError("Invoices and payments couldn't be loaded. The totals above still use the billing summary.");
    });
    return () => { gone = true; };
  }, [billing.stableId, paymentsKey]);

  useEffect(() => {
    if (!bankOn) {
      setAccounts([]);
      setBankTxns([]);
      return;
    }
    let gone = false;
    const today = isoDate(utahToday());
    const stopIdle = afterShellIdle(() => {
      fetchBank(billing.stableId).then((bank) => {
        if (gone || !bank) return;
        setAccounts(bank.accounts);
        setItems(bank.items);
        setBankTxns(bank.transactions.filter((row) => !row.removed && !row.pending && !row.personal && !row.excluded && row.bookedOn <= today));
      }).catch(() => {
        if (!gone) {
          setAccounts([]);
          setBankTxns([]);
        }
      });
    }, 600);
    return () => {
      gone = true;
      stopIdle();
    };
  }, [bankOn, billing.stableId]);

  const today = isoDate(utahToday());
  const span = bounds(period, utahToday());
  const prior = priorBounds(period, utahToday());
  const paidNow = sumNetPaid(payments, span.from, span.to, dayOf, inSpan);
  const paidBefore = prior && payments ? sumNetPaid(payments, prior.from, prior.to, dayOf, inSpan) : null;
  const cardFeesNow = sumCardFees(payments, span.from, span.to, dayOf, inSpan);
  const chargedNow = sumCharged(payments, span.from, span.to, dayOf, inSpan);
  const bankNow = bankTxns ? cashFlow(bankTxns, span.from, span.to) : null;
  const bankBefore = prior && bankTxns ? cashFlow(bankTxns, prior.from, prior.to) : null;
  const income = bankNow && bankNow.seen ? bankNow.inflow : paidNow;
  const expense = bankNow && bankNow.seen ? bankNow.outflow : null;
  const net = expense == null ? null : income - expense;
  const priorNet = bankBefore && bankBefore.seen ? bankBefore.inflow - bankBefore.outflow : null;
  const margin = net != null && income > 0 ? Math.round((net / income) * 1000) / 10 : null;
  const openTotal = data.invoices?.openTotal ?? 0;
  const overdueTotal = data.invoices?.overdueTotal ?? 0;
  const overdueCount = data.invoices?.overdue ?? 0;
  const draftCount = data.invoices?.drafts ?? 0;
  const paidCount = (invoices ?? []).filter((row) => row.status === "paid" && inSpan(dayOf(row.paidAt || row.issuedAt || row.createdAt), span.from, span.to)).length;
  const cash = (accounts ?? []).reduce((n, row) => n + (row.current_cents ?? 0), 0);
  const linked = (accounts ?? []).length > 0;
  const followUps = followUpRows(invoices ?? [], clients ?? [], today);
  const brandNew = isBrandNewBarn(data, invoices, clients);
  const firstInvoice = needsFirstInvoice(data, invoices);
  const chart = chartMonths(span.from, span.to, payments ?? [], bankTxns, today);
  const next = nextStep({ overdueCount, overdueTotal, draftCount, followUps, openTotal });

  if (brandNew) {
    return (
      <div className="fd">
        <section className="fd-start gx-glass" aria-labelledby="fd-start-h">
          <h2 id="fd-start-h">Add your first client</h2>
          <p>Start with the person you bill. After that you can make an invoice and send it.</p>
          <div className="fd-actions">
            <Link className="btn btn-primary" to="/workspace/billing/clients">Add a client</Link>
            {flags.quickbooksImport ? <Link className="btn btn-quiet" to="/workspace/billing/import">Move invoices over</Link> : null}
          </div>
        </section>
        <PaymentsNotice merchant={data.merchant} role={data.role} />
        {flags.barnAssistant ? (
          <div className="anna-help">
            <button type="button" className="btn btn-quiet anna-open" onClick={() => window.dispatchEvent(new CustomEvent("stayblz-ask-anna", { detail: "" }))}>
              Ask Anna
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  if (firstInvoice) {
    return (
      <div className="fd">
        <section className="fd-start gx-glass" aria-labelledby="fd-start-h">
          <h2 id="fd-start-h">Make the first invoice</h2>
          <p>Your clients are on file. Send the first bill so this page can show who owes you.</p>
          <div className="fd-actions">
            <Link className="btn btn-primary" to="/workspace/billing/invoices/new">New invoice</Link>
            <Link className="btn btn-quiet" to="/workspace/billing/charges">Add charges</Link>
          </div>
        </section>
        <PaymentsNotice merchant={data.merchant} role={data.role} />
        {flags.barnAssistant ? (
          <div className="anna-help">
            <button type="button" className="btn btn-quiet anna-open" onClick={() => window.dispatchEvent(new CustomEvent("stayblz-ask-anna", { detail: "" }))}>
              Ask Anna
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="fd">
      <section className="fd-owed gx-glass" aria-labelledby="fd-owed-h">
        <p className="fd-kicker" id="fd-owed-h">{overdueCount ? "Overdue" : "Still owed"}</p>
        <strong>{money(overdueCount ? overdueTotal : openTotal)}</strong>
        <p>
          {overdueCount
            ? `${overdueCount} overdue invoice${overdueCount === 1 ? "" : "s"} · ${money(openTotal)} still open`
            : openTotal
              ? `${data.invoices?.open ?? 0} open invoice${(data.invoices?.open ?? 0) === 1 ? "" : "s"}`
              : "Nobody owes you right now"}
        </p>
        <div className="fd-actions">
          <Link className="btn btn-primary" to={overdueCount ? "/workspace/billing/invoices?status=overdue" : "/workspace/billing/invoices?status=open"}>
            {overdueCount ? "See overdue invoices" : "See open invoices"}
          </Link>
          {draftCount ? (
            <Link className="btn btn-quiet" to="/workspace/billing/invoices?status=draft">
              {draftCount} draft{draftCount === 1 ? "" : "s"} not sent
            </Link>
          ) : null}
        </div>
      </section>

      <section className="fd-card gx-glass" aria-labelledby="fd-who">
        <div className="fd-card-head">
          <h2 id="fd-who">Who owes you</h2>
          <Link to="/workspace/billing/invoices?status=overdue">Oldest first</Link>
        </div>
        {invoices == null && !listError ? <p role="status">Loading who owes you…</p> : null}
        {invoices && followUps.length === 0 ? (
          <p>{openTotal ? "Open invoices are listed under Still due." : "No open balances. Everyone is paid up."}</p>
        ) : null}
        {followUps.length > 0 ? (
          <ul className="fd-clients">
            {followUps.map((row) => (
              <li key={row.id}>
                <Link to={followUpHref(row)}>
                  <strong>{row.name}</strong>
                  <span className="fd-meta">
                    <span>{row.overdue ? `Overdue ${money(row.overdue)}` : `Open ${money(row.open)}`}</span>
                    <span>{row.days ? `${row.days} day${row.days === 1 ? "" : "s"} late` : "Not overdue yet"}</span>
                    <span>{row.invoices} invoice{row.invoices === 1 ? "" : "s"}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {next ? (
        <section className="fd-next gx-glass" aria-labelledby="fd-next-h">
          <h2 id="fd-next-h">Do this next</h2>
          <p>{next.text}</p>
          <Link className="btn btn-primary" to={next.to}>{next.label}</Link>
        </section>
      ) : null}

      {draftCount ? (
        <section className="fd-card gx-glass" aria-labelledby="fd-drafts-h">
          <div className="fd-card-head">
            <h2 id="fd-drafts-h">Drafts waiting to go out</h2>
            <Link to="/workspace/billing/invoices?status=draft">See drafts</Link>
          </div>
          <p>{draftCount} draft invoice{draftCount === 1 ? " is" : "s are"} saved and not sent yet.</p>
        </section>
      ) : null}

      <PaymentsNotice merchant={data.merchant} role={data.role} />
      {listError ? <p className="bl-error" role="alert">{listError}</p> : null}

      <section className="fd-kpis" aria-label="Money at a glance">
        <Link className="fd-kpi gx-glass" to="/workspace/billing/invoices?status=overdue">
          <h2>Overdue</h2>
          <strong>{money(overdueTotal)}</strong>
          <p className={overdueCount ? "is-late" : ""}>{overdueCount ? `${overdueCount} invoice${overdueCount === 1 ? "" : "s"}` : "Nothing overdue"}</p>
        </Link>
        <Link className="fd-kpi gx-glass" to="/workspace/billing/invoices?status=open">
          <h2>Still due</h2>
          <strong>{money(openTotal)}</strong>
          <p>{data.invoices?.open ?? 0} open invoice{(data.invoices?.open ?? 0) === 1 ? "" : "s"}</p>
        </Link>
        <Link className="fd-kpi gx-glass" to="/workspace/billing/invoices?status=draft">
          <h2>Drafts</h2>
          <strong>{draftCount}</strong>
          <p>{draftCount ? "Not sent yet" : "No drafts waiting"}</p>
        </Link>
        <Link className="fd-kpi gx-glass" to="/workspace/billing/invoices?status=paid">
          <h2>Net to barn</h2>
          <strong>{money(paidNow)}</strong>
          <p>{paidCount} paid invoice{paidCount === 1 ? "" : "s"} in this period</p>
          {cardFeesNow > 0 ? <p>{collectedInclFeeLabel(cardFeesNow, money)} · {money(chargedNow)}</p> : null}
          {paidBefore != null ? <p>{deltaText(paidNow - paidBefore)} vs the previous period</p> : null}
        </Link>
      </section>

      <div className="fd-actions">
        <Link className="btn btn-primary" to="/workspace/billing/invoices/new">New invoice</Link>
        <Link className="btn btn-quiet" to="/workspace/billing/invoices?status=open">Record payment</Link>
        <Link className="btn btn-quiet" to="/workspace/billing/clients">Add client</Link>
        {bankOn ? <Link className="btn btn-quiet" to="/workspace/billing/bank">Expenses & profit</Link> : null}
      </div>

      <details className="fd-card gx-glass fd-more">
        <summary>Money in, profit, and bank</summary>
        <div className="fd-periods" role="group" aria-label="Period">
          {PERIODS.map((choice) => (
            <button key={choice.id} type="button" aria-pressed={period === choice.id} onClick={() => setPeriod(choice.id)}>{choice.label}</button>
          ))}
        </div>
        <section className="fd-kpis" aria-label="Profit and cash">
          <article className="fd-kpi gx-glass">
            <h2>Bank & cash</h2>
            {linked ? <strong>{money(cash)}</strong> : data.balance && data.balance.available > 0 ? <strong>{money(data.balance.available)}</strong> : <strong>—</strong>}
            <p>{linked ? "Across linked accounts" : data.balance && data.balance.available > 0 ? "Ready to pay out" : "No bank linked yet"}</p>
            {!linked ? (
              bankOn ? (
                <Link to="/workspace/billing/bank">Track expenses</Link>
              ) : null
            ) : null}
          </article>
          <article className="fd-kpi gx-glass">
            <h2>Net profit</h2>
            <strong>{net == null ? "—" : money(net)}</strong>
            <p>{expense == null ? (bankOn ? "Expenses aren't on file yet. Open Expenses & profit if you want to track them." : "Profit needs expenses from optional bookkeeping.") : margin == null ? "No income in this period." : `${margin}% margin`}</p>
            {net != null && priorNet != null ? <p>{deltaText(net - priorNet)} vs the previous period</p> : null}
          </article>
        </section>
        <section aria-labelledby="fd-pl">
          <h2 id="fd-pl">Profit & loss</h2>
          {chart.length === 0 ? (
            <p>{bankOn ? "No invoices or bank activity in this period yet." : "No payments in this period yet."}</p>
          ) : (
            <>
              <p className="fd-legend"><i className="is-in" /> Income <i className="is-out" /> Expenses <i className="is-net" /> Net</p>
              <Chart months={chart} />
            </>
          )}
        </section>
        <section aria-labelledby="fd-bank">
          <div className="fd-card-head">
            <h2 id="fd-bank">Bank accounts & cash flow</h2>
            {bankOn && linked ? <Link to="/workspace/billing/bank">Expenses & profit</Link> : null}
          </div>
          {!bankOn || !linked ? (
            <p>{bankOn
              ? "Optional bookkeeping can bring cash balances and expenses into this profit view. Stayblz only reads balances and transactions. Sending money to the bank is on Payouts."
              : "Optional expense tracking isn't on for this barn yet. Card, bank-transfer, and recorded cash or cheque payments still show in Net to barn. Sending money to the bank is on Payouts."}</p>
          ) : (
            <>
              {bankNow ? <p>In {money(bankNow.inflow)} · Out {money(bankNow.outflow)} this period</p> : null}
              <ul className="fd-banks">
                {(accounts ?? []).map((account) => {
                  const item = items.find((row) => row.id === account.item_id);
                  return (
                    <li key={account.id}>
                      <strong>{item?.institution_name || "Bank"}</strong>
                      <span>{account.name || "Account"}</span>
                      <span>{account.mask ? `••••${account.mask}` : "No mask"}</span>
                      <span>{account.current_cents == null ? "Balance not published" : money(account.current_cents)}</span>
                      <span>{item?.last_synced_at ? `Synced ${dateText(item.last_synced_at)}` : "Not synced yet"}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      </details>
      {flags.barnAssistant ? (
        <div className="anna-help">
          <button type="button" className="btn btn-quiet anna-open" onClick={() => window.dispatchEvent(new CustomEvent("stayblz-ask-anna", { detail: "" }))}>
            Ask Anna
          </button>
        </div>
      ) : null}
    </div>
  );
}

function nextStep({
  overdueCount,
  overdueTotal,
  draftCount,
  followUps,
  openTotal,
}: {
  overdueCount: number;
  overdueTotal: number;
  draftCount: number;
  followUps: ReturnType<typeof followUpRows>;
  openTotal: number;
}) {
  const oldest = followUps.find((row) => row.overdue > 0) ?? followUps[0];
  if (oldest && oldest.overdue > 0) {
    return {
      text: `${oldest.name} has owed ${money(oldest.overdue)} for ${oldest.days} day${oldest.days === 1 ? "" : "s"}. Follow up with them first.`,
      to: followUpHref(oldest),
      label: `Open ${oldest.name}`,
    };
  }
  if (draftCount) {
    return {
      text: `${draftCount} draft${draftCount === 1 ? "" : "s"} ${draftCount === 1 ? "is" : "are"} waiting to go out.`,
      to: "/workspace/billing/invoices?status=draft",
      label: "See drafts",
    };
  }
  if (openTotal) {
    return {
      text: `${money(openTotal)} is still due. Record a payment when the money comes in.`,
      to: "/workspace/billing/invoices?status=open",
      label: "See open invoices",
    };
  }
  if (overdueCount) {
    return {
      text: `${money(overdueTotal)} is overdue.`,
      to: "/workspace/billing/invoices?status=overdue",
      label: "See overdue invoices",
    };
  }
  return null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function Chart({ months }: { months: MonthBar[] }) {
  const max = Math.max(1, ...months.flatMap((row) => [row.income, row.expense ?? 0, Math.abs(row.expense == null ? 0 : row.income - row.expense)]));
  const slot = 72;
  const width = Math.max(months.length * slot, 220);
  return (
    <div className="fd-chart-wrap">
      <svg className="fd-chart" role="img" aria-label="Income, expenses, and net profit by month" viewBox={`0 0 ${width} 148`} style={{ width }}>
        {months.map((row, index) => {
          const net = row.expense == null ? null : row.income - row.expense;
          const h = (value: number) => Math.max(value > 0 ? 4 : 0, (Math.abs(value) / max) * 100);
          const label = MONTHS[Number(row.month.slice(5)) - 1] ?? row.month.slice(5);
          return (
            <g key={row.month} transform={`translate(${index * slot + 16} 6)`}>
              <rect className="is-in" x="0" y={112 - h(row.income)} width="14" height={h(row.income)} rx="4" />
              {row.expense == null ? null : <rect className="is-out" x="18" y={112 - h(row.expense)} width="14" height={h(row.expense)} rx="4" />}
              {net == null ? null : <rect className="is-net" x="36" y={112 - h(net)} width="14" height={h(net)} rx="4" />}
              <text x="25" y="132" textAnchor="middle">{label}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function cashFlow(rows: BankTxn[], from: string | null, to: string) {
  const picked = rows.filter((row) => inSpan(row.bookedOn, from, to));
  return {
    seen: picked.length > 0,
    inflow: picked.filter((row) => row.amountCents < 0).reduce((n, row) => n + -row.amountCents, 0),
    outflow: picked.filter((row) => row.amountCents > 0).reduce((n, row) => n + row.amountCents, 0),
  };
}

function chartMonths(from: string | null, to: string, payments: Payment[], bank: BankTxn[] | null, today: string): MonthBar[] {
  const earliest = bank?.map((row) => row.bookedOn).sort()[0] || payments.map((row) => dayOf(row.createdAt)).filter(Boolean).sort()[0] || "";
  const start = from || earliest;
  if (!start) return [];
  const keys = monthKeys(start, to);
  return keys.map((month) => {
    const bankRows = (bank ?? []).filter((row) => row.bookedOn.startsWith(month) && row.bookedOn <= today);
    if (bank && bankRows.length) {
      return {
        month,
        income: bankRows.filter((row) => row.amountCents < 0).reduce((n, row) => n + -row.amountCents, 0),
        expense: bankRows.filter((row) => row.amountCents > 0).reduce((n, row) => n + row.amountCents, 0),
      };
    }
    return {
      month,
      income: payments.filter((row) => row.status === "succeeded" && dayOf(row.createdAt).startsWith(month)).reduce((n, row) => n + paymentNetCents(row), 0),
      expense: null,
    };
  }).filter((row) => row.income > 0 || (row.expense ?? 0) > 0);
}

function deltaText(cents: number) {
  if (cents === 0) return "Flat";
  return `${cents > 0 ? "Up" : "Down"} ${money(Math.abs(cents))}`;
}

async function fetchBank(stableId: string) {
  const headers = { "X-Stayblz-Stable": stableId };
  const [accounts, txns] = await Promise.all([
    api.get<{ accounts: BankAccount[]; items: BankItem[] }>("/api/workspace/billing/bank/accounts", { headers }),
    api.get<{ transactions: BankTxn[] }>("/api/workspace/billing/bank/transactions", { headers }),
  ]);
  return { accounts: accounts.accounts, items: accounts.items, transactions: txns.transactions };
}
