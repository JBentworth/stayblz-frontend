import type { Pedigree, StallionCard, StallionProfile } from "./types";

/** Short TTL so a tap reuses the hover/touch prefetch without serving a stale profile for long. */
export const STALLION_PREVIEW_TTL_MS = 30_000;

type CachedProfile = { at: number; profile: StallionProfile };

const cards = new Map<string, StallionCard>();
const profiles = new Map<string, CachedProfile>();
const inflight = new Map<string, Promise<StallionProfile>>();

export type StallionNavState = { stallionPreview?: StallionCard };

export function rememberStallionCard(card: StallionCard) {
  if (!card?.id) return;
  cards.set(card.id, card);
}

export function rememberStallionCards(list: StallionCard[]) {
  for (const card of list) rememberStallionCard(card);
}

export function profileFromCard(card: StallionCard): StallionProfile {
  const pedigree: Pedigree = {};
  if (card.sire) pedigree.s = card.sire;
  if (card.dam) pedigree.d = card.dam;
  if (card.damSire) pedigree.ds = card.damSire;
  const media = card.cover
    ? [{ id: card.cover.id, kind: card.cover.kind, width: null, height: null, duration: null, poster: card.cover.poster }]
    : [];
  return {
    ...card,
    registry: "",
    registration: "",
    feeNote: "",
    bookingFee: null,
    shippingNote: "",
    programs: "",
    pedigree,
    highlights: [],
    genetics: {},
    fertilityRate: null,
    fertilityNote: "",
    description: "",
    inquiriesOpen: card.status === "published" && card.availability !== "closed",
    racingHorseId: null,
    racing: null,
    hiddenReason: "",
    media,
    documents: [],
    offspring: null,
    owner: null,
  };
}

export function freshStallionProfile(id: string): StallionProfile | null {
  const hit = profiles.get(id);
  if (!hit) return null;
  if (Date.now() - hit.at > STALLION_PREVIEW_TTL_MS) {
    profiles.delete(id);
    return null;
  }
  return hit.profile;
}

export function storeStallionProfile(id: string, profile: StallionProfile) {
  profiles.set(id, { at: Date.now(), profile });
  rememberStallionCard(profile);
}

export function stallionProfileInflight(id: string) {
  return inflight.get(id);
}

export function setStallionProfileInflight(id: string, load: Promise<StallionProfile> | null) {
  if (load) inflight.set(id, load);
  else inflight.delete(id);
}

export function stallionPrefetchHit(id: string): boolean {
  return !!freshStallionProfile(id) || inflight.has(id);
}

/** Directory summary or a still-fresh prefetched profile, for an instant stallion hero. */
export function readStallionPreview(id: string, state?: unknown): StallionProfile | null {
  if (!id) return null;
  const cached = freshStallionProfile(id);
  if (cached) return cached;
  const fromNav = navCard(id, state);
  if (fromNav) {
    rememberStallionCard(fromNav);
    return profileFromCard(fromNav);
  }
  const card = cards.get(id);
  return card ? profileFromCard(card) : null;
}

function navCard(id: string, state: unknown): StallionCard | null {
  if (!state || typeof state !== "object") return null;
  const card = (state as StallionNavState).stallionPreview;
  if (!card || typeof card !== "object" || card.id !== id || typeof card.name !== "string") return null;
  return card;
}

export function clearStallionPreviewCache() {
  cards.clear();
  profiles.clear();
  inflight.clear();
}
