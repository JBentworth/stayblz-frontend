import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { money } from "../billing/billingApi";
import type { Invoice } from "../billing/billingApi";
import type { StableOverviewData } from "../billing/stable/stableBillingApi";
import { useStableBilling } from "../billing/stable/stableBillingApi";
import StableSwitcher from "../StableSwitcher";
import { useFeatures } from "../../features/flags";
import { nominationsApi, type ScheduleItem } from "../../nominations/api";
import type { InventoryItem } from "../../types";
import { useStableApi, useWorkspace } from "../../workspace";
import "./workspace-home.css";

type BarnHorse = InventoryItem & { trainer?: Record<string, unknown> };

type Pulse = {
  horses: BarnHorse[] | null;
  horsesError: string;
  billing: StableOverviewData | null;
  billingError: string;
  overdue: Invoice[];
  deadlineCount: number;
  deadlines: ScheduleItem[];
  deadlinesError: string;
  methods: number | null;
};

const EMPTY: Pulse = {
  horses: null,
  horsesError: "",
  billing: null,
  billingError: "",
  overdue: [],
  deadlineCount: 0,
  deadlines: [],
  deadlinesError: "",
  methods: null,
};

const roleLabel = (role: string) => (role === "owner" ? "Owner" : role === "manager" ? "Manager" : "Member");

function hasTrainer(horse: BarnHorse) {
  return !!horse.trainer && typeof horse.trainer === "object" && Object.keys(horse.trainer).length > 0;
}

