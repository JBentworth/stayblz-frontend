import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../api";
import { watchGroupsApi } from "./api";

type ChatLine = { id: string; from: string; body: string; mine: boolean };

export default function GroupChat({ groupId }: { groupId: string }) {
  const [conversationId, setConversationId] = useState("");
  const [messages, setMessages] = useState<ChatLine[]>([]);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadThread = async (id: string, signal?: AbortSignal) => {
    const thread = await api.get<{ conversation: { messages: ChatLine[] } }>(`/api/messages/${encodeURIComponent(id)}`, { signal });
    setMessages(thread.conversation.messages ?? []);
  };

  useEffect(() => {
    const controller = new AbortController();
    void watchGroupsApi.chat(groupId, controller.signal).then(async (answer) => {
      if (controller.signal.aborted) return;
      setConversationId(answer.chat.conversationId);
      await loadThread(answer.chat.conversationId, controller.signal);
    }).catch((caught: unknown) => {
      if (!controller.signal.aborted) setError(caught instanceof ApiError ? caught.message : "Group chat could not be loaded.");
    });
    return () => controller.abort();
  }, [groupId]);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const text = body.trim();
    if (!text || !conversationId) return;
    setBusy(true);
    setError("");
    try {
      await api.post(`/api/messages/${encodeURIComponent(conversationId)}/messages`, {
        body: text,
        clientId: crypto.randomUUID(),
        replyTo: null,
      });
      setBody("");
      await loadThread(conversationId);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The message could not be sent.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="wg-chat">
      <p className="wg-note">Talk with everyone in this group. Messages send only when you tap Send.</p>
      {conversationId ? <Link to={`/messages/${conversationId}`}>Open in Chat</Link> : null}
      {error ? <p className="wg-error" role="alert">{error}</p> : null}
      <div className="wg-chat-log" aria-live="polite">
        {messages.length === 0 && !error ? <p className="wg-note">No messages yet.</p> : null}
        {messages.map((message) => (
          <div key={message.id} className={`wg-chat-line${message.mine ? " is-mine" : ""}`}>
            <strong>{message.mine ? "You" : message.from}</strong>
            <p>{message.body}</p>
          </div>
        ))}
      </div>
      <form className="wg-form" onSubmit={(event) => void send(event)}>
        <label>
          Message
          <textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={4000} />
        </label>
        <button className="btn-primary" type="submit" disabled={busy || !body.trim() || !conversationId}>
          {busy ? "Sending…" : "Send"}
        </button>
      </form>
    </div>
  );
}
