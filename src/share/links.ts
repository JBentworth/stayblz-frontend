/** Where a shared feed post lives, and which outside apps can open it. */

export const SHARE_ORIGIN = "https://stayblz-app.com";

export const SHARE_NETWORKS = ["facebook", "x", "linkedin", "whatsapp", "sms", "email", "copy", "native"] as const;
export type ShareNetwork = (typeof SHARE_NETWORKS)[number];

const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;
const SAFE_TOKEN = /^[A-Za-z0-9._~-]{1,120}$/;
/** A barn client invite token carried on /invite/client/:token and through signup. */
const CLIENT_INVITE = /^[A-Za-z0-9._~-]{8,120}$/;

/** A post id we will put in a path. Anything else is refused before it is fetched. */
export const POST_ID = /^[A-Za-z0-9_-]{1,80}$/;

export function canonicalPostUrl(id: string): string {
  return `${SHARE_ORIGIN}/p/${encodeURIComponent(id)}`;
}

/**
 * https://stayblz-app.com/p/:id?ref=<sharer>&utm_source=<network>&utm_medium=social&utm_campaign=feed_share
 * `ref` is omitted when the sharer id is missing or not a plain token.
 */
export function shareUrl(postId: string, sharerId: string, network: ShareNetwork): string {
  const params = new URLSearchParams();
  const ref = sharerId.trim();
  if (SAFE_TOKEN.test(ref)) params.set("ref", ref);
  params.set("utm_source", network);
  params.set("utm_medium", "social");
  params.set("utm_campaign", "feed_share");
  return `${canonicalPostUrl(postId)}?${params.toString()}`;
}

export function shareTitle(authorName: string, horseName?: string | null): string {
  const who = authorName.trim() || "Someone";
  const horse = horseName?.trim();
  return horse ? `${who} shared ${horse} on Stayblz` : `${who} on Stayblz`;
}

/** Phone widths use the system share sheet when the browser offers one. Wider screens get the menu. */
export function prefersNativeShare(): boolean {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") return false;
  try {
    return window.matchMedia("(max-width: 820px)").matches;
  } catch {
    return false;
  }
}

/**
 * Share shows on a public post, and on a members post even when the server has not
 * sent `shareable` yet (that flag arrives with the backend deploy). An explicit false still hides it.
 */
export function isShareablePost(post: {
  visibility?: string | null;
  shareable?: boolean | null;
  public?: boolean | null;
}): boolean {
  if (post.shareable === false || post.public === false) return false;
  if (post.shareable === true || post.public === true) return true;
  const visibility = String(post.visibility ?? "").toLowerCase();
  return visibility === "public" || visibility === "everyone" || visibility === "members";
}

/** ref and utm_* from a shared link, kept only when they are short plain tokens. */
export function attributionFromSearch(search: string): Record<string, string> {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const out: Record<string, string> = {};
  const ref = params.get("ref") ?? "";
  if (SAFE_TOKEN.test(ref)) out.ref = ref;
  const clientInvite = params.get("clientInvite") ?? "";
  if (CLIENT_INVITE.test(clientInvite)) out.clientInvite = clientInvite;
  for (const key of UTM_KEYS) {
    const value = params.get(key) ?? "";
    if (SAFE_TOKEN.test(value)) out[key] = value;
  }
  return out;
}

/** The same values as a query string, or "" when there is nothing to carry. */
export function attributionSearch(search: string): string {
  const kept = attributionFromSearch(search);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(kept)) params.set(key, value);
  const text = params.toString();
  return text ? `?${text}` : "";
}

export type ShareTarget = {
  id: Exclude<ShareNetwork, "native">;
  label: string;
  href: string;
  external: boolean;
};

/** Menu rows. `copy` has an empty href; the button writes the link instead of navigating. */
export function shareTargets(postId: string, sharerId: string, authorName: string, horseName?: string | null, text?: string): ShareTarget[] {
  const title = shareTitle(authorName, horseName);
  const blurb = (text ?? "").trim().replace(/\s+/g, " ").slice(0, 180);
  const line = blurb || title;
  const hrefFor = (network: ShareNetwork) => shareUrl(postId, sharerId, network);
  const page = (network: ShareNetwork) => encodeURIComponent(hrefFor(network));
  const note = (network: ShareNetwork) => encodeURIComponent(`${line} ${hrefFor(network)}`);
  return [
    { id: "facebook", label: "Facebook", external: true, href: `https://www.facebook.com/sharer/sharer.php?u=${page("facebook")}` },
    { id: "x", label: "X", external: true, href: `https://twitter.com/intent/tweet?url=${page("x")}&text=${encodeURIComponent(line)}` },
    { id: "linkedin", label: "LinkedIn", external: true, href: `https://www.linkedin.com/sharing/share-offsite/?url=${page("linkedin")}` },
    { id: "whatsapp", label: "WhatsApp", external: true, href: `https://wa.me/?text=${note("whatsapp")}` },
    { id: "sms", label: "Text message", external: false, href: `sms:?&body=${note("sms")}` },
    { id: "email", label: "Email", external: false, href: `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${line}\n\n${hrefFor("email")}`)}` },
    { id: "copy", label: "Copy link", external: false, href: hrefFor("copy") },
  ];
}
