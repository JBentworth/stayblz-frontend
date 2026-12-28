import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import Modal from "../components/Modal";
import { peopleApi } from "../components/messenger/chatApi";
import type { ChatPreview, Person } from "../components/messenger/types";
import { TopLayer } from "../components/community/HorseShare";
import { createRequestId } from "../requestId";
import type { HorseSharePreview } from "./horseLinks";
import type { ClaimCareerRecord, HorseHistory } from "./horseHistory";
import {
  canonicalHorseShareUrl,
  horseForShareSummary,
  horseShareChatBody,
  horseShareEmailHref,
  horseShareFacebookHref,
  horseShareLoginPath,
  horseShareSmsHref,
} from "./horseShare";
import { recordHorseShare } from "./recordHorseShare";
import { ShareMark } from "./shareMarks";
import "./horse-share.css";

type Pick =
  | { kind: "chat"; id: string; name: string }
  | { kind: "person"; id: string; name: string };

/**
 * Share on /h/:id. Copy link is the only gradient action.
 * Stayblz Chat uses the existing /api/messages routes.
 */
export default function HorsePageShare({
  horse,
  history = null,
  claimCareer = null,
}: {
  horse: HorseSharePreview;
  history?: HorseHistory | null;
  claimCareer?: ClaimCareerRecord | null;
}) {
  const [open, setOpen] = useState(false);
  const shareHorse = horseForShareSummary(horse, history, claimCareer);
  return (
    <>
      <button type="button" className="ph-share" aria-label={`Share ${horse.name}`} onClick={() => setOpen(true)}>
        Share
      </button>
      {open && <HorsePageShareSheet horse={shareHorse} onClose={() => setOpen(false)} />}
    </>
  );
}

function HorsePageShareSheet({ horse, onClose }: { horse: HorseSharePreview; onClose: () => void }) {
  const { user } = useAuth();
  const url = canonicalHorseShareUrl(horse.id);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState("");
  const [chatOpen, setChatOpen] = useState(false);

  async function copy() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(url);
      ok = true;
    } catch {
      try {
        const input = document.createElement("textarea");
        input.value = url;
        input.setAttribute("readonly", "");
        input.style.position = "fixed";
        input.style.left = "-9999px";
        document.body.appendChild(input);
        input.select();
        ok = document.execCommand("copy");
        input.remove();
      } catch {
        ok = false;
      }
    }
    setCopied(ok);
    setNote(ok ? "" : "Couldn't copy the link.");
    if (ok) recordHorseShare(horse.id, "copy");
  }

  const facts = [horse.breed, horse.sex, horse.age].filter(Boolean).join(" · ");

  return (
    <TopLayer>
      <Modal label={`Share ${horse.name}`} className="gx-layer hs-modal hs-page" onClose={onClose}>
        <div className="hs-sheet">
          <header className="hs-head">
            <div>
              <p className="hs-kicker">Share horse</p>
              <p className="hs-sub">{chatOpen ? "Send this horse in Stayblz Chat" : "Send this horse profile to someone"}</p>
            </div>
            <button type="button" className="hs-close" onClick={onClose} aria-label="Close">
              ×
            </button>
          </header>

          <article className="hs-card">
            <div className="hs-identity">
              <span className="hs-photo" aria-hidden="true">
                {horse.photoUrl ? <img src={horse.photoUrl} alt="" /> : horse.initials}
              </span>
              <div className="hs-id">
                {horse.raceData && <span className="hs-race">Race data</span>}
                <strong>{horse.name}</strong>
                {facts && <small>{facts}</small>}
                {horse.trainer && <small>Trainer {horse.trainer}</small>}
              </div>
            </div>
          </article>

          <div className="hs-linkbar">
            <span className="hs-url" title={url}>{shortUrl(url)}</span>
            <button type="button" className="hs-copy" onClick={() => void copy()}>{copied ? "Copied" : "Copy link"}</button>
          </div>

          {chatOpen ? (
            <ChatShare horse={horse} signedIn={!!user} onBack={() => setChatOpen(false)} />
          ) : (
            <div className="hs-via">
              <p className="hs-kicker">Share via</p>
              <div className="hs-grid hs-grid-page" role="group" aria-label="Share this horse">
                <button type="button" className="hs-chan" onClick={() => { setCopied(false); setChatOpen(true); }}>
                  <ShareMark id="chat" /> Stayblz Chat
                </button>
                <a className="hs-chan" href={horseShareSmsHref(horse)} onClick={() => recordHorseShare(horse.id, "sms")}>
                  <ShareMark id="sms" /> Text Message
                </a>
                <a className="hs-chan" href={horseShareEmailHref(horse)} onClick={() => recordHorseShare(horse.id, "email")}>
                  <ShareMark id="email" /> Email
                </a>
                <a
                  className="hs-chan"
                  href={horseShareFacebookHref(horse.id)}
                  target="_blank" rel="noopener noreferrer"
                  onClick={() => recordHorseShare(horse.id, "facebook")}
                >
                  <ShareMark id="facebook" /> Facebook
                </a>
              </div>
            </div>
          )}

          {note && <p className="hs-note" role="status">{note}</p>}
        </div>
      </Modal>
    </TopLayer>
  );
}

