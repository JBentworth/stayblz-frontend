import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useFileUrl } from "./AttachmentView";
import type { ChatApi } from "./chatApi";
import { peopleOf, presenceOfChat } from "./format";
import { Avatar } from "./icons";
import type { ChatPreview, Presence } from "./types";

/** The open chat app's API (personal or team), so any avatar can load a members-only group photo. */
export const ChatApiContext = createContext<ChatApi | null>(null);
/** False until the thread list has painted, so photos and avatars do not hold up first content. */
export const ChatMediaReadyContext = createContext(true);

/** A group's photo as a blob: URL (members only, cached for the visit), or null. */
export function useGroupPhoto(c: Pick<ChatPreview, "id" | "kind" | "photo"> | undefined | null) {
  const chatApi = useContext(ChatApiContext);
  const mediaReady = useContext(ChatMediaReadyContext);
  const version = c?.kind === "group" ? (c.photo ?? null) : null;
  const key = version && c ? `gphoto:${chatApi?.mode}:${c.id}:${version}` : null;
  const host = useRef<HTMLSpanElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    if (!key || !mediaReady) return;
    const el = host.current;
    if (!el || typeof IntersectionObserver !== "function") {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setInView(true);
    }, { rootMargin: "120px" });
    io.observe(el);
    return () => io.disconnect();
  }, [key, mediaReady]);
  const { url } = useFileUrl(key, key && chatApi ? () => chatApi.photo(c!.id, version!) : null, undefined, mediaReady && inView);
  return { url: key ? url : null, host, wantsPhoto: !!key };
}

/**
 * The right face for a chat: the other person's profile picture (one-to-one), the group's photo, or — for a
 * group without one — two members' faces. One-to-one chats show the other person's Online / Away / Offline dot.
 * `presence` overrides it (null = no dot).
 */
export default function ChatAvatar({ c, size = "md", presence }: { c: ChatPreview; size?: "sm" | "md" | "lg" | "xl"; presence?: Presence | null }) {
  const mediaReady = useContext(ChatMediaReadyContext);
  const photo = useGroupPhoto(c);
  const group = c.kind === "group";
  const host = photo.host;
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = host.current;
    if (!el || typeof IntersectionObserver !== "function") {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setInView(true);
    }, { rootMargin: "120px" });
    io.observe(el);
    return () => io.disconnect();
  }, [host]);
  return (
    <span ref={host} className="mx-av-host">
      <Avatar
        name={c.title}
        id={mediaReady && inView && !group ? c.otherId : null}
        group={group}
        people={group ? peopleOf(c) : undefined}
        src={photo.url}
        size={size}
        presence={presence !== undefined ? presence : group ? null : presenceOfChat(c)}
      />
    </span>
  );
}
