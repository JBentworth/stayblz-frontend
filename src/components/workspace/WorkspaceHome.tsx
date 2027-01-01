import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { money } from "../billing/billingApi";
import type { Invoice } from "../billing/billingApi";
import type { StableOverviewData } from "../billing/stable/stableBillingApi";
import { useStableBilling } from "../billing/stable/stableBillingApi";
import { last30NetCents } from "../billing/stable/collectedTotals";
import { useFeatures } from "../../features/flags";
import { nominationsApi, type ScheduleItem } from "../../nominations/api";
import { stakesAttentionDetail } from "../../workspaceAttention";
import { useWorkspace } from "../../workspace";
import { type BarnHorse, type BarnInventory } from "../../barnInventory";
import { PaidFeatureRecord, usePaidFeature } from "../billing/PaidFeature";
import { peekVisit, rememberVisit, workspacePulseVisitKey } from "../../visitCache";
import BarnOfficeCard from "./BarnOfficeCard";
import "./workspace-home.css";

type Pulse = {
  horses: BarnHorse[] | null;
  horsesError: string;
  billing: StableOverviewData | null;
  billingError: string;
  net30: number | null;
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
  net30: null,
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
export default function WorkspaceHome({ barn }: { barn: BarnInventory }) {
  const { active } = useWorkspace();
  const billing = useStableBilling();
  const flags = useFeatures();
  const texting = usePaidFeature("sms");
  const pulseKey = active?.id ? workspacePulseVisitKey(active.id) : "";
  const [pulse, setPulse] = useState<Pulse>(() => (pulseKey ? peekVisit<Pulse>(pulseKey) ?? EMPTY : EMPTY));
  const [loading, setLoading] = useState(() => !!active && !peekVisit(pulseKey));
  const staff = active?.role === "owner" || active?.role === "manager";

  useEffect(() => {
    if (!active) {
      setPulse(EMPTY);
      setLoading(false);
      return;
    }
    const key = workspacePulseVisitKey(active.id);
    const held = peekVisit<Pulse>(key);
    if (held) {
      setPulse(held);
      setLoading(false);
    } else {
      setPulse(EMPTY);
      setLoading(true);
    }
    const controller = new AbortController();
    const patch = (partial: Partial<Pulse>) => {
      if (controller.signal.aborted) return;
      setPulse((prev) => {
        const next = { ...prev, ...partial };
        rememberVisit(key, next);
        return next;
      });
    };

    const atf: Promise<void>[] = [];
    if (staff) {
      atf.push(
        billing
          .overview(controller.signal)
          .then((body) => {
            if (body && typeof body.invoices?.open === "number" && typeof body.clients === "number") patch({ billing: body, billingError: "" });
            else patch({ billingError: "Barn office couldn't be read just now." });
          })
          .catch(() => {
            if (!held?.billing) patch({ billingError: "Barn office couldn't be read just now." });
          }),
      );
      atf.push(
        billing
          .payments()
          .then((body) => {
            if (Array.isArray(body.payments) && body.payments.length) patch({ net30: last30NetCents(body.payments) });
          })
          .catch(() => {
            /* Keep the overview total if the payment list cannot be read. */
          }),
      );
    }
    if (flags.nominationsCalendar) {
      atf.push(
        nominationsApi
          .mySchedule("month", controller.signal)
          .then((items) => {
            const upcoming = items.filter((item) => !item.passed && item.dueOn);
            patch({ deadlineCount: upcoming.length, deadlines: upcoming.slice(0, 4), deadlinesError: "" });
          })
          .catch(() => {
            if (!held?.deadlines.length) patch({ deadlinesError: "Upcoming stakes couldn't be read just now." });
          }),
      );
    }
    void Promise.all(atf).then(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    if (!staff && !flags.nominationsCalendar) setLoading(false);

    const startSecondary = () => {
      if (controller.signal.aborted) return;
      if (staff) {
        void billing
          .invoices("overdue")
          .then((body) => {
            patch({ overdue: Array.isArray(body.invoices) ? body.invoices.slice(0, 4) : [] });
          })
          .catch(() => {
            if (!held?.overdue.length) patch({ overdue: [] });
          });
      }
      void api
        .get<{ methods?: unknown[] }>("/api/billing/overview", { signal: controller.signal })
        .then((body) => {
          patch({ methods: Array.isArray(body.methods) ? body.methods.length : null });
        })
        .catch(() => {
          if (held?.methods == null) patch({ methods: null });
        });
    };
    const idle =
      typeof window.requestIdleCallback === "function"
        ? window.requestIdleCallback(startSecondary, { timeout: 350 })
        : window.setTimeout(startSecondary, 40);

    return () => {
      controller.abort();
      if (typeof window.requestIdleCallback === "function" && typeof idle === "number") window.cancelIdleCallback(idle);
      else window.clearTimeout(idle as number);
    };
  }, [active?.id, staff, flags.nominationsCalendar, billing]);

  if (!active) {
    return (
      <section className="ws-home gx-glass">
        <h1>Stable workspace</h1>
        <p>Create or join a barn to see horses, billing, and nominations here.</p>
        <Link className="ws-action" to="/stables">Create or join a stable</Link>
      </section>
    );
  }

  const horses = barn.items ?? [];
  const trainerCount = horses.filter(hasTrainer).length;
  const invoices = pulse.billing?.invoices;
  const attention = attentionItems({ ...pulse, horses: barn.items, horsesError: barn.error }, staff);
  const horsesPending = barn.loading && barn.items === null;

  return (
    <div className="ws-home">
      <header className="ws-home-head gx-glass">
        <div className="ws-home-id">
          <p className="ws-kicker">Stable workspace</p>
          <div className="ws-home-title">
            <h1>{active.name}</h1>
            <span className="ws-role">{roleLabel(active.role)}</span>
          </div>
        </div>
      </header>

      <BarnOfficeCard />

      <nav className="ws-actions" aria-label="Quick actions">
        {staff && <Link className="ws-action is-primary" to="/workspace/billing">Barn office</Link>}
        {staff && <Link className="ws-action" to="/workspace/billing/invoices/new">New invoice</Link>}
        {staff && <Link className="ws-action" to="/workspace/billing/invoices?record=1">Record payment</Link>}
        {staff && <Link className="ws-action" to="/workspace/billing/clients">Clients</Link>}
        {staff ? <Link className="ws-action" to="/inventory?new=1">Add horse</Link> : <Link className="ws-action is-primary" to="/inventory">Horses</Link>}
        {flags.nominationsCalendar && <Link className="ws-action" to="/nominations">Nominations</Link>}
        <Link className="ws-action" to="/stables">Team</Link>
      </nav>

      <section className="ws-pulse" aria-label="Barn at a glance">
        <Link className="ws-kpi gx-glass" to="/inventory">
          <span className="ws-kpi-label">Horses in barn</span>
          <strong>{horsesPending ? "…" : barn.error ? "—" : horses.length}</strong>
          <small>
            {barn.error
              ? barn.error
              : trainerCount > 0
                ? `${trainerCount} with a trainer record`
                : "Roster, care, and trainer notes"}
          </small>
        </Link>
        {staff ? (
          <Link className="ws-kpi gx-glass" to="/workspace/billing">
            <span className="ws-kpi-label">Net to barn, last 30 days</span>
            <strong>{pulse.net30 != null ? money(pulse.net30) : invoices ? money(invoices.paid30) : loading ? "…" : "—"}</strong>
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
            <span className="ws-kpi-label">Barn office</span>
            <strong>Owner</strong>
            <small>Invoices and clients are kept by the owner and managers.</small>
          </article>
        )}
        {staff ? (
          <Link className="ws-kpi gx-glass" to="/workspace/billing/clients">
            <span className="ws-kpi-label">Clients</span>
            <strong>{pulse.billing ? pulse.billing.clients : loading ? "…" : "—"}</strong>
            <small>{pulse.billing ? "Active billing clients" : pulse.billingError || "Who you bill"}</small>
          </Link>
        ) : null}
        {flags.nominationsCalendar ? (
          <Link className="ws-kpi gx-glass" to="/nominations">
            <span className="ws-kpi-label">Upcoming stakes</span>
            <strong>{pulse.deadlinesError ? "—" : loading && pulse.deadlineCount === 0 ? "…" : pulse.deadlineCount}</strong>
            <small>{pulse.deadlinesError || "Deadlines in the next month"}</small>
          </Link>
        ) : null}
      </section>

      <section className="ws-hub" aria-labelledby="ws-hub-h">
        <h2 id="ws-hub-h">In this barn</h2>
        <div className="ws-hub-grid">
          <Link className="ws-module gx-glass" to="/inventory">
            <span className="ws-mod-copy">
              <h3>Horses</h3>
              <p>
                {horsesPending ? "Horse roster, care, training, and private trainer notes." : `${horses.length} barn ${horses.length === 1 ? "horse" : "horses"}: roster, care, training, and private trainer notes.`}
              </p>
            </span>
            <span className="ws-go" aria-hidden="true">→</span>
          </Link>
          <Link className="ws-module gx-glass" to="/tracker">
            <span className="ws-mod-copy">
              <h3>Horse tracking</h3>
              <p>Barn location and tracking for horses in this stable.</p>
            </span>
            <span className="ws-go" aria-hidden="true">→</span>
          </Link>
          <Link className="ws-module gx-glass" to="/workspace/virtual">
            <span className="ws-mod-copy">
              <h3>Barn Virtual Stayblz</h3>
              <p>Race watch for horses this barn follows.</p>
            </span>
            <span className="ws-go" aria-hidden="true">→</span>
          </Link>
          {flags.reproduction && (
            <Link className="ws-module gx-glass" to="/workspace/reproduction">
              <span className="ws-mod-copy">
                <h3>Reproduction</h3>
                <p>AI and live cover, mare checks, ultrasound AI, foaling, and client reports.</p>
              </span>
              <span className="ws-go" aria-hidden="true">→</span>
            </Link>
          )}
          {staff && (
            <Link className="ws-module gx-glass" to="/workspace/billing">
              <span className="ws-mod-copy">
                <h3>Barn office</h3>
                <p>
                  Invoices, client payments, and recording a payment on an open bill.
                  {flags.bankLink ? " Expense and profit tracking is on." : ""}
                  {flags.aiCollections ? " Collections is on." : ""}
                  {flags.sms ? " Texting is on." : ""}
                </p>
              </span>
              <span className="ws-go" aria-hidden="true">→</span>
            </Link>
          )}
          {flags.nominationsCalendar && (
            <Link className="ws-module gx-glass" to="/nominations">
              <span className="ws-mod-copy">
                <h3>Nominations and stakes</h3>
                <p>Upcoming deadlines, seasons, and which payments are still open.</p>
              </span>
              <span className="ws-go" aria-hidden="true">→</span>
            </Link>
          )}
          <article className="ws-module gx-glass">
            <span className="ws-mod-copy">
              <h3>Team and barn settings</h3>
              <p>
                Members, the barn switcher
                {staff ? ", and payout setup" : ""}.
                {pulse.methods === null
                  ? " Payment methods live on your billing page."
                  : pulse.methods > 0
                    ? ` ${pulse.methods} payment method${pulse.methods === 1 ? "" : "s"} on file.`
                    : " No payment method on file yet."}
              </p>
            </span>
            <span className="ws-mod-links">
              <Link to="/stables">Team <span aria-hidden="true">→</span></Link>
              <Link to="/billing/methods">Payment methods <span aria-hidden="true">→</span></Link>
            </span>
          </article>
        </div>
      </section>

      {flags.sms && texting.feature ? (
        <section className="paidf-note gx-glass" aria-labelledby="ws-sms-h">
          <h3 id="ws-sms-h">{texting.feature.title}</h3>
          {!texting.feature.approved && texting.feature.priceSummary && texting.feature.priceSummary !== texting.feature.title ? (
            <p className="paidf-copy">{texting.feature.priceSummary}</p>
          ) : null}
          {texting.feature.approved ? (
            <PaidFeatureRecord feature={texting.feature} />
          ) : (
            <button type="button" className="paidf-go" onClick={() => void texting.ensure()}>Review Stayblz Texting</button>
          )}
        </section>
      ) : null}

      <section className="ws-attention gx-glass" aria-labelledby="ws-attn-h">
        <h2 id="ws-attn-h">Needs attention</h2>
        {(loading || horsesPending) && attention.length === 0 ? (
          <p>Reading the barn…</p>
        ) : attention.length === 0 ? (
          <p>Nothing is waiting on you. Overdue bills, new horses, and upcoming stakes will show up here.</p>
        ) : (
          <ul>
            {attention.map((item) => (
              <li key={item.key}>
                <Link to={item.to}>
                  <span className={`ws-badge is-${item.tone}`}>{item.badge}</span>
                  <span>
                    <strong>{item.title}</strong>
                    <small>{item.detail}</small>
                  </span>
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
  const items: { key: string; to: string; title: string; detail: string; badge: string; tone: "warn" | "info" | "ok" }[] = [];
  if (staff) {
    for (const invoice of pulse.overdue) {
      items.push({
        key: `inv-${invoice.id}`,
        to: `/workspace/billing/invoices/${invoice.id}`,
        badge: "Overdue",
        tone: "warn",
        title: `${invoice.number ?? "Invoice"} is overdue`,
        detail: `${invoice.billTo?.name ?? "Client"} · ${money(invoice.due)} still due`,
      });
    }
  }
  for (const deadline of pulse.deadlines) {
    items.push({
      key: `due-${deadline.deadlineId}`,
      to: `/nominations/races/${deadline.raceId}`,
      badge: "Stakes",
      tone: "info",
      title: deadline.raceName || "Stakes deadline",
      detail: stakesAttentionDetail(deadline),
    });
  }
  const recent = [...(pulse.horses ?? [])].filter(hasTrainer).slice(0, 2);
  for (const horse of recent) {
    items.push({
      key: `horse-${horse.id}`,
      to: `/inventory/${horse.id}`,
      badge: "Trainer",
      tone: "ok",
      title: horse.horseName || "Horse",
      detail: "Trainer record is on this horse",
    });
  }
  return items.slice(0, 6);
}
