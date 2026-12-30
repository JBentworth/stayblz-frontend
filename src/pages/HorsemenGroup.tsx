import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { useFeatureGate } from "../features/flags";
import { horsemenApi, type GroupPage } from "../horsemen/api";
import { HorsemenGate, Segmented, groupStatus } from "../horsemen/ui";
import Modal from "../components/Modal";
import DialogHead from "../components/ui/DialogHead";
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
  const [announceOpen, setAnnounceOpen] = useState(false);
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
                  {group.contactEmail && <a href={`mailto:${group.contactEmail}`}><MailIcon />{group.contactEmail}</a>}
                  {group.contactPhone && <a href={`tel:${group.contactPhone}`}><PhoneIcon />{group.contactPhone}</a>}
                  {websiteHref(group.website) && <a href={websiteHref(group.website)} target="_blank" rel="noreferrer"><LinkIcon />{group.website}</a>}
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
              {member && group.conversationId && <p className="hh-muted" style={{ marginTop: 8 }}>Chat opens in Stayblz Chat. A video call uses Stayblz Paddock. Up to 12 on camera.</p>}
              {callError && <p className="hh-error">{callError}</p>}
              {((page.announcements ?? []).length > 0 || (manager && group.kind === "association")) && (
                <div className="hh-list" style={{ marginTop: 14 }}>
                  <div className="hh-announce-bar">
                    <strong>Announcements</strong>
                    {manager && group.kind === "association" && (
                      <button type="button" className="btn btn-quiet" onClick={() => setAnnounceOpen(true)}>New announcement</button>
                    )}
                  </div>
                  {(page.announcements ?? []).map((item) => (
                    <article className="hh-announce" key={item.id}>
                      <p>{item.body}</p>
                      <span className="hh-meta">{item.authorName} · {dayLabel(item.createdAt)}</span>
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
                  className="hh-seg-scroll"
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

                {tab === "dues" && page.dues && (
                  <section className="hh-card gx-glass">
                    <h2>Dues</h2>
                    <p className="hh-lead">{duesSummary(page.dues)}</p>
                    <p className="hh-muted">{page.dues.onlinePayNote}</p>
                    {page.dues.members && (
                      <div className="hh-list" style={{ marginTop: 12 }}>
                        {page.dues.members.map((person) => (
                          <div className="hh-dues-row" key={person.id}>
                            <div>
                              <strong>{person.name}</strong>
                              <span className="hh-meta">{person.amountCents == null ? "No amount set" : money(person.amountCents)}</span>
                            </div>
                            <span className={`hh-status ${person.status === "paid" ? "is-joined" : person.status === "overdue" ? "is-waiting" : "is-private"}`}>
                              {duesChip(person)}
                            </span>
                            {manager && (
                              <button type="button" className="btn btn-quiet" onClick={() => horsemenApi.markDues(id, person.id, !person.paid).then(load)}>
                                {person.paid ? "Undo" : "Mark paid"}
                              </button>
                            )}
                          </div>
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
            {announceOpen && (
              <Modal label="New announcement" onClose={() => setAnnounceOpen(false)} className="modal-sm gx-layer">
                <DialogHead kicker="Association" title="New announcement" onClose={() => setAnnounceOpen(false)} />
                <form className="hh-form hh-sheet" onSubmit={(event: FormEvent) => {
                  event.preventDefault();
                  horsemenApi.announce(id, announce).then(() => { setAnnounce(""); setAnnounceOpen(false); load(); });
                }}>
                  <label className="hh-field">Message<textarea value={announce} onChange={(event) => setAnnounce(event.target.value)} rows={4} maxLength={2000} placeholder="Write the announcement" /></label>
                  <button type="submit" className="btn btn-primary">Post announcement</button>
                </form>
              </Modal>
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

function shortMoney(cents: number) {
  return cents % 100 === 0 ? `$${cents / 100}` : money(cents);
}

function dayLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date not set";
  return date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

function duesChip(person: { paid: boolean; paidAt?: string | null; status?: string }) {
  if (person.paid || person.status === "paid") {
    if (!person.paidAt) return "Paid";
    const date = new Date(person.paidAt);
    if (Number.isNaN(date.getTime())) return "Paid";
    return `Paid ${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
  }
  if (person.status === "overdue") return "Overdue";
  return "Unpaid";
}

function duesSummary(dues: NonNullable<GroupPage["dues"]>) {
  if (dues.amountCents == null) return "No dues amount is set.";
  const pace = dues.interval === "monthly" ? "month" : "year";
  if (dues.memberCount == null || dues.paidCount == null || dues.outstandingCents == null) {
    return `${shortMoney(dues.amountCents)}/${pace}`;
  }
  return `${shortMoney(dues.amountCents)}/${pace} · ${dues.paidCount} of ${dues.memberCount} paid · ${shortMoney(dues.outstandingCents)} outstanding`;
}

function websiteHref(value?: string) {
  const text = (value ?? "").trim();
  if (!text) return "";
  if (/^https?:\/\//i.test(text)) return text;
  return `https://${text}`;
}

function MailIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></svg>;
}

function PhoneIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 3h4l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z" /></svg>;
}

function LinkIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1" /><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1" /></svg>;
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
