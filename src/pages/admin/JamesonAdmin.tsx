import { useCallback, useEffect, useState } from "react";
import { api } from "../../api";
import { fmtDateTime } from "../../appTime";
import "../../alerts/alert-settings.css";
import "./jameson-admin.css";

type Channel = {
  kind: "personal" | "team";
  conversationId: string;
  title: string;
  enabled: boolean;
  enabledAt?: string | null;
};

type Feedback = {
  id: string;
  kind: "personal" | "team";
  conversationId: string;
  conversationTitle: string;
  senderName: string;
  body: string;
  attachmentName: string | null;
  removed: boolean;
  sentAt: string;
};

/** Admin review of Jameson product feedback collected from Stayblz Chat groups. */
export default function JamesonAdmin() {
  const [channels, setChannels] = useState<Channel[] | null>(null);
  const [items, setItems] = useState<Feedback[] | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [kind, setKind] = useState<"personal" | "team">("personal");
  const [conversationId, setConversationId] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    setError("");
    try {
      const [channelBody, feedbackBody] = await Promise.all([
        api.get<{ channels: Channel[] }>("/api/admin/jameson/channels", { signal }),
        api.get<{ items: Feedback[] }>("/api/admin/jameson/feedback", { signal }),
      ]);
      setChannels(channelBody.channels ?? []);
      setItems(feedbackBody.items ?? []);
      setPending(false);
    } catch (reason) {
      const code = reason && typeof reason === "object" && "code" in reason ? String((reason as { code?: string }).code) : "";
      if (code === "schema_pending") {
        setPending(true);
        setChannels([]);
        setItems([]);
        return;
      }
      setError(reason instanceof Error ? reason.message : "Jameson feedback could not be loaded.");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function setEnabled(nextKind: "personal" | "team", id: string, enabled: boolean) {
    setBusy(true);
    setError("");
    try {
      await api.post("/api/admin/jameson/channels", { kind: nextKind, conversationId: id, enabled });
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Jameson couldn't be changed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="as-page">
      <header className="page-head">
        <div className="eyebrow">Admin</div>
        <h1>Jameson feedback</h1>
        <p className="sub">
          Product feedback copied from Stayblz Chat groups where Jameson is on. Stayblz Chat has no public channels: create a
          group named Product Feedback, then turn Jameson on.
        </p>
      </header>

      {error ? (
        <p role="alert">
          {error}{" "}
          <button type="button" className="btn btn-quiet" onClick={() => void load()}>
            Try again
          </button>
        </p>
      ) : null}
      {pending ? <p role="status">Jameson is not available until the Jameson migration is applied.</p> : null}

      <section className="panel team-card" aria-labelledby="jameson-enable">
        <h2 id="jameson-enable">Turn Jameson on for a group</h2>
        <p>Open the group chat and copy the id from the address bar.</p>
        <form
          className="jameson-admin-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!conversationId.trim()) return;
            void setEnabled(kind, conversationId.trim(), true);
          }}
        >
          <label>
            Chat
            <select value={kind} onChange={(event) => setKind(event.target.value === "team" ? "team" : "personal")}>
              <option value="personal">Stayblz Chat</option>
              <option value="team">Team chat</option>
            </select>
          </label>
          <label>
            Chat id
            <input value={conversationId} onChange={(event) => setConversationId(event.target.value)} autoComplete="off" />
          </label>
          <button type="submit" className="btn btn-primary" disabled={busy || pending}>
            Turn Jameson on
          </button>
        </form>
      </section>

      <section className="panel team-card" aria-labelledby="jameson-channels">
        <h2 id="jameson-channels">Groups with Jameson on</h2>
        {channels && channels.length === 0 && !pending ? <p>No groups have Jameson on.</p> : null}
        {channels && channels.length > 0 ? (
          <ul className="team-list">
            {channels.map((channel) => (
              <li key={`${channel.kind}-${channel.conversationId}`}>
                <strong>{channel.title}</strong>
                <span>
                  {channel.kind === "team" ? "Team chat" : "Stayblz Chat"} · {channel.conversationId}
                </span>
                <button
                  type="button"
                  className="btn btn-quiet"
                  disabled={busy}
                  onClick={() => void setEnabled(channel.kind, channel.conversationId, false)}
                >
                  Turn Jameson off
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="panel team-card" aria-labelledby="jameson-items">
        <h2 id="jameson-items">Collected messages</h2>
        {items && items.length === 0 && !pending ? <p>No feedback has been collected yet.</p> : null}
        {items && items.length > 0 ? (
          <ul className="team-list">
            {items.map((item) => (
              <li key={item.id}>
                <strong>{item.conversationTitle || "Chat"}</strong>
                <span>
                  {item.senderName || "Member"} · {fmtDateTime(item.sentAt)}
                </span>
                <p>{item.removed ? "This message was unsent." : item.body || item.attachmentName || "File"}</p>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
