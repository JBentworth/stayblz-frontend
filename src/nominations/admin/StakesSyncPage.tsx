import { useEffect, useState } from "react";
import { useAuth } from "../../auth";
import { ApiError, api } from "../../api";
import { canUse } from "../../components/account/roles";
import StatusPage from "../../components/status/StatusPage";
import PageLoading from "../../components/ui/PageLoading";
import { useFeatureGate } from "../../features/flags";
import "../nominations.css";

type Source = {
  id: string;
  trackSlug: string;
  url: string;
  sourceType: "pdf" | "page";
  title: string;
  active: boolean;
  lastCheckedAt: string | null;
  lastStatus: string | null;
};

type Change = { before: unknown; after: unknown };
type Proposal = {
  id: string;
  trackSlug: string;
  stakesKey: string;
  kind: "new" | "changed" | "removed";
  name: string;
  lowConfidence: boolean;
  changes: Record<string, Change>;
  excerpt: string;
  page: number | null;
  sourceUrl: string | null;
  sourceTitle: string | null;
};

const LABELS: Record<string, string> = {
  name: "Name",
  breed: "Breed",
  conditions: "Conditions",
  distance: "Distance",
  raceDate: "Race date",
  purseCents: "Purse",
  purseEstimated: "Estimated purse",
  payee: "Payee",
  mailTo: "Mail to",
  formUrl: "Form",
  payments: "Payments",
};

