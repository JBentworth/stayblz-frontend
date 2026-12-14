import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { stallionsApi } from "./api";
import { breedLabel } from "./options";
import { ListedByBadge } from "./listing";
import StallionAdminNav from "./StallionAdminNav";
import StallionsNav from "./StallionsNav";
import type { StallionCard } from "./types";

const STATUS: Record<string, string> = { draft: "Draft", hidden: "Hidden", published: "Published" };

/** Drafts and hidden listings posted by Stayblz, 50 a page. */
export default function UnclaimedAdmin() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const page = /^\d+$/.test(params.get("page") ?? "") ? Number(params.get("page")) : 0;
  const [draft, setDraft] = useState(q);
  const [state, setState] = useState<{ loading: boolean; error: string; stallions: StallionCard[]; total: number; more: boolean }>({
    loading: true,
    error: "",
    stallions: [],
    total: 0,
    more: false,
  });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    setDraft(q);
  }, [q]);

  useEffect(() => {
    const c = new AbortController();
    setState((s) => ({ ...s, loading: true, error: "" }));
    stallionsApi
      .unclaimed({ q, page }, c.signal)
      .then((data) => {
        if (!c.signal.aborted) setState({ loading: false, error: "", stallions: data.stallions ?? [], total: data.total ?? 0, more: !!data.more });
      })
      .catch((e) => {
        if (!c.signal.aborted) setState((s) => ({ ...s, loading: false, error: e instanceof Error ? e.message : "These listings couldn't be loaded." }));
      });
    return () => c.abort();
  }, [q, page, version]);

  function search(e: FormEvent) {
    e.preventDefault();
    const next = new URLSearchParams();
    if (draft.trim()) next.set("q", draft.trim());
    setParams(next, { replace: true });
  }

  function go(nextPage: number) {
    const next = new URLSearchParams(params);
    if (nextPage > 0) next.set("page", String(nextPage));
    else next.delete("page");
    setParams(next, { replace: true });
  }

  return (
    <div className="st-page">
      <StallionsNav signedIn title="Unclaimed listings" lead="Drafts and hidden stallions posted by Stayblz from public farm information. 50 at a time." />
      <StallionAdminNav />
      <form className="st-toolbar" onSubmit={search}>
        <label className="st-field st-inline">
          <span>Search</span>
          <input value={draft} placeholder="Name, farm or registration" onChange={(e) => setDraft(e.target.value)} />
        </label>
        <button type="submit" className="btn btn-quiet">
          Search
        </button>
      </form>
      {state.loading && !state.stallions.length ? (
        <p className="st-count-line" role="status">
          Loading…
        </p>
      ) : state.error && !state.stallions.length ? (
        <div className="st-empty gx-glass" role="alert">
          <h2>These listings couldn't be loaded.</h2>
          <p>{state.error}</p>
          <button type="button" className="btn btn-quiet" onClick={() => setVersion((v) => v + 1)}>
            Try again
          </button>
        </div>
      ) : !state.stallions.length ? (
        <div className="st-empty gx-glass">
          <h2>{q ? "No unclaimed listings match that search." : "No unclaimed listings."}</h2>
          <p>
            Post one from <Link to="/stallions/manage/new">List a stallion</Link>, or <Link to="/stallions/admin/import">import a roster</Link>.
          </p>
        </div>
      ) : (
        <>
          <p className="st-count-line" role="status">
            {state.loading ? "Updating…" : <strong>{state.total.toLocaleString("en-US")} {state.total === 1 ? "listing" : "listings"}</strong>}
          </p>
          <div className="st-table-wrap">
            <table className="st-table">
              <thead>
                <tr>
                  <th>Stallion</th>
                  <th>Farm</th>
                  <th>Breed</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {state.stallions.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <Link to={`/stallions/${s.id}`}>{s.name}</Link> <ListedByBadge listedBy={s.listedBy} />
                    </td>
                    <td>{s.farmContact?.id ? <Link to={`/stallions/farms/${s.farmContact.id}`}>{s.farm || s.farmContact.name}</Link> : s.farm}</td>
                    <td>{breedLabel(s.breed) || "Breed not set"}</td>
                    <td>{STATUS[s.status] ?? s.status}</td>
                    <td>
                      <Link to={`/stallions/manage/${s.id}`}>Edit</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="st-actions">
            <button type="button" className="btn btn-quiet" disabled={page === 0 || state.loading} onClick={() => go(page - 1)}>
              Previous
            </button>
            <span className="st-muted">Page {page + 1}</span>
            <button type="button" className="btn btn-quiet" disabled={!state.more || state.loading} onClick={() => go(page + 1)}>
              Next
            </button>
          </div>
        </>
      )}
    </div>
  );
}
