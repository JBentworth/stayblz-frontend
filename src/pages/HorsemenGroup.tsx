import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { useFeatureGate } from "../features/flags";
import { horsemenApi, type GroupPage } from "../horsemen/api";
import PageLoading from "../components/ui/PageLoading";
import StatusPage from "../components/status/StatusPage";
import "../horsemen/horsemen.css";

export default function HorsemenGroup() {
  const { id = "" } = useParams();
  const { flags, ready } = useFeatureGate();
  const [page, setPage] = useState<GroupPage | null>(null);
  const [error, setError] = useState("");
  const [post, setPost] = useState("");
  const [tab, setTab] = useState<"feed" | "members" | "meetings">("feed");

  const load = () => {
    setError("");
    horsemenApi.group(id).then(setPage).catch((reason) => setError(reason instanceof Error ? reason.message : "The group could not be loaded."));
  };

  useEffect(() => {
    if (ready && flags.horsemenHub && id) load();
  }, [ready, flags.horsemenHub, id]);

  if (!ready) return <PageLoading />;
  if (!flags.horsemenHub) return <StatusPage kind="not-found" />;
  if (!page && !error) return <PageLoading />;

  const group = page?.group;
  const member = group?.membership?.status === "active";
  const manager = member && (group?.membership?.role === "owner" || group?.membership?.role === "admin");

  return (
    <div className="hh">
      <p><Link to="/horsemen">Horsemen&apos;s Hub</Link></p>
      {error && (
        <section className="hh-card gx-glass">
          <p className="hh-error">{error}</p>
          <button type="button" className="hh-quiet" onClick={load}>Try again</button>
        </section>
      )}
      {group && page && (
        <>
          <header className="hh-hero gx-glass">
            <span className="hh-kicker">{group.visibility === "private" ? "Private group" : "Open group"}</span>
            <h1>{group.name}<span>.</span></h1>
            <p className="hh-lead">{group.description || "A horsemen's group on Stayblz."}</p>
            <p className="hh-muted">{[group.region, group.track, group.discipline, group.interest, `${group.memberCount} members`].filter(Boolean).join(" · ")}</p>
            <div className="hh-actions" style={{ marginTop: 14 }}>
              {!group.membership && <button type="button" className="hh-primary" onClick={() => horsemenApi.join(id).then(load)}>{group.visibility === "private" ? "Ask to join" : "Join group"}</button>}
              {group.membership?.status === "pending" && <span className="hh-muted">Your request is waiting for an admin.</span>}
              {member && group.conversationId && <Link className="hh-primary" to={`/messages/${group.conversationId}`} style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Open group chat</Link>}
              {member && group.membership?.role !== "owner" && <button type="button" className="hh-quiet" onClick={() => horsemenApi.leave(id).then(load)}>Leave group</button>}
            </div>
          </header>

          {member && (
            <>
              <div className="hh-tabs" role="tablist" aria-label="Group sections">
                {(["feed", "members", "meetings"] as const).map((item) => (
                  <button key={item} type="button" className="hh-chip" aria-pressed={tab === item} onClick={() => setTab(item)}>
                    {item === "feed" ? "Feed" : item === "members" ? "Members" : "Meetings and polls"}
                  </button>
                ))}
              </div>

              {tab === "feed" && (
                <section className="hh-card gx-glass">
                  <h2>Group feed</h2>
                  <form className="hh-form" style={{ margin: "12px 0" }} onSubmit={(event: FormEvent) => {
                    event.preventDefault();
                    horsemenApi.post(id, post).then(() => { setPost(""); load(); });
                  }}>
                    <label className="hh-field">Post<textarea value={post} onChange={(event) => setPost(event.target.value)} rows={3} maxLength={2000} /></label>
                    <button type="submit" className="hh-primary">Post</button>
                  </form>
                  <div className="hh-list">
                    {page.posts.length === 0 && <p className="hh-muted">No posts yet.</p>}
                    {page.posts.map((item) => (
                      <article className="hh-row" key={item.id}>
                        <div>
                          <strong>{item.authorName}</strong>
                          <p>{item.body}</p>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              )}

              {tab === "members" && (
                <section className="hh-card gx-glass">
                  <h2>Members</h2>
                  <div className="hh-list" style={{ marginTop: 12 }}>
                    {page.members.map((person) => (
                      <div className="hh-row" key={person.id}>
                        <div>
                          <strong>{person.name}</strong>
                          <span className="hh-meta">{person.role}{person.city ? ` · ${person.city}` : ""}</span>
                        </div>
                        {group.membership?.role === "owner" && person.role !== "owner" && (
                          <button type="button" className="hh-quiet" onClick={() => horsemenApi.setRole(id, person.id, person.role === "admin" ? "member" : "admin").then(load)}>
                            {person.role === "admin" ? "Make member" : "Make admin"}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  {manager && page.requests.length > 0 && (
                    <>
                      <h2 style={{ marginTop: 18 }}>Requests</h2>
                      <div className="hh-list" style={{ marginTop: 12 }}>
                        {page.requests.map((person) => (
                          <div className="hh-row" key={person.id}>
                            <strong>{person.name}</strong>
                            <div className="hh-actions">
                              <button type="button" className="hh-primary" onClick={() => horsemenApi.decide(id, person.id, true).then(load)}>Accept</button>
                              <button type="button" className="hh-quiet" onClick={() => horsemenApi.decide(id, person.id, false).then(load)}>Decline</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </section>
              )}

              {tab === "meetings" && (
                <section className="hh-card gx-glass">
                  <h2>Meetings</h2>
                  <div className="hh-list" style={{ margin: "12px 0" }}>
                    {page.events.length === 0 && <p className="hh-muted">No meetings yet.</p>}
                    {page.events.map((event) => (
                      <div className="hh-row" key={event.id}>
                        <div>
                          <strong>{event.title}</strong>
                          <span className="hh-meta">{new Date(event.startsAt).toLocaleString()}{event.location ? ` · ${event.location}` : ""}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  {manager && <MeetingForm groupId={id} onSaved={load} />}
                  <h2 style={{ marginTop: 18 }}>Polls</h2>
                  <div className="hh-list" style={{ marginTop: 12 }}>
                    {page.polls.map((poll) => (
                      <div key={poll.id}>
                        <strong>{poll.question}</strong>
                        <div className="hh-list" style={{ marginTop: 8 }}>
                          {poll.options.map((option) => (
                            <button key={option.id} type="button" className="hh-quiet" aria-pressed={poll.myOptionId === option.id} onClick={() => horsemenApi.vote(id, poll.id, option.id).then(load)}>
                              {option.label} · {option.votes}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  {manager && <PollForm groupId={id} onSaved={load} />}
                </section>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

function MeetingForm({ groupId, onSaved }: { groupId: string; onSaved: () => void }) {
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [location, setLocation] = useState("");
  return (
    <form className="hh-form" onSubmit={(event) => {
      event.preventDefault();
      horsemenApi.event(groupId, { title, startsAt: new Date(startsAt).toISOString(), location }).then(onSaved);
    }}>
      <label className="hh-field">Meeting<input value={title} onChange={(event) => setTitle(event.target.value)} required /></label>
      <label className="hh-field">When<input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} required /></label>
      <label className="hh-field">Where<input value={location} onChange={(event) => setLocation(event.target.value)} /></label>
      <button type="submit" className="hh-quiet">Add meeting</button>
    </form>
  );
}

function PollForm({ groupId, onSaved }: { groupId: string; onSaved: () => void }) {
  const [question, setQuestion] = useState("");
  const [choices, setChoices] = useState("Yes\nNo");
  return (
    <form className="hh-form" style={{ marginTop: 12 }} onSubmit={(event) => {
      event.preventDefault();
      horsemenApi.poll(groupId, question, choices.split("\n").map((line) => line.trim()).filter(Boolean)).then(onSaved);
    }}>
      <label className="hh-field">Poll question<input value={question} onChange={(event) => setQuestion(event.target.value)} required /></label>
      <label className="hh-field">Choices, one per line<textarea value={choices} onChange={(event) => setChoices(event.target.value)} rows={3} /></label>
      <button type="submit" className="hh-quiet">Start poll</button>
    </form>
  );
}