function shown(field: string, value: unknown) {
  if (value == null || value === "") return "—";
  if (field === "purseCents" && typeof value === "number") return `$${(value / 100).toLocaleString("en-US")}`;
  if (field === "payments" && Array.isArray(value)) return value.length === 1 ? "1 payment" : `${value.length} payments`;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

function when(iso: string | null) {
  if (!iso) return "Not checked yet";
  const day = iso.slice(0, 10);
  return `Last checked ${day}`;
}

/** Admin review of weekly official stakes reads. Hidden unless stakesSync is true. */
export default function StakesSyncPage() {
  const { user } = useAuth();
  const { flags, ready } = useFeatureGate();
  const [sources, setSources] = useState<Source[] | null>(null);
  const [proposals, setProposals] = useState<Proposal[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [trackSlug, setTrackSlug] = useState("");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [sourceType, setSourceType] = useState<"pdf" | "page">("pdf");

  const open = flags.stakesSync && canUse(user, "admin");

  function load() {
    setError("");
    return Promise.all([
      api.get<{ sources: Source[] }>("/api/admin/stakes-sync/sources"),
      api.get<{ proposals: Proposal[] }>("/api/admin/stakes-sync/proposals"),
    ])
      .then(([sourceBody, proposalBody]) => {
        setSources(sourceBody.sources);
        setProposals(proposalBody.proposals);
      })
      .catch((reason) => {
        setSources([]);
        setProposals([]);
        setError(reason instanceof ApiError ? reason.message : "Stakes sync couldn't be loaded.");
      });
  }

  useEffect(() => {
    if (!ready || !open) return;
    void load();
  }, [ready, open]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
      await load();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "That didn't go through.");
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return <PageLoading />;
  if (!open) return <StatusPage kind="not-found" />;

  const groups = new Map<string, Proposal[]>();
  for (const proposal of proposals ?? []) {
    const list = groups.get(proposal.trackSlug) ?? [];
    list.push(proposal);
    groups.set(proposal.trackSlug, list);
  }

  return (
    <div className="nom nom-sync">
      <h1>Stakes sync</h1>
      <p className="nom-sync-lead">Official track books, checked weekly. Nothing is published until you approve it.</p>
      {error ? (
        <p className="nom-error" role="alert">
          {error}
        </p>
      ) : null}

      <section className="nom-sync-track" aria-labelledby="nom-sync-review">
        <h2 id="nom-sync-review">Changes to review</h2>
        {!proposals ? <p role="status">Loading changes…</p> : null}
        {proposals && proposals.length === 0 ? <p>No changes are waiting.</p> : null}
        <div className="nom-sync-review">
          {[...groups.entries()].map(([slug, rows]) => (
            <div key={slug} className="nom-sync-track">
              <button type="button" className="nom-btn nom-sync-save" disabled={busy} onClick={() => void run(() => api.post("/api/admin/stakes-sync/proposals/approve", { trackSlug: slug }))}>
                Approve all for {slug}
              </button>
              {rows.map((proposal) => (
                <article key={proposal.id} className="nom-sync-card">
                  <p className="nom-sync-kind">
                    {proposal.kind}
                    {proposal.lowConfidence ? " · low confidence" : ""}
                  </p>
                  <h3>{proposal.name}</h3>
                  {Object.entries(proposal.changes).map(([field, change]) => (
                    <p key={field} className="nom-sync-change">
                      <small>{LABELS[field] ?? field}</small>
                      {shown(field, change.before)} → {shown(field, change.after)}
                    </p>
                  ))}
                  {proposal.excerpt ? <p className="nom-sync-excerpt">{proposal.excerpt}</p> : null}
                  {proposal.page ? <p>Page {proposal.page}</p> : null}
                  {proposal.sourceUrl ? (
                    <a href={proposal.sourceUrl} target="_blank" rel="noreferrer">
                      {proposal.sourceTitle || "Source"}
                    </a>
                  ) : null}
                  <div className="nom-sync-actions">
                    <button type="button" className="nom-btn nom-sync-save" disabled={busy} onClick={() => void run(() => api.post(`/api/admin/stakes-sync/proposals/${proposal.id}/approve`, {}))}>
                      Approve
                    </button>
                    <button type="button" className="nom-btn" disabled={busy} onClick={() => void run(() => api.post(`/api/admin/stakes-sync/proposals/${proposal.id}/reject`, {}))}>
                      Reject
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="nom-sync-sources">
        <h2 id="nom-sync-sources">Sources</h2>
        <div className="nom-sync-actions">
          <button type="button" className="nom-btn" disabled={busy} onClick={() => void run(() => api.post("/api/admin/stakes-sync/run", {}))}>
            Run now
          </button>
        </div>
        <div className="nom-sync-sources">
          {(sources ?? []).map((source) => (
            <article key={source.id} className="nom-sync-source">
              <h3>{source.title}</h3>
              <p>
                {source.trackSlug} · {source.sourceType} · {source.active ? source.lastStatus || "waiting" : "off"}
              </p>
              <p>{when(source.lastCheckedAt)}</p>
              <a href={source.url} target="_blank" rel="noreferrer">
                Open source
              </a>
              {source.active ? (
                <button
                  type="button"
                  className="nom-btn"
                  disabled={busy}
                  onClick={() =>
                    void run(() =>
                      api.patch(`/api/admin/stakes-sync/sources/${source.id}`, {
                        trackSlug: source.trackSlug,
                        url: source.url,
                        sourceType: source.sourceType,
                        title: source.title,
                        active: false,
                      }),
                    )
                  }
                >
                  Deactivate
                </button>
              ) : null}
            </article>
          ))}
          <form
            className="nom-sync-add"
            onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                await api.post("/api/admin/stakes-sync/sources", { trackSlug, url, sourceType, title });
                setTrackSlug("");
                setTitle("");
                setUrl("");
              });
            }}
          >
            <h3>Add a source</h3>
            <label>
              Track
              <input value={trackSlug} maxLength={80} placeholder="wyoming-downs" onChange={(event) => setTrackSlug(event.target.value)} />
            </label>
            <label>
              Title
              <input value={title} maxLength={160} onChange={(event) => setTitle(event.target.value)} />
            </label>
            <label>
              URL
              <input value={url} inputMode="url" placeholder="https://" onChange={(event) => setUrl(event.target.value)} />
            </label>
            <div className="nom-sync-types" role="group" aria-label="Source type">
              <button type="button" aria-pressed={sourceType === "pdf"} onClick={() => setSourceType("pdf")}>
                PDF
              </button>
              <button type="button" aria-pressed={sourceType === "page"} onClick={() => setSourceType("page")}>
                Page
              </button>
            </div>
            <button type="submit" className="nom-btn nom-sync-save" disabled={busy || !trackSlug.trim() || !title.trim() || !url.trim()}>
              Add source
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
