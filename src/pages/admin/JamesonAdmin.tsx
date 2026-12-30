import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { fmtDateTime } from "../../appTime";
import "../../ai/ai.css";

type Status = "new" | "planned" | "in_progress" | "shipped";
type Item = {
  id: string;
  channelTitle: string;
  authorName: string;
  body: string;
  sentAt: string;
  messagePath: string;
  status: Status;
  postedUpdateAt: string | null;
  postedUpdateBody: string | null;
};
type Channel = {
  conversationId: string;
  title: string;
  memberCount: number;
  path: string;
};

const STATUSES: { id: Status; label: string }[] = [
  { id: "new", label: "New" },
  { id: "planned", label: "Planned" },
  { id: "in_progress", label: "In progress" },
  { id: "shipped", label: "Shipped" },
];

const defaultUpdate = (item: Item) =>
  item.status === "shipped"
    ? `Thanks for the feedback. This is now shipped.`
    : `Thanks for the feedback. This is now ${STATUSES.find((s) => s.id === item.status)?.label.toLowerCase() ?? item.status}.`;

/** Admin review of messages Jameson captured, with a confirmed progress post back to the original chat. */
export default function JamesonAdmin() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [filter, setFilter] = useState<Status | "all">("all");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    setError("");
    try {
      const [feedback, listed] = await Promise.all([
        api.get<{ items: Item[] }>(filter === "all" ? "/api/admin/jameson/feedback" : `/api/admin/jameson/feedback?status=${filter}`, { signal }),
        api.get<{ channels: Channel[] }>("/api/admin/jameson/channels", { signal }),
      ]);
      setItems(feedback.items ?? []);
      setChannels(listed.channels ?? []);
    } catch (reason) {
      if (signal?.aborted) return;
      setError(reason instanceof Error ? reason.message : "Jameson feedback could not be loaded.");
    }
  }, [filter]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function createChannel() {
    setPending(true);
    setNotice("");
    try {
      const channel = await api.post<{ path: string; title: string }>("/api/admin/jameson/product-feedback-channel", {});
      setNotice(`${channel.title} is ready. Open it and send the invite link to customers.`);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The Product Feedback chat could not be created.");
    } finally {
      setPending(false);
    }
  }

  async function saveStatus(item: Item, status: Status) {
    setPending(true);
    try {
      const saved = await api.patch<{ item: Item }>(`/api/admin/jameson/feedback/${item.id}`, { status });
      setItems((old) => (old ?? []).map((row) => (row.id === item.id ? saved.item : row)));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The status could not be saved.");
    } finally {
      setPending(false);
    }
  }

  async function postUpdate(item: Item) {
    const body = (drafts[item.id] ?? defaultUpdate(item)).trim();
    if (!body) return;
    if (!window.confirm("Post this Jameson update in the original chat?")) return;
    setPending(true);
    try {
      const saved = await api.post<{ item: Item }>(`/api/admin/jameson/feedback/${item.id}/post-update`, { body, confirm: true });
      setItems((old) => (old ?? []).map((row) => (row.id === item.id ? saved.item : row)));
      setNotice("Jameson posted the update in the original chat.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Jameson could not post that update.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="as-page">
      <header className="page-head">
        <div className="eyebrow">Admin</div>
        <h1>Jameson feedback</h1>
        <p className="sub">Customer messages from chats where Jameson is on. Nothing is posted back until you confirm.</p>
      </header>
      {error ? (
        <p role="alert">
          {error}{" "}
          <button type="button" className="btn btn-quiet" onClick={() => void load()}>
            Try again
          </button>
        </p>
      ) : null}
      {notice ? <p role="status">{notice}</p> : null}

      <section className="ai-card gx-glass" aria-labelledby="jameson-channel-title">
        <h2 id="jameson-channel-title">Product Feedback chat</h2>
        <p className="ai-copy">
          Stayblz group chats hold up to 30 people. Create Product Feedback, turn Jameson on, then invite customers from Chat info.
        </p>
        <p>
          <button type="button" className="btn btn-primary" disabled={pending} onClick={() => void createChannel()}>
            Create Product Feedback
          </button>
        </p>
        {channels.length ? (
          <ul className="ai-breakdown">
            {channels.map((channel) => (
              <li key={channel.conversationId}>
                <span>
                  <strong>{channel.title}</strong>
                  <small>
                    {channel.memberCount} {channel.memberCount === 1 ? "member" : "members"}
                  </small>
                </span>
                <Link to={channel.path}>Open chat</Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ai-status">No chats have Jameson on yet.</p>
        )}
      </section>

      <section className="ai-card gx-glass" aria-labelledby="jameson-feedback-title">
        <h2 id="jameson-feedback-title">Captured feedback</h2>
        <p>
          <label>
            Status{" "}
            <select value={filter} onChange={(e) => setFilter(e.target.value as Status | "all")}>
              <option value="all">All</option>
              {STATUSES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </p>
        {items == null && !error ? <p role="status">Loading…</p> : null}
        {items && !items.length ? <p>No feedback yet.</p> : null}
        {items?.map((item) => (
          <article key={item.id} className="ai-card" style={{ marginTop: 12 }}>
            <p className="ai-copy">
              <strong>{item.authorName}</strong> in {item.channelTitle} · {fmtDateTime(item.sentAt)}
            </p>
            <p>{item.body}</p>
            <p>
              <Link to={item.messagePath}>Open the original message</Link>
            </p>
            <p>
              <label>
                Status{" "}
                <select
                  value={item.status}
                  disabled={pending}
                  onChange={(e) => void saveStatus(item, e.target.value as Status)}
                >
                  {STATUSES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            </p>
            <label>
              Update to post
              <textarea
                rows={3}
                value={drafts[item.id] ?? defaultUpdate(item)}
                onChange={(e) => setDrafts((old) => ({ ...old, [item.id]: e.target.value }))}
              />
            </label>
            <p>
              <button type="button" className="btn btn-primary" disabled={pending} onClick={() => void postUpdate(item)}>
                Post update
              </button>
            </p>
            {item.postedUpdateAt ? <p className="ai-status">Posted {fmtDateTime(item.postedUpdateAt)}: {item.postedUpdateBody}</p> : null}
          </article>
        ))}
      </section>
    </div>
  );
}
