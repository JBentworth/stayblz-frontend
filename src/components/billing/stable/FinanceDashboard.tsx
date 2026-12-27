import { useEffect, useState } from "react";
import { afterShellIdle } from "../../../shellIdle";
import { Link } from "react-router-dom";
import { dateText, money, type Invoice, type Payment } from "../billingApi";
import { api } from "../../../api";
import { useFeatures } from "../../../features/flags";
import PaymentsNotice from "./PaymentsNotice";
import { paymentsReady, useStableBilling, type Client, type StableOverviewData } from "./stableBillingApi";
import { bounds, dayOf, daysLate, inSpan, isoDate, monthKeys, priorBounds, utahToday, type PeriodId } from "./financeMath";
import "./finance.css";

const PERIODS: { id: PeriodId; label: string }[] = [
  { id: "30", label: "30 days" },
  { id: "90", label: "90 days" },
  { id: "ytd", label: "Year to date" },
  { id: "all", label: "All time" },
];

const FILTERS = ["Overdue", "Unpaid", "Paid", "All"] as const;
type Filter = (typeof FILTERS)[number];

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
  const bankOn = useFeatures().bankLink;
  const [period, setPeriod] = useState<PeriodId>("30");
  const [filter, setFilter] = useState<Filter>("All");
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [payments, setPayments] = useState<Payment[] | null>(null);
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
      setClients(nextClients);
    }).catch(() => {
      if (!gone) setListError("Invoices and payments couldn't be loaded. The totals above still use the billing summary.");
    });
    return () => { gone = true; };
  }, [billing.stableId]);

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
  const paidNow = sumPaid(payments, span.from, span.to);
  const paidBefore = prior && payments ? sumPaid(payments, prior.from, prior.to) : null;
  const bankNow = bankTxns ? cashFlow(bankTxns, span.from, span.to) : null;
  const bankBefore = prior && bankTxns ? cashFlow(bankTxns, prior.from, prior.to) : null;
  const income = bankNow && bankNow.seen ? bankNow.inflow : paidNow;
  const expense = bankNow && bankNow.seen ? bankNow.outflow : null;
  const net = expense == null ? null : income - expense;
  const priorNet = bankBefore && bankBefore.seen ? bankBefore.inflow - bankBefore.outflow : null;
  const margin = net != null && income > 0 ? Math.round((net / income) * 1000) / 10 : null;
  const openInvoices = (invoices ?? []).filter((row) => row.status === "open");
  const openTotal = data.invoices?.openTotal ?? openInvoices.reduce((n, row) => n + row.due, 0);
  const overdueTotal = data.invoices?.overdueTotal ?? 0;
  const overdueCount = data.invoices?.overdue ?? 0;
  const paidCount = (invoices ?? []).filter((row) => row.status === "paid" && inSpan(dayOf(row.paidAt || row.issuedAt || row.createdAt), span.from, span.to)).length;
  const cash = (accounts ?? []).reduce((n, row) => n + (row.current_cents ?? 0), 0);
  const linked = (accounts ?? []).length > 0;
  const onlineReady = paymentsReady(data.merchant);
  const rows = clientRows(invoices ?? [], payments ?? [], clients ?? [], today).filter((row) => matches(row, filter));
  const books = clientRows(invoices ?? [], payments ?? [], clients ?? [], today);
  const paidShare = books.reduce((n, row) => n + row.paid, 0);
  const openShare = books.reduce((n, row) => n + Math.max(row.open - row.overdue, 0), 0);
  const lateShare = books.reduce((n, row) => n + row.overdue, 0);
  const shareTotal = paidShare + openShare + lateShare;
  const chart = chartMonths(span.from, span.to, payments ?? [], bankTxns, today);

  return (
    <div className="fd">
      <PaymentsNotice merchant={data.merchant} role={data.role} />
      <div className="fd-periods" role="group" aria-label="Period">
        {PERIODS.map((choice) => (
          <button key={choice.id} type="button" aria-pressed={period === choice.id} onClick={() => setPeriod(choice.id)}>{choice.label}</button>
        ))}
      </div>
      <div className="fd-actions">
        <Link className="btn btn-primary" to="/workspace/billing/invoices/new">New invoice</Link>
        <Link className="btn btn-quiet" to="/workspace/billing/invoices">Record payment</Link>
        <Link className="btn btn-quiet" to="/workspace/billing/clients">Add client</Link>
        {bankOn ? <Link className="btn btn-quiet" to="/workspace/billing/bank">Bank & profit</Link> : null}
      </div>
      <section className="fd-kpis" aria-label="Money at a glance">
        <article className="fd-kpi gx-glass">
          <h2>Bank & cash</h2>
          {linked ? <strong>{money(cash)}</strong> : data.balance ? <strong>{money(data.balance.available)}</strong> : <strong>—</strong>}
          <p>{linked ? "Across linked accounts" : data.balance ? "Ready to pay out" : "No cash balance yet"}</p>
          {!linked ? (
            bankOn ? (
              <Link to="/workspace/billing/bank">Connect a bank</Link>
            ) : !onlineReady ? (
              <Link to="/workspace/billing/settings">{data.merchant ? "Finish payments setup" : "Set up payments"}</Link>
            ) : null
          ) : null}
        </article>
        <article className="fd-kpi gx-glass">
          <h2>Net profit</h2>
          <strong>{net == null ? "—" : money(net)}</strong>
          <p>{expense == null ? (bankOn ? "Expenses aren't on file yet. Connect a bank to finish profit." : "Profit needs expenses from a linked bank. Bank linking isn't available on this account yet.") : margin == null ? "No income in this period." : `${margin}% margin`}</p>
          {net != null && priorNet != null ? <p>{deltaText(net - priorNet)} vs the previous period</p> : null}
        </article>
        <article className="fd-kpi gx-glass">
          <h2>Collected (paid)</h2>
          <strong>{money(paidNow)}</strong>
          <p>{paidCount} paid invoice{paidCount === 1 ? "" : "s"} in this period</p>
          {paidBefore != null ? <p>{deltaText(paidNow - paidBefore)} vs the previous period</p> : null}
        </article>
        <article className="fd-kpi gx-glass">
          <h2>Open & overdue</h2>
          <strong>{money(openTotal)}</strong>
          <p className={overdueCount ? "is-late" : ""}>{overdueCount ? `${overdueCount} overdue (${money(overdueTotal)})` : "Nothing overdue"}</p>
        </article>
      </section>
      {listError ? <p className="bl-error" role="alert">{listError}</p> : null}
      <div className="fd-split">
      <section className="fd-card gx-glass" aria-labelledby="fd-pl">
        <h2 id="fd-pl">Profit & loss</h2>
        {chart.length === 0 ? (
          <p>{bankOn ? "No invoices or bank activity in this period yet. Send an invoice or connect a bank, and this chart will fill in." : "No invoices in this period yet. Send an invoice and this chart will fill in."}</p>
        ) : (
          <>
            <p className="fd-legend"><i className="is-in" /> Income <i className="is-out" /> Expenses <i className="is-net" /> Net</p>
            <Chart months={chart} />
          </>
        )}
      </section>
      <section className="fd-card gx-glass" aria-labelledby="fd-who">
        <h2 id="fd-who">Who has paid</h2>
        {shareTotal > 0 ? (
          <div className="fd-progress" role="img" aria-label={`Paid ${money(paidShare)}, unpaid ${money(openShare)}, overdue ${money(lateShare)}`}>
            <span className="is-paid" style={{ width: `${(paidShare / shareTotal) * 100}%` }} />
            <span className="is-open" style={{ width: `${(openShare / shareTotal) * 100}%` }} />
            <span className="is-late" style={{ width: `${(lateShare / shareTotal) * 100}%` }} />
          </div>
        ) : (
          <p>
            No client balances yet. <Link to="/workspace/billing/clients">Add a client</Link> and send an invoice to see who has paid.
          </p>
        )}
        {shareTotal > 0 ? (
          <p className="fd-legend">
            <i className="is-paid" /> Paid {money(paidShare)}
            <i className="is-open" /> Unpaid {money(openShare)}
            <i className="is-late" /> Overdue {money(lateShare)}
          </p>
        ) : null}
        <div className="fd-periods" role="group" aria-label="Client status">
          {FILTERS.map((name) => (
            <button key={name} type="button" aria-pressed={filter === name} onClick={() => setFilter(name)}>{name}</button>
          ))}
        </div>
        {rows.length === 0 ? (
          <p>
            {filter === "All" ? (
              <>
                No clients to show yet. <Link to="/workspace/billing/clients">Add a client</Link>
              </>
            ) : (
              `No ${filter.toLowerCase()} clients in the books.`
            )}
          </p>
        ) : (
          <ul className="fd-clients">
            {rows.map((row) => (
              <li key={row.id}>
                <Link to={row.id.startsWith("name:") ? "/workspace/billing/invoices" : `/workspace/billing/clients/${row.id}`}>
                  <strong>{row.name}</strong>
                  <span className="fd-meta">
                    <span>Paid {money(row.paid)}</span>
                    <span>Open {money(row.open)}</span>
                    <span>{row.overdue ? `Overdue ${money(row.overdue)} · ${row.days} day${row.days === 1 ? "" : "s"}` : "Not overdue"}</span>
                    <span>{row.lastPaid ? `Last payment ${dateText(row.lastPaid)}` : "No payment yet"}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>
      <section className="fd-card gx-glass" aria-labelledby="fd-bank">
        <div className="fd-card-head">
          <h2 id="fd-bank">Bank accounts & cash flow</h2>
          {bankOn && linked ? <Link to="/workspace/billing/bank">Bank & profitability</Link> : null}
        </div>
        {!bankOn || !linked ? (
          <p>{bankOn
            ? "Connect a bank to bring cash balances and expenses into this profit view. Stayblz only reads balances and transactions."
            : "Bank linking isn't available on this account yet. Stayblz Bank & Profit Linking reads this barn's balances and transactions so profit can include expenses. It stays off until Stayblz turns it on; this barn cannot switch it on from here. Card, bank-transfer, and recorded cash or cheque payments still show in Collected."}</p>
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
    </div>
  );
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

function sumPaid(payments: Payment[] | null, from: string | null, to: string) {
  return (payments ?? []).filter((row) => row.status === "succeeded" && inSpan(dayOf(row.createdAt), from, to)).reduce((n, row) => n + row.amount, 0);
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
      income: payments.filter((row) => row.status === "succeeded" && dayOf(row.createdAt).startsWith(month)).reduce((n, row) => n + row.amount, 0),
      expense: null,
    };
  }).filter((row) => row.income > 0 || (row.expense ?? 0) > 0);
}

type ClientRow = { id: string; name: string; paid: number; open: number; overdue: number; days: number; lastPaid: string | null };

function clientRows(invoices: Invoice[], payments: Payment[], clients: Client[], today: string): ClientRow[] {
  const byId = new Map<string, ClientRow>();
  const nameOf = (invoice: Invoice) => invoice.billTo?.name || clients.find((row) => row.id === invoice.clientId)?.name || "Client";
  for (const client of clients) {
    byId.set(client.id, { id: client.id, name: client.name, paid: 0, open: client.owed ?? 0, overdue: client.overdue ?? 0, days: 0, lastPaid: null });
  }
  for (const invoice of invoices) {
    if (invoice.status === "void" || invoice.status === "draft") continue;
    const id = invoice.clientId || `name:${nameOf(invoice)}`;
    const row = byId.get(id) ?? { id, name: nameOf(invoice), paid: 0, open: 0, overdue: 0, days: 0, lastPaid: null };
    row.paid += invoice.paid;
    if (!invoice.clientId || !clients.some((client) => client.id === invoice.clientId)) {
      row.open += invoice.status === "open" ? invoice.due : 0;
      if (invoice.status === "open" && invoice.dueOn && invoice.dueOn < today) {
        row.overdue += invoice.due;
        row.days = Math.max(row.days, daysLate(invoice.dueOn, today));
      }
    } else if (invoice.status === "open" && invoice.dueOn && invoice.dueOn < today) {
      row.days = Math.max(row.days, daysLate(invoice.dueOn, today));
    }
    byId.set(id, row);
  }
  for (const payment of payments) {
    if (payment.status !== "succeeded") continue;
    const invoice = invoices.find((row) => row.id === payment.invoiceId);
    const id = invoice?.clientId || (payment.client ? `name:${payment.client}` : "");
    if (!id) continue;
    const row = byId.get(id);
    if (!row) continue;
    if (!row.lastPaid || payment.createdAt > row.lastPaid) row.lastPaid = payment.createdAt;
  }
  return [...byId.values()].filter((row) => row.paid || row.open || row.overdue);
}

function matches(row: ClientRow, filter: Filter) {
  if (filter === "Overdue") return row.overdue > 0;
  if (filter === "Unpaid") return row.open > 0 && row.overdue === 0;
  if (filter === "Paid") return row.open === 0 && row.paid > 0;
  return true;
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
