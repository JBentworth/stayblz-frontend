import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../api";
import { watchGroupsApi, type WatchGroupSummary } from "./api";
import "./watch-groups.css";

export default function WatchGroupsPage() {
  const [groups, setGroups] = useState<WatchGroupSummary[] | null>(null);
  const [name, setName] = useState("Pinhooking");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => {
    const controller = new AbortController();
    void watchGroupsApi.list(controller.signal).then((answer) => setGroups(answer.groups)).catch((err: unknown) => {
      setError(err instanceof ApiError ? err.message : "Groups could not be loaded.");
      setGroups([]);
    });
    return controller;
  };

  useEffect(() => {
    const controller = load();
    return () => controller.abort();
  }, []);

  return (
    <div className="wg-page">
      <header className="wg-head">
        <div>
          <p className="wg-kicker">Private lists</p>
          <h1>Watch groups</h1>
          <p className="wg-note">Share mares with your partners, set a target claim price, and get an alert when one is entered or listed for sale.</p>
        </div>
      </header>
      <section className="gx-glass wg-card">
        <form
          className="wg-form"
          onSubmit={(event) => {
            event.preventDefault();
            setBusy(true);
            setError("");
            void watchGroupsApi.create(name).then(() => {
              setName("");
              load();
            }).catch((err: unknown) => {
              setError(err instanceof ApiError ? err.message : "The group could not be created.");
            }).finally(() => setBusy(false));
          }}
        >
          <label>
            New group name
            <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} />
          </label>
          <button className="btn-primary" type="submit" disabled={busy || !name.trim()}>{busy ? "Creating…" : "Create group"}</button>
        </form>
        {error ? <p className="wg-error">{error}</p> : null}
      </section>
      <section className="wg-list" aria-label="Your groups">
        {groups == null ? <p className="wg-note">Loading groups…</p> : null}
        {groups?.length === 0 ? <p className="wg-note">No groups yet. Create one for pinhooking or claiming.</p> : null}
        {groups?.map((group) => (
          <Link key={group.id} className="wg-row" to={`/watch-groups/${group.id}`}>
            <span>
              <strong>{group.name}</strong>
              <span className="wg-meta">{group.horseCount} horse{group.horseCount === 1 ? "" : "s"} · {group.role}</span>
            </span>
            {group.tagCount ? <span className="wg-pill">{group.tagCount} in for a tag</span> : <span className="wg-pill">Open</span>}
          </Link>
        ))}
      </section>
    </div>
  );
}
