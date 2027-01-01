import { useEffect, useMemo, useState } from "react";
import { utahToday } from "./financeMath";
import { Link } from "react-router-dom";
import { usePlaidLink } from "react-plaid-link";
import { runPaidAction } from "../PaymentMethodRequired";
import { PaidFeatureRecord, usePaidFeature } from "../PaidFeature";
import { useStableApi } from "../../../workspace";
import { api, apiRaw } from "../../../api";
import { downloadCsv } from "../billingApi";
import { useWorkspace } from "../../../workspace";
import GlassSelect from "../../stallions/GlassSelect";
import "./bank.css";
import { displayHorseName } from "../../../nominations/horseName";

type Category = { id: string; label: string; kind: "income" | "expense" };
type Account = { id: string; item_id: string; name: string; mask: string; subtype: string; current_cents: number | null; available_cents: number | null };
type Item = { id: string; institution_name: string; status: string; last_synced_at: string | null };
type Horse = { id: string; name: string };
type Txn = {
  id: string;
  name: string;
  merchantName: string;
  amountCents: number;
  bookedOn: string;
  category: string;
  horseId: string | null;
  personal: boolean;
  excluded: boolean;
  pending: boolean;
  suggestion: { id: string; number: string } | null;
};
type Profit = {
  incomeCents: number;
  expenseCents: number;
  netCents: number;
  months: { month: string; incomeCents: number; expenseCents: number; netCents: number }[];
  expenses: { category: string; cents: number }[];
  horses: { id: string; name: string; netCents: number }[];
};

const RANGES = [
  { id: "month", label: "This month" },
  { id: "quarter", label: "Quarter" },
  { id: "ytd", label: "YTD" },
  { id: "last", label: "Last year" },
  { id: "custom", label: "Custom" },
] as const;

