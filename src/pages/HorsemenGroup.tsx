import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { useFeatureGate } from "../features/flags";
import { horsemenApi, type GroupPage } from "../horsemen/api";
import { HorsemenGate, Segmented, groupStatus } from "../horsemen/ui";
import PageLoading from "../components/ui/PageLoading";
import "../horsemen/horsemen.css";

export default function HorsemenGroup() {
  const { id = "" } = useParams();
  const { flags, ready } = useFeatureGate();
  const [page, setPage] = useState<GroupPage | null>(null);
  const [error, setError] = useState("");
  const [post, setPost] = useState("");
  const [tab, setTab] = useState<"notes" | "members" | "meetings" | "dues">("notes");
  const [announce, setAnnounce] = useState("");
  const [callError, setCallError] = useState("");

  const load = () => {
    setError("");
    horsemenApi.group(id).then(setPage).catch((reason) => setError(reason instanceof Error ? reason.message : "The group could not be loaded."));
  };

  useEffect(() => {
    if (ready && flags.horsemenHub && id) load();
  }, [ready, flags.horsemenHub, id]);

  const group = page?.group;
  const member = group?.membership?.status === "active";
  const manager = member && (group?.membership?.role === "owner" || group?.membership?.role === "admin");
  const status = group ? groupStatus(group) : null;

  return (
    <HorsemenGate>
      <div className="hh">
        <Link className="hh-back" to="/horsemen/groups">My groups</Link>
        {error && (
          <section className="hh-card gx-glass hh-empty">
            <p className="hh-error">{error}</p>
            <button type="button" className="btn btn-quiet" onClick={load}>Try again</button>
          </section>
        )}
        {!page && !error && <PageLoading />}
        {group && page && status && (
          <>
            <header className="hh-hero gx-glass">
              <div className="hh-actions">
                <span className={`hh-status ${status.tone}`}>{status.label}</span>
                {group.kind === "association" && <span className="hh-status is-joined">Association</span>}
                {group.verified && <span className="hh-status is-open">Verified</span>}
              </div>
              <h1>{group.name}<span>.</span></h1>
              <p className="hh-lead">{group.about || group.description || "A horsemen's group."}</p>
              {group.kind === "association" && (group.contactEmail || group.contactPhone || group.website) && (
                <p className="hh-contact">
                  {[group.contactEmail, group.contactPhone, group.website].filter(Boolean).map((item) => <span key={item}>{item}</span>)}
                </p>
              )}
              <p className="hh-muted">{[group.region, group.track, `${group.memberCount} members`].filter(Boolean).join(" · ")}</p>
              <div className="hh-actions" style={{ marginTop: 14 }}>
                {!group.membership && (
                  <button type="button" className="btn btn-primary" onClick={() => horsemenApi.join(id).then(load)}>
                    {group.visibility === "private" ? "Ask to join" : "Join group"}
                  </button>
                )}
                {group.membership?.status === "pending" && <p className="hh-muted">Your request is waiting for an admin.</p>}
                {member && group.conversationId && (
                  <Link className="btn btn-primary" to={`/messages/${group.conversationId}`}>Open chat</Link>
                )}
                {member && flags.horsemenVideo && (
                  group.callCode ? (
                    <Link className="btn btn-quiet" to={`/paddock/${group.callCode}`}>Join call</Link>
                  ) : (
                    <button type="button" className="btn btn-quiet" onClick={() => {
                      setCallError("");
                      horsemenApi.startCall(id).then((started) => { window.location.assign(started.path); }).catch((reason) => setCallError(reason instanceof Error ? reason.message : "The call could not start."));
                    }}>Start video call</button>
                  )
                )}
                {member && group.membership?.role !== "owner" && (
                  <button type="button" className="btn btn-quiet" onClick={() => horsemenApi.leave(id).then(load)}>Leave group</button>
                )}
              </div>
              {member && group.conversationId && <p className="hh-muted" style={{ marginTop: 8 }}>Chat opens in Stayblz Chat. A video call uses Stayblz Paddock and holds up to 12 people.</p>}
              {callError && <p className="hh-error">{callError}</p>}
              {(page.announcements ?? []).length > 0 && (
                <div className="hh-list" style={{ marginTop: 14 }}>
                  {(page.announcements ?? []).map((item) => (
                    <article className="hh-announce" key={item.id}>
                      <strong>Announcement</strong>
                      <p>{item.body}</p>
                      <span className="hh-meta">{item.authorName}</span>
                    </article>
                  ))}
                </div>
              )}
            </header>

            {group.kind === "association" && !member && page.members.length > 0 && (
              <section className="hh-card gx-glass">
                <h2>Officers</h2>
                <div className="hh-list" style={{ marginTop: 12 }}>
                  {page.members.map((person) => (
                    <div className="hh-row" key={person.id}>
                      <div>
                        <strong>{person.name}</strong>
                        <span className="hh-meta">{person.role}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {member && (
              <>
                <Segmented
                  label="Group sections"
                  value={tab}
                  onChange={(value) => setTab(value as typeof tab)}
                  options={[
                    { value: "notes", label: "Notes" },
                    { value: "members", label: "Members" },
                    { value: "meetings", label: "Meetings" },
                    ...(group.kind === "association" ? [{ value: "dues", label: "Dues" }] : []),
                  ]}
                />

                {tab === "notes" && manager && group.kind === "association" && (
                  <form className="hh-card gx-glass hh-form" onSubmit={(event: FormEvent) => {
                    event.preventDefault();
                    horsemenApi.announce(id, announce).then(() => { setAnnounce(""); load(); });
                  }}>
                    <h2>Announcement</h2>
                    <label className="hh-field">Message<textarea value={announce} onChange={(event) => setAnnounce(event.target.value)} rows={3} maxLength={2000} /></label>
                    <button type="submit" className="btn btn-quiet">Post announcement</button>
                  </form>
                )}

                {tab === "dues" && page.dues && (
                  <section className="hh-card gx-glass">
                    <h2>Dues</h2>
                    <p className="hh-lead">{page.dues.amountCents == null ? "No dues amount is set." : `${money(page.dues.amountCents)} ${page.dues.interval === "monthly" ? "each month" : "each year"}`}</p>
                    <p className="hh-muted">{page.dues.paid ? "You are marked paid for this period." : "You are not marked paid for this period."}</p>
                    <p className="hh-muted">{page.dues.onlinePayNote}</p>
                    {page.dues.members && (
                      <div className="hh-list" style={{ marginTop: 12 }}>
                        {page.dues.members.map((person) => (
                          <label className="hh-switch-row" key={person.id}>
                            <span>{person.name}</span>
                            <input type="checkbox" checked={person.paid} onChange={(event) => horsemenApi.markDues(id, person.id, event.target.checked).then(load)} />
                          </label>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {tab === "notes" && (
                  <section className="hh-card gx-glass">
                    <h2>Notes</h2>
                    <p className="hh-muted">Short notes for the group. Conversation stays in chat.</p>
                    <form className="hh-form" style={{ margin: "12px 0" }} onSubmit={(event: FormEvent) => {
                      event.preventDefault();
                      horsemenApi.post(id, post).then(() => { setPost(""); load(); });
                    }}>
                      <label className="hh-field">Note<textarea value={post} onChange={(event) => setPost(event.target.value)} rows={3} maxLength={2000} /></label>
                      <button type="submit" className="btn btn-quiet">Add note</button>
                    </form>
                    <div className="hh-list">
                      {page.posts.length === 0 && <p className="hh-muted">No notes yet.</p>}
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
                            <button type="button" className="btn btn-quiet" onClick={() => horsemenApi.setRole(id, person.id, person.role === "admin" ? "member" : "admin").then(load)}>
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
                                <button type="button" className="btn btn-primary" onClick={() => horsemenApi.decide(id, person.id, true).then(load)}>Accept</button>
                                <button type="button" className="btn btn-quiet" onClick={() => horsemenApi.decide(id, person.id, false).then(load)}>Decline</button>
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
                            <span className="hh-meta">{whenLabel(event.startsAt)}{event.location ? ` · ${event.location}` : ""}</span>
                            {event.callCode && flags.horsemenVideo && <Link className="btn btn-quiet" to={`/paddock/${event.callCode}`}>Join call</Link>}
                          </div>
                        </div>
                      ))}
                    </div>
                    {manager && <MeetingForm groupId={id} onSaved={load} />}
                    <h2 style={{ marginTop: 18 }}>Polls</h2>
                    <div className="hh-list" style={{ marginTop: 12 }}>
                      {page.polls.length === 0 && <p className="hh-muted">No polls yet.</p>}
                      {page.polls.map((poll) => (
                        <div key={poll.id}>
                          <strong>{poll.question}</strong>
                          <div className="hh-list" style={{ marginTop: 8 }}>
                            {poll.options.map((option) => (
                              <label className="hh-switch-row" key={option.id}>
                                <span>{option.label} · {option.votes}</span>
                                <input type="radio" name={poll.id} checked={poll.myOptionId === option.id} onChange={() => horsemenApi.vote(id, poll.id, option.id).then(load)} />
                              </label>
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
    </HorsemenGate>
  );
}

function money(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

function whenLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time not set";
  return date.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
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
      <button type="submit" className="btn btn-quiet">Add meeting</button>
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
      <button type="submit" className="btn btn-quiet">Start poll</button>
    </form>
  );
}
