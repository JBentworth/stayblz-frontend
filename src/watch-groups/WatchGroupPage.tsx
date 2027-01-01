import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ApiError } from "../api";
import { formatUsdInput, money, parseUsdInput, watchGroupsApi, type WatchComment, type WatchGroup, type WatchHorse } from "./api";
import GroupChat from "./GroupChat";
import HorseSearchField, { type HorsePick } from "./HorseSearchField";
import InvitePanel from "./InvitePanel";
import "./watch-groups.css";

export default function WatchGroupPage() {
  const { id = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const sort = params.get("sort") || "priority";
  const openHorse = params.get("horse");
  const [group, setGroup] = useState<WatchGroup | null>(null);
  const [error, setError] = useState("");
  const [rename, setRename] = useState("");
  const [horseName, setHorseName] = useState("");
  const [horsePick, setHorsePick] = useState<HorsePick | null>(null);
  const [target, setTarget] = useState("$20,000");
  const [comment, setComment] = useState("");

  const load = () => {
    const controller = new AbortController();
    void watchGroupsApi.get(id, sort, controller.signal).then((answer) => {
      setGroup(answer.group);
      setRename(answer.group.name);
      setError("");
    }).catch((err: unknown) => setError(err instanceof ApiError ? err.message : "This group could not be loaded."));
    return controller;
  };

  useEffect(() => {
    const controller = load();
    return () => controller.abort();
  }, [id, sort]);

  const horses = group?.horses ?? [];
  const tagged = useMemo(() => horses.filter((horse) => horse.atOrBelowTarget), [horses]);

  if (!group && !error) return <div className="wg-page"><p className="wg-note">Loading group…</p></div>;
  if (!group) return <div className="wg-page"><p className="wg-error">{error}</p><Link className="wg-back" to="/watch-groups">All groups</Link></div>;

  return (
    <div className="wg-page">
      <header className="wg-head">
        <Link className="wg-back" to="/watch-groups">All groups</Link>
        <div className="wg-head-row">
          <div>
            <p className="wg-kicker">Watch group</p>
            <h1>{group.name}</h1>
            <p className="wg-note">{group.members.length} member{group.members.length === 1 ? "" : "s"}</p>
            <p className="wg-note">Alerts when a horse is entered or listed for sale.</p>
          </div>
        </div>
        <nav className="wg-jump" aria-label="Group sections">
          <a href="#horses">Horses</a>
          <a href="#members">Members</a>
          <a href="#chat">Chat</a>
        </nav>
      </header>

      {tagged.length ? (
        <section className="gx-glass wg-card" aria-label="In for a tag at or below target">
          <h2>In for a tag at or below target</h2>
          {tagged.map((horse) => <HorseCard key={horse.id} groupId={group.id} horse={horse} open={openHorse === horse.id} onChanged={load} />)}
        </section>
      ) : null}

      <section className="gx-glass wg-card" id="horses">
        <h2>Horses</h2>
        <div className="wg-sort">
          <label className="wg-field">
            Sort
            <select value={sort} onChange={(event) => {
              const next = new URLSearchParams(params);
              next.set("sort", event.target.value);
              setParams(next);
            }}>
              <option value="priority">Tag first</option>
              <option value="date">Race date</option>
              <option value="claim">Claiming price</option>
              <option value="target">Target price</option>
              <option value="name">Name</option>
            </select>
          </label>
        </div>
        <div className="wg-list">
          {horses.filter((horse) => !horse.atOrBelowTarget).map((horse) => (
            <HorseCard key={horse.id} groupId={group.id} horse={horse} open={openHorse === horse.id} onChanged={load} />
          ))}
          {horses.length === 0 ? <p className="wg-note">No horses yet. Search for a horse below, or add one from a horse page.</p> : null}
        </div>
      </section>

      <section className="gx-glass wg-card">
        <h2>Add a horse</h2>
        <p className="wg-note">Search Stayblz, set a target claim price, and add a note if you want.</p>
        <form
          className="wg-form"
          onSubmit={(event) => {
            event.preventDefault();
            const price = parseUsdInput(target);
            const pick = horsePick && horsePick.horseName === horseName.trim()
              ? horsePick
              : { horseName: horseName.trim(), horseKey: `gallops|${horseName.trim().toLowerCase()}`, code: "gallops" };
            void watchGroupsApi.addHorse(group.id, {
              horseName: pick.horseName,
              horseKey: pick.horseKey,
              code: pick.code,
              targetClaimUsd: price,
              comment: comment.trim() || undefined,
            }).then(() => {
              setHorseName("");
              setHorsePick(null);
              setComment("");
              load();
            }).catch((err: unknown) => setError(err instanceof ApiError ? err.message : "The horse could not be added."));
          }}
        >
          <HorseSearchField
            value={horseName}
            onChange={(value) => {
              setHorseName(value);
              setHorsePick(null);
            }}
            onPick={(pick) => {
              setHorsePick(pick);
              setHorseName(pick.horseName);
            }}
          />
          <label>
            Target max claim price
            <input
              inputMode="numeric"
              value={target}
              onChange={(event) => setTarget(formatUsdInput(event.target.value))}
              placeholder="$20,000"
            />
          </label>
          <label>
            Reasoning (optional)
            <textarea value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Why this horse is on the list" />
          </label>
          <button className="btn-primary" type="submit" disabled={!horseName.trim()}>Add horse</button>
        </form>
      </section>

      <section className="gx-glass wg-card" id="members">
        <h2>Members</h2>
        <ul className="wg-list">
          {group.members.map((member) => (
            <li key={member.userId} className="wg-row">
              <span>
                <strong>{member.name}</strong>
                <span className="wg-meta">{member.role}</span>
              </span>
              {group.role === "owner" && member.role !== "owner" ? (
                <button type="button" className="btn-quiet" onClick={() => void watchGroupsApi.removeMember(group.id, member.userId).then(load)}>Remove</button>
              ) : null}
            </li>
          ))}
        </ul>
        <InvitePanel group={group} onChanged={load} />
      </section>

      <section className="gx-glass wg-card" id="chat">
        <h2>Chat</h2>
        <GroupChat groupId={group.id} />
      </section>

      {group.role === "owner" ? (
        <section className="gx-glass wg-card">
          <h2>Owner tools</h2>
          <form className="wg-form" onSubmit={(event) => {
            event.preventDefault();
            void watchGroupsApi.rename(group.id, rename).then(load);
          }}>
            <label>Rename<input value={rename} onChange={(event) => setRename(event.target.value)} /></label>
            <button className="btn-quiet" type="submit">Save name</button>
          </form>
          <button type="button" className="btn-danger" onClick={() => {
            if (window.confirm("Delete this group?")) void watchGroupsApi.remove(group.id).then(() => navigate("/watch-groups"));
          }}>Delete group</button>
        </section>
      ) : null}
      {error ? <p className="wg-error">{error}</p> : null}
      <p className="wg-note">{group.salesNote}</p>
    </div>
  );
}

function HorseCard({ groupId, horse, open, onChanged }: { groupId: string; horse: WatchHorse; open: boolean; onChanged: () => void }) {
  const [comments, setComments] = useState<WatchComment[]>([]);
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [target, setTarget] = useState(horse.targetClaimUsd != null ? formatUsdInput(String(horse.targetClaimUsd)) : "");
  const entry = horse.nextEntry;

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    void watchGroupsApi.comments(groupId, horse.id, controller.signal).then((answer) => setComments(answer.comments));
    return () => controller.abort();
  }, [groupId, horse.id, open]);

  return (
    <article className={`wg-horse${horse.atOrBelowTarget ? " is-tag" : ""}`}>
      <div className="wg-head-row">
        <div>
          <h2><Link to={horse.horsePath}>{horse.horseName}</Link></h2>
          <p className="wg-meta">Added by {horse.addedBy} · {new Date(horse.addedAt).toLocaleString()}</p>
        </div>
        {horse.atOrBelowTarget ? <span className="wg-pill">In for a tag</span> : null}
      </div>
      <div className="wg-meta">
        <span>Target {money(horse.targetClaimUsd)}</span>
        <span>Last claim {money(horse.lastClaimingUsd)}</span>
        {entry ? <span>{entry.raceDate} · {entry.track}{entry.raceNumber ? ` · R${entry.raceNumber}` : ""} · {money(entry.claimingPrice)}{entry.postTime ? ` · ${entry.postTime}` : ""}</span> : <span>No upcoming entry stored</span>}
      </div>
      {entry?.highlights?.length ? <p className="wg-note">{entry.highlights.join(" · ")}</p> : null}
      {horse.saleHit ? <p className="wg-note">Sale: <Link to={horse.saleHit.path}>{horse.saleHit.saleName}</Link>{horse.saleHit.hip ? ` · Hip ${horse.saleHit.hip}` : ""}</p> : null}
      {entry?.racePath ? <Link to={entry.racePath}>Open race</Link> : null}
      <form className="wg-form" onSubmit={(event) => {
        event.preventDefault();
        void watchGroupsApi.updateHorse(groupId, horse.id, parseUsdInput(target)).then(onChanged);
      }}>
        <label>Target max claim<input inputMode="numeric" value={target} onChange={(event) => setTarget(formatUsdInput(event.target.value))} /></label>
        <button className="btn-quiet" type="submit">Save target</button>
      </form>
      <details open={open}>
        <summary>Comments</summary>
        <div className="wg-comments">
          {comments.map((item) => (
            <div key={item.id} className={`wg-comment${item.parentId ? " is-reply" : ""}`}>
              <strong>{item.authorName}</strong>
              <p>{item.body}</p>
              <button type="button" className="btn-quiet" onClick={() => setReplyTo(item.id)}>Reply</button>
            </div>
          ))}
        </div>
        <form className="wg-form" onSubmit={(event) => {
          event.preventDefault();
          void watchGroupsApi.addComment(groupId, horse.id, body, replyTo).then(() => {
            setBody("");
            setReplyTo(null);
            return watchGroupsApi.comments(groupId, horse.id);
          }).then((answer) => setComments(answer.comments));
        }}>
          <label>{replyTo ? "Reply" : "Comment"}<textarea value={body} onChange={(event) => setBody(event.target.value)} /></label>
          <button className="btn-primary" type="submit" disabled={!body.trim()}>Post</button>
        </form>
      </details>
    </article>
  );
}