function iso(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function bounds(id: string, custom: { from: string; to: string }) {
  const now = utahToday();
  const year = now.getFullYear();
  const month = now.getMonth();
  if (id === "quarter") {
    const start = Math.floor(month / 3) * 3;
    return { from: iso(new Date(year, start, 1)), to: iso(new Date(year, start + 3, 0)) };
  }
  if (id === "ytd") return { from: `${year}-01-01`, to: iso(now) };
  if (id === "last") return { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` };
  if (id === "custom") return custom;
  return { from: iso(new Date(year, month, 1)), to: iso(new Date(year, month + 1, 0)) };
}

const money = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

/** Exact backend sentence, including the ASCII apostrophe in "isn't". */
const BANK_LINK_UNAVAILABLE = "Bank linking isn't available right now.";

function isBookkeepingUnavailable(reason: unknown) {
  return reason instanceof Error && reason.message === BANK_LINK_UNAVAILABLE;
}

function BookkeepingIntro({ unavailable }: { unavailable: boolean }) {
  if (unavailable) {
    return (
      <section className="bl-card gx-glass bn-intro" role="status">
        <h2>Expense tracking is coming soon</h2>
        <p>You'll be able to track barn expenses and see your profit here. This doesn't affect getting paid or sending money to your bank.</p>
        <Link className="btn btn-quiet" to="/workspace/billing/payouts">Go to Payouts</Link>
      </section>
    );
  }
  return (
    <p className="bn-payout-hint">
      Looking to send money to your bank? <Link to="/workspace/billing/payouts">Go to Payouts</Link>
    </p>
  );
}

function categoryOptions(categories: Category[], includeAll: boolean) {
  const grouped = (kind: Category["kind"], group: string) =>
    categories.filter((row) => row.kind === kind).map((row) => ({ value: row.id, label: row.label, group }));
  return [
    ...(includeAll ? [{ value: "", label: "All categories" }] : []),
    ...grouped("income", "Income"),
    ...grouped("expense", "Expense"),
    ...categories.filter((row) => row.kind !== "income" && row.kind !== "expense").map((row) => ({ value: row.id, label: row.label })),
  ];
}

export default function BankProfit() {
  const stableApi = useStableApi();
  const { active } = useWorkspace();
  const headers = { "X-Stayblz-Stable": active?.id ?? "" };
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [horses, setHorses] = useState<Horse[]>([]);
  const [loginRequired, setLoginRequired] = useState(false);
  const [txns, setTxns] = useState<Txn[]>([]);
  const [profit, setProfit] = useState<Profit | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [range, setRange] = useState<(typeof RANGES)[number]["id"]>("month");
  const [custom, setCustom] = useState({ from: iso(new Date()), to: iso(new Date()) });
  const [error, setError] = useState("");
  const [unavailable, setUnavailable] = useState(false);
  const [booksLoaded, setBooksLoaded] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const [token, setToken] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const paid = usePaidFeature("bank_link");
  const span = bounds(range, custom);

  function noteFailure(reason: unknown, fallback: string) {
    if (isBookkeepingUnavailable(reason)) {
      setUnavailable(true);
      setError("");
      return;
    }
    setError(reason instanceof Error ? reason.message : fallback);
  }

  async function loadAccounts() {
    const body = await stableApi.get<{ categories: Category[]; items: Item[]; accounts: Account[]; horses: Horse[]; loginRequired: boolean }>("/api/workspace/billing/bank/accounts");
    setCategories(body.categories);
    setItems(body.items);
    setAccounts(body.accounts);
    setHorses(body.horses);
    setLoginRequired(body.loginRequired);
  }

  async function loadTxns() {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (category) params.set("category", category);
    params.set("from", span.from);
    params.set("to", span.to);
    const body = await stableApi.get<{ transactions: Txn[] }>(`/api/workspace/billing/bank/transactions?${params}`);
    setTxns(body.transactions);
  }

  async function loadProfit() {
    const body = await stableApi.get<Profit>(`/api/workspace/billing/bank/profit?from=${span.from}&to=${span.to}`);
    setProfit(body);
  }

  useEffect(() => {
    let gone = false;
    setError("");
    Promise.all([loadAccounts(), loadTxns(), loadProfit()]).then(() => {
      if (gone) return;
      setBooksLoaded(true);
      setUnavailable(false);
    }).catch((reason) => {
      if (gone) return;
      setBooksLoaded(false);
      if (isBookkeepingUnavailable(reason)) {
        setUnavailable(true);
        setError("");
        return;
      }
      setUnavailable(false);
      setError(reason instanceof Error ? reason.message : "Expenses and profit couldn't be loaded.");
    });
    return () => { gone = true; };
    // span and filters are the load key
  }, [active?.id, query, category, span.from, span.to, reloadTick]);

  const { open, ready } = usePlaidLink({
    token,
    onSuccess: (publicToken, meta) => {
      void stableApi.post("/api/workspace/billing/bank/exchange", {
        publicToken,
        institutionName: meta.institution?.name ?? "",
        consentAccepted: true,
      }).then(() => loadAccounts()).catch((reason) => noteFailure(reason, "The bank didn't connect."));
    },
  });

  useEffect(() => {
    if (token && ready) open();
  }, [token, ready, open]);

  const labels = useMemo(() => new Map(categories.map((row) => [row.id, row.label])), [categories]);
  const max = Math.max(1, ...(profit?.months.flatMap((row) => [row.incomeCents, row.expenseCents]) ?? [1]));

  async function beginLink() {
    if (!consent) return;
    if (!(await paid.ensure())) return;
    try {
      const body = await runPaidAction(() => stableApi.post<{ linkToken: string }>("/api/workspace/billing/bank/link-token", { consentAccepted: true }));
      setToken(body.linkToken);
    } catch (reason) {
      noteFailure(reason, "The bank couldn't be connected.");
    }
  }

  async function patch(id: string, body: Record<string, unknown>) {
    await stableApi.patch(`/api/workspace/billing/bank/transactions/${id}`, body);
    await Promise.all([loadTxns(), loadProfit()]);
  }

  return (
    <div className="bn-page">
      <BookkeepingIntro unavailable={unavailable} />
      {loginRequired && !unavailable ? (
        <section className="bl-card gx-glass bn-relink" role="status">
          <h2>Reconnect your bank</h2>
          <p>The bank needs you to sign in again before new transactions can sync.</p>
          <ConsentLine checked={consent} onChange={setConsent} />
          <button type="button" className="btn btn-primary" disabled={!consent} onClick={() => void beginLink().catch((reason) => noteFailure(reason, "The bank didn't connect."))}>
            Re-link
          </button>
        </section>
      ) : null}
      {error ? (
        <div className="bl-card gx-glass" role="alert">
          <p className="bl-error">{error}</p>
          <button type="button" className="btn btn-primary" onClick={() => setReloadTick((tick) => tick + 1)}>
            Try again
          </button>
        </div>
      ) : null}
      {(booksLoaded || (!error && !unavailable)) && !(unavailable && accounts.length === 0) ? (
      <>
      <section className="bl-card gx-glass">
        <h2>Bank accounts</h2>
        {accounts.length === 0 && !unavailable ? (
          <>
            <p>Link your bank to see income, expenses, and profit for this stable.</p>
            <p className="bn-trust">Read-only access. Unlink anytime. Stayblz never moves money from this screen.</p>
            <ConsentLine checked={consent} onChange={setConsent} />
            <PaidFeatureRecord feature={paid.feature} />
            {paid.loadFailed ? (
              <p className="bl-error" role="alert">
                The bank-link approval couldn't be loaded.{" "}
                <button type="button" className="bl-link" onClick={() => void paid.retry()}>
                  Try again
                </button>
              </p>
            ) : null}
            <button type="button" className="btn btn-primary" disabled={!consent} onClick={() => void beginLink().catch((reason) => noteFailure(reason, "The bank didn't connect."))}>
              Link your bank
            </button>
          </>
        ) : (
          <ul className="bn-accounts">
            {accounts.map((account) => {
              const item = items.find((row) => row.id === account.item_id);
              return (
                <li key={account.id}>
                  <strong>{account.name || "Account"}{account.mask ? ` · ${account.mask}` : ""}</strong>
                  <span>{account.current_cents == null ? "Balance not published" : money(account.current_cents)}</span>
                  <span>{item?.last_synced_at ? `Synced ${item.last_synced_at.slice(0, 16).replace("T", " ")}` : "Not synced yet"}</span>
                  <button type="button" className="btn btn-quiet" onClick={() => void stableApi.post("/api/workspace/billing/bank/sync", {}).then(() => Promise.all([loadAccounts(), loadTxns(), loadProfit()]))}>Refresh</button>
                  {item ? <button type="button" className="btn btn-quiet" onClick={() => void api.delete(`/api/workspace/billing/bank/items/${item.id}`, { headers }).then(loadAccounts)}>Unlink</button> : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section className="bl-card gx-glass">
        <h2>Transactions</h2>
        <div className="bn-filters">
          <input aria-label="Search transactions" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search payee" />
          <GlassSelect portal menuClassName="bn-glass-menu" label="Category" value={category} onChange={setCategory} options={categoryOptions(categories, true)} />
        </div>
        {txns.length === 0 ? <p>Nothing posted in this range yet.</p> : (
          <ul className="bn-txns">
            {txns.map((txn) => (
              <li key={txn.id}>
                <div>
                  <strong>{txn.name || txn.merchantName || "Transaction"}</strong>
                  <span>{txn.bookedOn} · {money(txn.amountCents)}</span>
                </div>
                <GlassSelect portal menuClassName="bn-glass-menu" label="Category" value={txn.category} onChange={(value) => void patch(txn.id, { category: value })} options={categoryOptions(categories, false)} />
                <GlassSelect portal menuClassName="bn-glass-menu" label="Horse" value={txn.horseId ?? ""} onChange={(value) => void patch(txn.id, { horseId: value || null })} options={[{ value: "", label: "No horse" }, ...horses.map((horse) => ({ value: horse.id, label: horse.name }))]} />
                <button type="button" role="switch" aria-checked={txn.personal} className="bn-switch" onClick={() => void patch(txn.id, { personal: !txn.personal })}>
                  {txn.personal ? "Personal" : "Business"}
                </button>
                <button type="button" role="switch" aria-checked={txn.excluded} className="bn-switch" onClick={() => void patch(txn.id, { excluded: !txn.excluded })}>
                  {txn.excluded ? "Excluded" : "Include"}
                </button>
                {txn.suggestion ? (
                  <button type="button" className="btn btn-primary" onClick={() => void stableApi.post(`/api/workspace/billing/bank/transactions/${txn.id}/apply-invoice`, { invoiceId: txn.suggestion?.id }).then(loadTxns)}>
                    Mark invoice {txn.suggestion.number} paid
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="bl-card gx-glass">
        <h2>Profitability</h2>
        <div className="bn-ranges" role="group" aria-label="Date range">
          {RANGES.map((choice) => (
            <button key={choice.id} type="button" aria-pressed={range === choice.id} onClick={() => setRange(choice.id)}>{choice.label}</button>
          ))}
        </div>
        {range === "custom" ? (
          <div className="bn-custom">
            <label>From<input type="date" value={custom.from} onChange={(event) => setCustom((prev) => ({ ...prev, from: event.target.value }))} /></label>
            <label>To<input type="date" value={custom.to} onChange={(event) => setCustom((prev) => ({ ...prev, to: event.target.value }))} /></label>
          </div>
        ) : null}
        <div className="bn-summary">
          <p><span>Income</span><strong>{money(profit?.incomeCents ?? 0)}</strong></p>
          <p><span>Expenses</span><strong>{money(profit?.expenseCents ?? 0)}</strong></p>
          <p><span>Net profit</span><strong>{money(profit?.netCents ?? 0)}</strong></p>
        </div>
        {!profit || profit.months.length === 0 ? <p>No income or expenses in this range yet.</p> : (
          <svg className="bn-chart" role="img" aria-label="Income and expenses by month" viewBox={`0 0 ${profit.months.length * 48} 120`}>
            {profit.months.map((row, index) => (
              <g key={row.month} transform={`translate(${index * 48 + 8} 0)`}>
                <rect x="0" y={110 - (row.incomeCents / max) * 90} width="14" height={(row.incomeCents / max) * 90} fill="var(--gx-accent)" />
                <rect x="18" y={110 - (row.expenseCents / max) * 90} width="14" height={(row.expenseCents / max) * 90} fill="var(--gx-accent-2)" />
              </g>
            ))}
          </svg>
        )}
        <h3>Top expenses</h3>
        {(profit?.expenses.length ?? 0) === 0 ? <p>No expenses in this range yet.</p> : (
          <ul className="bn-break">
            {profit?.expenses.map((row) => <li key={row.category}><span>{labels.get(row.category) ?? row.category}</span><span>{money(row.cents)}</span></li>)}
          </ul>
        )}
        <h3>Profit per horse</h3>
        {(profit?.horses.length ?? 0) === 0 ? <p>No horse is tagged in this range yet.</p> : (
          <ul className="bn-break">
            {profit?.horses.map((horse) => <li key={horse.id}><span>{displayHorseName(horse.name)}</span><span>{money(horse.netCents)}</span></li>)}
          </ul>
        )}
        <button
          type="button"
          className="btn btn-quiet"
          onClick={() => void apiRaw(`/api/workspace/billing/bank/export.csv?from=${span.from}&to=${span.to}`, { headers }).then(async (response) => {
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = "profit.csv";
            link.click();
            URL.revokeObjectURL(url);
          })}
        >
          Download CSV
        </button>
        <button
          type="button"
          className="btn btn-quiet"
          onClick={() => void downloadCsv(`/api/workspace/billing/bank/export.xlsx?from=${span.from}&to=${span.to}`, "profit.xlsx", headers)}
        >
          Excel
        </button>
      </section>
      </>
      ) : null}
    </div>
  );
}

function ConsentLine({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <button type="button" className="bn-consent gx-glass" role="checkbox" aria-checked={checked} onClick={() => onChange(!checked)}>
      <span className="bn-consent-box" aria-hidden="true" />
      <span>
        I authorize Stayblz to connect to my bank via Plaid to sync account balances and transactions for this stable's profitability tracking.{" "}
        <Link to="/privacy" onClick={(event) => event.stopPropagation()}>Privacy Policy</Link>
      </span>
    </button>
  );
}