/** The barn's live counts and the work that needs a person. Numbers come only from the APIs. */
export default function WorkspaceHome() {
  const { active, stables, select } = useWorkspace();
  const stableApi = useStableApi();
  const billing = useStableBilling();
  const flags = useFeatures();
  const [pulse, setPulse] = useState<Pulse>(EMPTY);
  const [loading, setLoading] = useState(!!active);
  const staff = active?.role === "owner" || active?.role === "manager";

  useEffect(() => {
    if (!active) {
      setPulse(EMPTY);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const next: Pulse = { ...EMPTY, horses: null };
    const jobs: Promise<void>[] = [
      stableApi
        .get<{ items: BarnHorse[] }>("/api/inventory", { signal: controller.signal })
        .then((body) => {
          next.horses = Array.isArray(body.items) ? body.items : [];
        })
        .catch(() => {
          next.horsesError = "The horse list couldn't be read just now.";
        }),
    ];
    if (staff) {
      jobs.push(
        billing
          .overview(controller.signal)
          .then((body) => {
            if (body && typeof body.invoices?.open === "number" && typeof body.clients === "number") next.billing = body;
            else next.billingError = "Barn office couldn't be read just now.";
          })
          .catch(() => {
            next.billingError = "Barn office couldn't be read just now.";
          }),
        billing
          .invoices("overdue")
          .then((body) => {
            next.overdue = Array.isArray(body.invoices) ? body.invoices.slice(0, 4) : [];
          })
          .catch(() => {
            next.overdue = [];
          }),
      );
    }
    if (flags.nominationsCalendar) {
      jobs.push(
        nominationsApi
          .mySchedule("month", controller.signal)
          .then((items) => {
            const upcoming = items.filter((item) => !item.passed && item.dueOn);
            next.deadlineCount = upcoming.length;
            next.deadlines = upcoming.slice(0, 4);
          })
          .catch(() => {
            next.deadlinesError = "Upcoming stakes couldn't be read just now.";
          }),
      );
    }
    jobs.push(
      api
        .get<{ methods?: unknown[] }>("/api/billing/overview", { signal: controller.signal })
        .then((body) => {
          next.methods = Array.isArray(body.methods) ? body.methods.length : null;
        })
        .catch(() => {
          next.methods = null;
        }),
    );
    void Promise.all(jobs).then(() => {
      if (controller.signal.aborted) return;
      setPulse(next);
      setLoading(false);
    });
    return () => controller.abort();
  }, [active?.id, staff, flags.nominationsCalendar, stableApi, billing]);

  if (!active) {
    return (
      <section className="ws-home gx-glass">
        <h1>Stable workspace</h1>
        <p>Create or join a barn to see horses, billing, and nominations here.</p>
        <Link className="ws-action" to="/stables">Create or join a stable</Link>
      </section>
    );
  }

  const horses = pulse.horses ?? [];
  const trainerCount = horses.filter(hasTrainer).length;
  const invoices = pulse.billing?.invoices;
  const attention = attentionItems(pulse, staff);

  return (
    <div className="ws-home">
      <header className="ws-home-head">
        <div>
          <p className="ws-kicker">Stable workspace</p>
          <h1>{active.name}</h1>
          <p className="ws-role">{roleLabel(active.role)}</p>
        </div>
        {stables.length > 1 && (
          <StableSwitcher
            stables={stables}
            activeId={active.id}
            onSelect={select}
            ariaLabel={`Barn on this page, ${active.name}`}
          />
        )}
      </header>

      <nav className="ws-actions" aria-label="Quick actions">
        {staff && <Link className="ws-action" to="/workspace/billing">Barn office</Link>}
        {staff && <Link className="ws-action" to="/workspace/billing/invoices/new">New invoice</Link>}
        {staff && <Link className="ws-action" to="/workspace/billing/invoices">Record payment</Link>}
        {staff && <Link className="ws-action" to="/workspace/billing/clients">Clients</Link>}
        {staff && <Link className="ws-action" to="/inventory?new=1">Add horse</Link>}
        {flags.nominationsCalendar && <Link className="ws-action" to="/nominations">Nominations</Link>}
        {!staff && <Link className="ws-action" to="/inventory">Horses</Link>}
        <Link className="ws-action" to="/stables">Team</Link>
      </nav>

      <section className="ws-pulse" aria-label="Barn at a glance">
        <Link className="ws-kpi gx-glass" to="/inventory">
          <span>Horses in barn</span>
          <strong>{loading && pulse.horses === null ? "…" : pulse.horsesError ? "—" : horses.length}</strong>
          <small>
            {pulse.horsesError
              ? pulse.horsesError
              : trainerCount > 0
                ? `${trainerCount} with a trainer record`
                : "Roster, care, and trainer notes"}
          </small>
        </Link>
        {staff ? (
          <Link className="ws-kpi gx-glass" to="/workspace/billing">
            <span>Collected, last 30 days</span>
            <strong>{invoices ? money(invoices.paid30) : loading ? "…" : "—"}</strong>
            <small>
              {pulse.billingError
                ? pulse.billingError
                : invoices
                  ? `${invoices.open} open (${money(invoices.openTotal)}) · ${invoices.overdue} overdue (${money(invoices.overdueTotal)})`
                  : "Open and overdue bills"}
            </small>
          </Link>
        ) : (
          <article className="ws-kpi gx-glass">
            <span>Barn office</span>
            <strong>Owner</strong>
            <small>Invoices and clients are kept by the owner and managers.</small>
          </article>
        )}
        {staff ? (
          <Link className="ws-kpi gx-glass" to="/workspace/billing/clients">
            <span>Clients</span>
            <strong>{pulse.billing ? pulse.billing.clients : loading ? "…" : "—"}</strong>
            <small>{pulse.billing ? "Active billing clients" : pulse.billingError || "Who you bill"}</small>
          </Link>
        ) : null}
        {flags.nominationsCalendar ? (
          <Link className="ws-kpi gx-glass" to="/nominations">
            <span>Upcoming stakes</span>
            <strong>{pulse.deadlinesError ? "—" : loading && pulse.deadlineCount === 0 ? "…" : pulse.deadlineCount}</strong>
            <small>{pulse.deadlinesError || "Deadlines in the next month"}</small>
          </Link>
        ) : null}
      </section>

      <section className="ws-hub" aria-labelledby="ws-hub-h">
        <h2 id="ws-hub-h">In this barn</h2>
        <div className="ws-hub-grid">
          <Link className="ws-module gx-glass" to="/inventory">
            <h3>Barn inventory</h3>
            <p>Horse roster, care, training, and private trainer notes on each horse.</p>
          </Link>
          {staff && (
            <Link className="ws-module gx-glass" to="/workspace/billing">
              <h3>Barn office</h3>
              <p>
                Invoices, client payments, and recording a payment on an open bill.
                {flags.bankLink ? " Bank and profitability is on." : ""}
                {flags.aiCollections ? " Collections is on." : ""}
                {flags.sms ? " Texting is on." : ""}
              </p>
            </Link>
          )}
          {flags.nominationsCalendar && (
            <Link className="ws-module gx-glass" to="/nominations">
              <h3>Nominations and stakes</h3>
              <p>Upcoming deadlines, seasons, and which payments are still open.</p>
            </Link>
          )}
          <Link className="ws-module gx-glass" to="/stables">
            <h3>Team and barn settings</h3>
            <p>
              Members and the barn switcher.
              {staff ? " Billing and payout setup live in Barn office." : ""}
              {pulse.methods === null ? "" : pulse.methods > 0 ? ` ${pulse.methods} payment method${pulse.methods === 1 ? "" : "s"} on file.` : " No payment method on file yet."}
            </p>
          </Link>
          <Link className="ws-module gx-glass" to="/billing/methods">
            <h3>Payment method</h3>
            <p>{pulse.methods === null ? "Add a card or bank account for plans and bills." : pulse.methods > 0 ? "A card or bank account is saved for plans and bills." : "Add a card or bank account before a paid feature asks for one."}</p>
          </Link>
        </div>
      </section>

      <section className="ws-attention gx-glass" aria-labelledby="ws-attn-h">
        <h2 id="ws-attn-h">Needs attention</h2>
        {loading && attention.length === 0 ? (
          <p>Reading the barn…</p>
        ) : attention.length === 0 ? (
          <p>Nothing is waiting on you. Overdue bills, new horses, and upcoming stakes will show up here.</p>
        ) : (
          <ul>
            {attention.map((item) => (
              <li key={item.key}>
                <Link to={item.to}>
                  <strong>{item.title}</strong>
                  <small>{item.detail}</small>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function attentionItems(pulse: Pulse, staff: boolean) {
  const items: { key: string; to: string; title: string; detail: string }[] = [];
  if (staff) {
    for (const invoice of pulse.overdue) {
      items.push({
        key: `inv-${invoice.id}`,
        to: `/workspace/billing/invoices/${invoice.id}`,
        title: `${invoice.number ?? "Invoice"} is overdue`,
        detail: `${invoice.billTo?.name ?? "Client"} · ${money(invoice.due)} still due`,
      });
    }
  }
  for (const deadline of pulse.deadlines) {
    items.push({
      key: `due-${deadline.deadlineId}`,
      to: `/nominations/races/${deadline.raceId}`,
      title: deadline.raceName || "Stakes deadline",
      detail: `${deadline.trackName || "Track"} · ${deadline.dueOn ?? ""}${deadline.label ? ` · ${deadline.label}` : ""}`,
    });
  }
  const recent = [...(pulse.horses ?? [])].filter(hasTrainer).slice(0, 2);
  for (const horse of recent) {
    items.push({
      key: `horse-${horse.id}`,
      to: `/inventory/${horse.id}`,
      title: horse.horseName || "Horse",
      detail: "Trainer record is on this horse",
    });
  }
  return items.slice(0, 6);
}