function ChatShare({
  horse,
  signedIn,
  onBack,
}: {
  horse: HorseSharePreview;
  signedIn: boolean;
  onBack: () => void;
}) {
  const [query, setQuery] = useState("");
  const [chats, setChats] = useState<ChatPreview[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [picked, setPicked] = useState<Pick | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState<{ id: string; name: string } | null>(null);
  const login = horseShareLoginPath(horse.id);

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    api
      .get<{ conversations: ChatPreview[] }>("/api/messages", { signal: controller.signal })
      .then((body) => {
        if (!controller.signal.aborted) setChats(Array.isArray(body.conversations) ? body.conversations : []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setChats([]);
      });
    peopleApi
      .contacts(controller.signal)
      .then((body) => {
        if (!controller.signal.aborted) setPeople(Array.isArray(body.people) ? body.people : []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setPeople([]);
      });
    return () => controller.abort();
  }, [signedIn]);

  useEffect(() => {
    if (!signedIn) return;
    const q = query.trim();
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      peopleApi
        .search(q, controller.signal)
        .then((body) => {
          if (!controller.signal.aborted) setPeople(Array.isArray(body.people) ? body.people : []);
        })
        .catch(() => {
          if (!controller.signal.aborted) setPeople([]);
        });
    }, 200);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, signedIn]);

  const filteredChats = useMemo(() => {
    const q = query.trim().toLowerCase();
    return chats.filter((chat) => !chat.archived && (!q || chat.title.toLowerCase().includes(q)));
  }, [chats, query]);

  async function send() {
    if (!picked || busy) return;
    setBusy(true);
    setError("");
    try {
      let chatId = picked.kind === "chat" ? picked.id : "";
      if (picked.kind === "person") {
        const thread = await peopleApi.chatWith(picked.id);
        chatId = thread.conversation?.id ?? "";
      }
      if (!chatId) throw new Error("Couldn't open that chat.");
      await api.post<{ message: unknown }>(`/api/messages/${encodeURIComponent(chatId)}/messages`, {
        body: horseShareChatBody(horse, message),
        clientId: createRequestId(),
        replyTo: null,
      });
      recordHorseShare(horse.id, "chat");
      setSentTo({ id: chatId, name: picked.name });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn't send that horse.");
    } finally {
      setBusy(false);
    }
  }

  if (!signedIn) {
    return (
      <div className="hs-chat">
        <button type="button" className="hs-back" onClick={onBack}>Back to share options</button>
        <p className="hs-kicker">Stayblz Chat</p>
        <p className="hs-sub">Sign in to send this horse to a Stayblz member or an existing chat.</p>
        <Link className="hs-signin" to={login}>Sign in to Stayblz Chat</Link>
      </div>
    );
  }

  if (sentTo) {
    return (
      <div className="hs-chat">
        <p className="hs-kicker">Stayblz Chat</p>
        <p className="hs-sent" role="status">Sent to {sentTo.name}.</p>
        <Link className="hs-signin" to={`/messages/${encodeURIComponent(sentTo.id)}`}>Open the chat</Link>
        <button type="button" className="hs-back" onClick={onBack}>Back to share options</button>
      </div>
    );
  }

  return (
    <div className="hs-chat">
      <button type="button" className="hs-back" onClick={onBack}>Back to share options</button>
      <p className="hs-kicker">Stayblz Chat</p>
      <label className="hs-label">
        Find a chat or member
        <input
          className="hs-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search Stayblz Chat"
          autoComplete="off"
        />
      </label>
      <div className="hs-picks" role="listbox" aria-label="Chats and members">
        {filteredChats.map((chat) => (
          <button
            key={`chat-${chat.id}`}
            type="button"
            role="option"
            aria-selected={picked?.kind === "chat" && picked.id === chat.id}
            className={`hs-pick${picked?.kind === "chat" && picked.id === chat.id ? " is-on" : ""}`}
            onClick={() => setPicked({ kind: "chat", id: chat.id, name: chat.title })}
          >
            <strong>{chat.title}</strong>
            <small>{chat.lastMessage || "Chat"}</small>
          </button>
        ))}
        {people.map((person) => (
          <button
            key={`person-${person.id}`}
            type="button"
            role="option"
            aria-selected={picked?.kind === "person" && picked.id === person.id}
            className={`hs-pick${picked?.kind === "person" && picked.id === person.id ? " is-on" : ""}`}
            onClick={() => setPicked({ kind: "person", id: person.id, name: person.name })}
          >
            <strong>{person.name}</strong>
            <small>Stayblz member</small>
          </button>
        ))}
        {filteredChats.length === 0 && people.length === 0 && (
          <p className="hs-sub">No chats or members match yet. Try another name.</p>
        )}
      </div>
      <label className="hs-label">
        Note (optional)
        <textarea
          className="hs-search hs-note-field"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          maxLength={280}
          rows={2}
        />
      </label>
      {error && <p className="hs-note" role="status">{error}</p>}
      <button type="button" className="hs-send" disabled={!picked || busy} onClick={() => void send()}>
        {busy ? "Sending…" : "Send in Stayblz Chat"}
      </button>
    </div>
  );
}

function shortUrl(full: string): string {
  try {
    const parsed = new URL(full);
    if (parsed.pathname.length > 22) return `${parsed.host}/h/…`;
    return `${parsed.host}${parsed.pathname}`;
  } catch {
    return full;
  }
}
