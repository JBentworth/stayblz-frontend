import { api, apiRaw, ApiError } from "../../api";
import { inspectVideo, videoType } from "../marketplace/media";
import { fmt } from "../../appTime";
import { racingAgeYears } from "../../share/racingAge";

/* ==========================================================================
   Stayblz Community — types and calls for /api/community.
   JSON calls go through the app's `api` helper. Photo uploads send the raw image
   bytes (like chat attachments) through `apiRaw`, which keeps the same session handling.
   ========================================================================== */

/**
 * Photos (<img src>) and uploads (fetch) use same-origin paths ("/api/..."), like the app's
 * api helper: the site proxies /api to the backend, and the Content-Security-Policy
 * (connect-src/img-src 'self') blocks any other host.
 */
export const apiUrl = (path: string) => path;
export const horseImageUrl = (id: string) => apiUrl(`/api/community/media/horse/${id}`);
export const postImageUrl = (id: string) => apiUrl(`/api/community/media/post/${id}`);
/** A horse video's cover frame (cards and before playing). */
export const horsePosterUrl = (id: string) => apiUrl(`/api/community/media/horse/${id}/poster`);
/** The picture for a horse photo or video (a video without a poster has none). */
export const horseMediaPicture = (m: { id: string; kind?: "photo" | "video"; hasPoster?: boolean }) =>
  m.kind === "video" ? (m.hasPoster ? horsePosterUrl(m.id) : null) : horseImageUrl(m.id);

export type Visibility = "members" | "followers" | "private";
export type HorseVisibility = "inherit" | Visibility;
export type HorseStatus = "racing" | "training" | "resting" | "injured" | "retired" | "for_sale" | "breeding";
export type HorseSex = "" | "colt" | "filly" | "mare" | "stallion" | "gelding" | "ridgling";
export type Surface = "" | "dirt" | "turf" | "synthetic";

export type Person = {
  id: string;
  name: string;
  headline: string;
  me: boolean;
  horses: number;
  starts: number;
  wins: number;
  /** null when the member hides earnings. */
  earningsCents: number | null;
  followers: number;
  followingCount: number;
  posts: number;
  isFollowing: boolean;
  followsYou: boolean;
  inventoryOpen: boolean;
  lastActive: string | null;
  joinedAt: string | null;
};
export type PersonLite = { id: string; name: string; headline: string; isFollowing: boolean; me: boolean };

export type HorseStats = {
  starts: number;
  wins: number;
  places: number;
  shows: number;
  earningsCents: number | null;
  lastRace: string | null;
};
export type Horse = {
  id: string;
  ownerId: string;
  name: string;
  breed: string;
  sex: HorseSex;
  foaledYear: number | null;
  color: string;
  sire: string;
  dam: string;
  /** Older responses omit this. Null or "" means not set. */
  damSire?: string | null;
  /** Two-letter foaling state. The server calls this `stateBred`. */
  stateBred?: string | null;
  /** Covering stallion when a mare or filly is in foal. */
  inFoalTo?: string | null;
  /** Cover date, YYYY-MM-DD. An expected foal needs this and `inFoalTo`. */
  coverDate?: string | null;
  status: HorseStatus;
  trainer: string;
  location: string;
  /** Older name for `stateBred`. Read only. */
  foalingState?: string;
  description: string;
  visibility?: HorseVisibility;
  coverImageId: string | null;
  imageCount?: number;
  stats: HorseStats;
  /** The viewer owns it: as its lead owner or as a co-owner. */
  mine: boolean;
  /** True when this horse has a Stayblz catalog page. Absent means no link. A catalog object with url is the sale page. */
  catalog?: boolean | { url?: string; sale?: string; hip?: string | number; book?: string; session?: string } | null;
  /** Present while generated catalog pages are on. Show the page only when ready is true. */
  catalogPage?: { ready?: boolean; url?: string | null; kind?: "official_recreation" | "stayblz_generated" | null } | null;
  /** Optional career payload. Absent means fall back to the race log and stats. */
  careerSummary?: unknown;
  seasons?: unknown;
  stakes?: unknown;
  highlights?: unknown;
  sales?: unknown;
  identity?: unknown;
  pedigree?: unknown;
  sireFacts?: unknown;
  produce?: unknown;
  inFoalStatus?: unknown;
  trainers?: unknown;
  racingOwners?: unknown;
  /** True when the owner granted this viewer stable-private actions. */
  granted?: boolean;
  /** True only when a Jockey Club or AQHA filing is on file. `owned` is the old name for the same flag. */
  registryDocumented?: boolean;
  /** Same boolean as `registryDocumented`. A listing is not ownership. */
  owned?: boolean;
  /** Shown with every ownership response. */
  disclaimer?: string;
  /** Present when the horse payload includes the care-network state. */
  ownershipStatus?: "unverified" | "claim_pending" | "held" | "registry_documented" | "rejected";
  /** JC or AQHA, when a filing is on the horse. */
  registry?: string;
  registrationNumber?: string;
  ownershipFrozen?: boolean;
  /** True only when the registry filing matched the breed. An unconfirmed breed stays editable. */
  breedConfirmed?: boolean;
  /** True when a breed is filled in and the registry has not confirmed it. */
  breedConfirmationNeeded?: boolean;
  breedConfirmStatus?: "in_review" | "confirmed" | "no_match" | null;
  breedConfirmReason?: string;
  /** Owners only: lead owner (added the horse) or co-owner. */
  role?: HorseRole | null;
  /** Who may open Care. Null for a member with no grant. Present when ownership states are on. */
  careAccess?: "lead" | "coowner" | "provider" | null;
  /** Owners only: co-owners' edits to details and races wait for another owner's OK. */
  requireApproval?: boolean;
  /** Owners only: how many accepted co-owners besides the lead owner. */
  coOwners?: number;
  /** Owners only (My horses list and profile): co-owners' changes waiting for approval. */
  pendingChanges?: number;
  /** True when this row is a Virtual Stable follow, not a horse the member owns. */
  following?: boolean;
  /** Public page for a follow, such as /h/gallops|Chiringo or /h/<virtualId>. */
  profilePath?: string | null;
  /** Virtual Stable row mixed into the My horses list. */
  virtual?: boolean;
  virtualHorseId?: string | null;
  communityHorseId?: string | null;
  racingHorseId?: string | null;
  /** `owner` for a community horse. Follows use the Virtual Stable source, such as `formfav`. */
  source?: string | null;
  /** Linked by the owner to a race-data horse (US/Canada race cards): details and records update from it. */
  raceData?: {
    name: string;
    code: "gallops" | "harness";
    runnerId: number | null;
    linkedAt: string;
    syncedAt: string | null;
    /** Only for the owner. */
    alertsOn?: boolean;
  } | null;
  createdAt: string;
  updatedAt: string;
};
export type HorseImage = {
  id: string;
  kind: "photo" | "video";
  width: number | null;
  height: number | null;
  caption: string;
  position: number;
  durationSeconds: number | null;
  hasPoster: boolean;
};
/** One photo or video of a shared horse, as the Feed carries it (up to 5, main picture first). */
export type HorseMedia = { id: string; kind: "photo" | "video"; width: number | null; height: number | null; hasPoster: boolean };
export type RaceRecord = {
  id: string;
  raceDate: string;
  track: string;
  raceName: string;
  distance: string;
  surface: Surface;
  finish: number | null;
  fieldSize: number | null;
  earningsCents: number | null;
  notes: string;
  /** Added from race data: race details stay as race data has them while the horse is linked. */
  fromRaceData?: boolean;
  /** A career-earnings note, not a start. The performance table leaves it out. */
  earningsSummary?: boolean;
};
export type HorseRole = "lead" | "coowner";
/** An owner of a horse. Status and share are only sent to the horse's owners. */
export type HorseOwner = {
  id: string;
  name: string;
  lead: boolean;
  me: boolean;
  status?: "accepted" | "pending";
  /** Basis points: 5000 = 50%. */
  shareBps?: number | null;
};
export type HorseInvite = {
  horse: { id: string; name: string; breed: string; coverImageId: string | null };
  invitedBy: { id: string; name: string };
  invitedAt: string;
  shareBps: number | null;
};
export type HorseChange = {
  id: string;
  kind: "details" | "record_add" | "record_update" | "record_remove";
  createdAt: string;
  mine: boolean;
  proposedBy: { id: string; name: string };
  fields?: { field: string; from: unknown; to: unknown }[];
  /** The race as it is now (update / remove). */
  record: RaceRecord | null;
  /** The race as proposed (add / update). */
  proposed: Omit<RaceRecord, "id"> | null;
};
/** Sent instead of the saved result when a co-owner's change waits for approval (HTTP 202). */
export type PendingChange = { id: string; kind: HorseChange["kind"]; createdAt: string };

export type HorseDetail = Horse & {
  images: HorseImage[];
  records: RaceRecord[];
  owner: { id: string; name: string; headline: string; isFollowing: boolean; me: boolean };
  owners?: HorseOwner[];
};

/** A horse in the Public horses list, with its owner. */
export type PublicHorse = Horse & {
  owner: { id: string; name: string };
  /** Distinct people tracking it in Virtual Stayblz (newer servers). */
  followers?: number;
};
/** Public horses filters; empty = any. */
export type PublicHorseFilters = {
  q?: string;
  breed?: string;
  sex?: string;
  status?: string;
  foaledFrom?: string;
  foaledTo?: string;
  raced?: boolean;
};

export type PostKind = "update" | "horse_update" | "new_horse" | "result" | "achievement" | "announcement" | "horse_share";
export type Post = {
  id: string;
  kind: PostKind;
  body: string;
  result: {
    raceDate: string;
    track: string;
    raceName: string;
    distance: string;
    surface: Surface;
    finish: number | null;
    fieldSize: number | null;
    earningsCents?: number;
  } | null;
  visibility: "members" | "followers" | "public";
  /**
   * The server says this post may be shared outside Stayblz. Absent on older feeds:
   * only an explicit true, or visibility "public", turns the share button on.
   */
  shareable?: boolean;
  /** Some responses use this name instead of `shareable`. */
  public?: boolean;
  createdAt: string;
  editedAt: string | null;
  mine: boolean;
  /** Labeled sample row for local screenshots. Never set by the API. */
  example?: boolean;
  author: { id: string; name: string; headline: string };
  horse: {
    id: string;
    name: string;
    breed: string;
    status: HorseStatus;
    coverImageId: string | null;
    sire?: string | null;
    dam?: string | null;
    damSire?: string | null;
    /** Live photos and videos (main picture first, at most 5) and how many there are in all. */
    media?: HorseMedia[];
    mediaCount?: number;
  } | null;
  images: { id: string; width: number | null; height: number | null }[];
  /** Ready-to-show image addresses (public posts). Used instead of `images` when present. */
  imageUrls?: string[];
  likes: number;
  liked: boolean;
  comments: number;
  shares?: number;
};
export type Comment = { id: string; body: string; createdAt: string; author: { id: string; name: string }; canRemove: boolean };
export type SearchResults = {
  people: { id: string; name: string; headline: string; horses: number; me: boolean }[];
  horses: {
    id: string;
    name: string;
    breed: string;
    status: HorseStatus;
    coverImageId: string | null;
    owner: { id: string; name: string };
    mine: boolean;
    sire?: string | null;
    dam?: string | null;
    damSire?: string | null;
  }[];
};
export type Settings = { headline: string; inventoryVisibility: Visibility; showEarnings: boolean; listed: boolean };
export type FeedPage = { posts: Post[]; next: string | null };

export type HorseInput = {
  name: string;
  breed: string;
  sex: HorseSex;
  foaledYear: number | null;
  color: string;
  sire: string;
  dam: string;
  /** Omit when the horse payload has no damSire yet. "" clears it. */
  damSire?: string;
  status: HorseStatus;
  trainer: string;
  location: string;
  stateBred?: string;
  inFoalTo?: string;
  coverDate?: string;
  description: string;
  visibility: HorseVisibility;
  /** Optional papers number. AI Fill can populate it when the lookup returns one. */
  registrationNumber?: string;
};
export type RecordInput = {
  raceDate: string;
  track: string;
  raceName: string;
  distance: string;
  surface: Surface;
  finish: number | null;
  fieldSize: number | null;
  /** Dollars, as typed. */
  earnings: string;
  notes: string;
};

const BASE = "/api/community";
const q = (params: Record<string, string | number | null | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined && v !== "") s.set(k, String(v));
  const out = s.toString();
  return out ? `?${out}` : "";
};

export const community = {
  me: (opts?: { cache?: RequestCache; background?: boolean }) =>
    api.get<{ settings: Settings; person: Person | null }>(`${BASE}/me`, opts).then((body) => ({
      ...body,
      person: body.person ? withListedEarnings(body.person) : null,
    })),
  search: (text: string, signal?: AbortSignal) => api.get<SearchResults>(`${BASE}/search${q({ q: text })}`, { signal }),
  saveSettings: (changes: Partial<Settings>) => api.patch<{ settings: Settings }>(`${BASE}/me/settings`, changes),

  /** Members directory: pages of 15, placeholder accounts already hidden by the server. */
  people: (opts: { q?: string; sort?: string; page: number }, signal?: AbortSignal) =>
    api.get<{ people: Person[]; page: number; hasNext: boolean }>(`${BASE}/people${q(opts)}`, { signal }).then((body) => ({
      ...body,
      people: (body.people ?? []).map((person) => withListedEarnings(person)),
    })),
  person: (id: string, signal?: AbortSignal) =>
    api.get<{ person: Person }>(`${BASE}/people/${id}`, { signal }).then((body) => ({
      person: body.person ? withListedEarnings(body.person) : body.person,
    })),
  personHorses: (id: string, opts?: { cache?: RequestCache }) =>
    api.get<{ horses: Horse[]; restricted: boolean }>(`${BASE}/people/${id}/horses`, opts),
  personPosts: (id: string, before?: string | null) => api.get<FeedPage>(`${BASE}/people/${id}/posts${q({ before })}`),
  followers: (id: string, offset = 0) => api.get<{ people: PersonLite[]; nextOffset: number | null }>(`${BASE}/people/${id}/followers${q({ offset })}`),
  following: (id: string, offset = 0) => api.get<{ people: PersonLite[]; nextOffset: number | null }>(`${BASE}/people/${id}/following${q({ offset })}`),
  follow: (id: string, on: boolean) =>
    api.post<{ isFollowing: boolean; followers: number }>(`${BASE}/people/${id}/${on ? "follow" : "unfollow"}`, {}),

  horse: async (id: string) => {
    const body = await api.get<{ horse?: HorseDetail | null }>(`${BASE}/horses/${id}`);
    if (!body?.horse || typeof body.horse !== "object" || !body.horse.id) {
      throw new ApiError(503, "This horse isn't available right now.", "horse_unavailable");
    }
    const { normalizeCommunityHorse } = await import("../../horses/horsePageFacts");
    return { horse: normalizeCommunityHorse(body.horse as unknown as Record<string, unknown>) as unknown as HorseDetail };
  },
  /** Horses every member can see (not your own), by name; `next` pages on. */
  publicHorses: (filters: PublicHorseFilters, before?: string | null, signal?: AbortSignal) =>
    api.get<{ horses: PublicHorse[]; next: string | null }>(
      `${BASE}/public-horses${q({ ...filters, raced: filters.raced ? "1" : undefined, before })}`,
      { signal },
    ),
  publicHorseBreeds: (signal?: AbortSignal) => api.get<{ breeds: string[] }>(`${BASE}/public-horses/breeds`, { signal }),
  horsePosts: (id: string, before?: string | null) => api.get<FeedPage>(`${BASE}/horses/${id}/posts${q({ before })}`),
  createHorse: (input: HorseInput & { share?: boolean; shareText?: string }) =>
    api.post<{ horse: Horse; shared: boolean }>(`${BASE}/horses`, input),
  updateHorse: (id: string, input: HorseInput) => api.patch<{ horse: Horse; pending?: PendingChange }>(`${BASE}/horses/${id}`, input),
  /** Owner typed the breed. `breed_source` stays owner_entered until a registry filing confirms it. */
  setOwnerBreed: (id: string, breed: string) =>
    api.patch<{ horse: Horse; pending?: PendingChange }>(`${BASE}/horses/${id}`, { breed, breed_source: "owner_entered" }),
  removeHorse: (id: string) => api.post<{ ok: true }>(`${BASE}/horses/${id}/remove`, {}),
  removeHorseImage: (horseId: string, imageId: string) =>
    api.post<{ ok: true; coverImageId: string | null }>(`${BASE}/horses/${horseId}/images/${imageId}/remove`, {}),
  orderHorseImages: (horseId: string, ids: string[]) => api.post<{ ok: true }>(`${BASE}/horses/${horseId}/images/order`, { ids }),
  setCover: (horseId: string, imageId: string) => api.post<{ coverImageId: string }>(`${BASE}/horses/${horseId}/cover`, { imageId }),
  /** Share one of your horses to the Feed. makeVisible switches a private horse to "Everyone" first. */
  shareHorse: (horseId: string, input: { body: string; visibility: "members" | "followers"; makeVisible?: boolean }) =>
    api.post<{ post: Post | null }>(`${BASE}/horses/${horseId}/share`, input),

  /** With approval on, a co-owner gets `{pending}` back instead (nothing changes until another owner accepts). */
  addRecord: (horseId: string, input: RecordInput & { share?: boolean; shareText?: string }) =>
    api.post<{ record: RaceRecord; stats: HorseStats; shared: boolean } | { pending: PendingChange }>(`${BASE}/horses/${horseId}/records`, input),
  updateRecord: (id: string, input: RecordInput) =>
    api.patch<{ record: RaceRecord; stats: HorseStats | null } | { pending: PendingChange }>(`${BASE}/records/${id}`, input),
  removeRecord: (id: string) => api.post<{ ok: true; stats: HorseStats | null } | { pending: PendingChange }>(`${BASE}/records/${id}/remove`, {}),

  /** Co-owners: the lead owner invites members, sets shares and whether co-owners' edits need approval. */
  owners: (horseId: string) =>
    api.get<{ owners: HorseOwner[]; role: HorseRole; requireApproval: boolean }>(`${BASE}/horses/${horseId}/owners`),
  inviteOwner: (horseId: string, accountId: string, shareBps?: number | null) =>
    api.post<{ owners: HorseOwner[] }>(`${BASE}/horses/${horseId}/owners`, { accountId, shareBps: shareBps ?? null }),
  setOwnerShare: (horseId: string, accountId: string, shareBps: number | null) =>
    api.patch<{ owners: HorseOwner[] }>(`${BASE}/horses/${horseId}/owners/${accountId}`, { shareBps }),
  /** The lead owner removes a co-owner or cancels an invite; with your own id, you leave. */
  removeOwner: (horseId: string, accountId: string) =>
    api.post<{ owners?: HorseOwner[]; ok?: true }>(`${BASE}/horses/${horseId}/owners/${accountId}/remove`, {}),
  setApproval: (horseId: string, requireApproval: boolean) =>
    api.patch<{ requireApproval: boolean }>(`${BASE}/horses/${horseId}/approval`, { requireApproval }),
  horseInvites: () => api.get<{ invites: HorseInvite[] }>(`${BASE}/horse-invites`),
  answerInvite: (horseId: string, accept: boolean) =>
    api.post<{ horse?: HorseDetail; ok?: true }>(`${BASE}/horse-invites/${horseId}/${accept ? "accept" : "decline"}`, {}),
  changes: (horseId: string) => api.get<{ changes: HorseChange[] }>(`${BASE}/horses/${horseId}/changes`),
  /** Accept or decline a co-owner's change (declining your own withdraws it). */
  answerChange: (changeId: string, accept: boolean) =>
    api.post<{ ok: true; horse?: HorseDetail }>(`${BASE}/changes/${changeId}/${accept ? "accept" : "decline"}`, {}),
  /** Race data: link your horse to a racing horse (one owner each), unlink it, or turn its alerts on/off. */
  linkRaceData: (horseId: string, target: { name: string; code: "gallops" | "harness" }) =>
    api.post<{ horse: HorseDetail }>(`${BASE}/horses/${horseId}/formfav`, target),
  unlinkRaceData: (horseId: string) => api.post<{ horse: HorseDetail }>(`${BASE}/horses/${horseId}/formfav/remove`, {}),
  setRaceAlerts: (horseId: string, on: boolean) => api.post<{ alertsOn: boolean }>(`${BASE}/horses/${horseId}/formfav/alerts`, { on }),

  feed: (scope: "all" | "following", before?: string | null, signal?: AbortSignal) =>
    api.get<FeedPage>(`${BASE}/feed${q({ scope, before })}`, { signal }),
  newCount: (scope: "all" | "following", since: string) => api.get<{ count: number }>(`${BASE}/feed/new${q({ scope, since })}`),
  createPost: (input: { body: string; kind?: "update" | "announcement"; horseId?: string | null; visibility?: "members" | "followers"; shareable?: boolean; imageIds?: string[] }) =>
    api.post<{ post: Post }>(`${BASE}/posts`, input),
  editPost: (id: string, body: string) => api.patch<{ post: Post }>(`${BASE}/posts/${id}`, { body }),
  removePost: (id: string) => api.post<{ ok: true }>(`${BASE}/posts/${id}/remove`, {}),
  like: (id: string, on: boolean) => api.post<{ liked: boolean; likes: number }>(`${BASE}/posts/${id}/like`, { on }),
  comments: (id: string) => api.get<{ comments: Comment[] }>(`${BASE}/posts/${id}/comments`),
  addComment: (id: string, body: string) => api.post<{ comment: Comment }>(`${BASE}/posts/${id}/comments`, { body }),
  removeComment: (id: string) => api.post<{ ok: true }>(`${BASE}/comments/${id}/remove`, {}),
  removeUpload: (id: string) => api.post<{ ok: true }>(`${BASE}/uploads/${id}/remove`, {}),
};

/* ---------- Photo uploads ---------- */

/**
 * Large photos are resized in the browser (longest side 2048px) before upload, so phone
 * pictures upload quickly and stay under the 6 MB limit. GIFs are sent as they are.
 */
export async function preparePhoto(file: File): Promise<{ blob: Blob; type: string; width: number; height: number }> {
  if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) throw new Error("Choose a JPG, PNG, WebP or GIF photo.");
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("That photo couldn't be read.");
  const { width, height } = bitmap;
  const MAX = 2048;
  if (file.type === "image/gif" || (Math.max(width, height) <= MAX && file.size <= 2.5 * 1024 * 1024)) {
    bitmap.close?.();
    if (file.size > 6 * 1024 * 1024) throw new Error("Photos can be up to 6 MB.");
    return { blob: file, type: file.type, width, height };
  }
  const scale = Math.min(1, MAX / Math.max(width, height));
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  const type = file.type === "image/png" ? "image/png" : "image/jpeg";
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.86));
  if (!blob) throw new Error("That photo couldn't be prepared.");
  if (blob.size > 6 * 1024 * 1024) throw new Error("Photos can be up to 6 MB.");
  return { blob, type, width: w, height: h };
}

async function uploadRaw<T>(path: string, file: File, extra: Record<string, string> = {}): Promise<T> {
  const photo = await preparePhoto(file);
  // apiRaw: same-origin "/api/..." in production like before, plus the app's session handling (one
  // silent renewal when the session has expired, so a long-open tab doesn't fail its first upload)
  // and friendly error messages. It throws on any failure.
  const response = await apiRaw(`${path}${q({ width: photo.width, height: photo.height, ...extra })}`, {
    method: "POST",
    headers: { "Content-Type": photo.type },
    body: photo.blob,
  });
  return (await response.json().catch(() => ({}))) as T;
}

export const uploadHorseImage = (horseId: string, file: File) =>
  uploadRaw<{ image: HorseImage; coverImageId: string }>(`${BASE}/horses/${horseId}/images`, file);
export const HORSE_VIDEO_SECONDS = 180;
export const MAX_HORSE_VIDEOS = 3;

/**
 * Adds a video to a horse (MP4, MOV or WebM, up to 3 minutes). The browser reads its length and
 * captures a frame as the poster; a missing poster only means a play icon is shown instead.
 */
export async function uploadHorseVideo(horseId: string, file: File): Promise<{ image: HorseImage }> {
  const type = videoType(file);
  if (!type) throw new Error("Videos must be MP4, MOV or WebM.");
  if (file.size > 100 * 1024 * 1024) throw new Error("Videos can be up to 100 MB. Trim the clip, or record at 1080p instead of 4K.");
  const info = await inspectVideo(file);
  if (info.duration > HORSE_VIDEO_SECONDS + 0.5) throw new Error("Videos can be up to 3 minutes long.");
  const response = await apiRaw(
    `${BASE}/horses/${horseId}/videos${q({
      duration: info.duration ? Math.round(info.duration) : null,
      width: info.width || null,
      height: info.height || null,
    })}`,
    { method: "POST", headers: { "Content-Type": type }, body: file },
  );
  const data = (await response.json().catch(() => ({}))) as { image?: HorseImage };
  if (!data.image?.id) throw new Error("The video couldn't be uploaded. Try again.");
  const image = data.image;
  if (info.poster) {
    await apiRaw(`${BASE}/horses/${horseId}/images/${image.id}/poster`, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: info.poster })
      .then(() => (image.hasPoster = true))
      .catch(() => undefined);
  }
  return { image };
}

export const uploadPostImage = (file: File) =>
  uploadRaw<{ image: { id: string; width: number | null; height: number | null } }>(`${BASE}/uploads`, file);

/* ---------- Formatting ---------- */

export const STATUS_LABELS: Record<HorseStatus, string> = {
  racing: "Racing",
  training: "In training",
  resting: "Resting",
  injured: "Injured",
  retired: "Retired",
  for_sale: "For sale",
  breeding: "Breeding",
};
export const SEX_LABELS: Record<HorseSex, string> = {
  "": "—",
  colt: "Colt",
  filly: "Filly",
  mare: "Mare",
  stallion: "Stallion",
  gelding: "Gelding",
  ridgling: "Ridgling",
};

/**
 * Racing age label. A female is a filly through 4 and a mare from 5.
 * An intact male is a colt through 4 and a horse from 5. A gelding stays a gelding.
 */
export function racingSexLabel(sex: string, age: number | null): string {
  const raw = sex.trim().toLowerCase();
  if (!raw) return "";
  if (raw === "gelding") return "Gelding";
  if (raw === "ridgling") return "Ridgling";
  const female = raw === "filly" || raw === "mare";
  const intact = raw === "colt" || raw === "stallion" || raw === "horse";
  if (female) {
    if (age == null) return raw === "mare" ? "Mare" : "Filly";
    return age <= 4 ? "Filly" : "Mare";
  }
  if (intact) {
    if (age == null) return raw === "colt" ? "Colt" : "Horse";
    return age <= 4 ? "Colt" : "Horse";
  }
  return SEX_LABELS[raw as HorseSex] || sex;
}
export const SURFACE_LABELS: Record<Surface, string> = { "": "—", dirt: "Dirt", turf: "Turf", synthetic: "Synthetic" };
export const VISIBILITY_LABELS: Record<HorseVisibility, string> = {
  inherit: "Same as my inventory",
  members: "Everyone on Stayblz",
  followers: "Only my followers",
  private: "Only me",
};

export const money = (cents: number | null | undefined, compact = false) =>
  cents === null || cents === undefined
    ? "Hidden"
    : new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: compact && cents >= 100_000_00 ? 1 : 0,
        notation: compact && cents >= 100_000_00 ? "compact" : "standard",
      }).format(cents / 100);

/** Directory, profile, and Top earners all read earnings as whole cents. */
export function listedEarningsCents(person: { earningsCents?: unknown; earnings_cents?: unknown } | null | undefined): number | null {
  if (!person) return null;
  const raw = person.earningsCents ?? person.earnings_cents;
  if (raw === null || raw === undefined || raw === "") return null;
  const value = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(value) ? Math.round(value) : null;
}

/** Top earners skip hidden, empty, and amounts that would display as $0. */
export function isTopEarner(cents: number | null | undefined) {
  if (cents == null || cents < 100) return false;
  return money(cents, true) !== "$0";
}

function withListedEarnings<T extends { earningsCents?: unknown; earnings_cents?: unknown }>(person: T): T & { earningsCents: number | null } {
  return { ...person, earningsCents: listedEarningsCents(person) };
}

export function ageYearsLabel(age: number | null) {
  if (age === null) return "";
  return age === 1 ? "1 yr" : `${age} yrs`;
}

export const ageOf = (year: number | null) => (year ? ageYearsLabel(racingAgeYears(year) ?? 0) : "—");

export const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

export function timeAgo(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 45) return "just now";
  if (diff < 3600) return `${Math.round(diff / 60)}m`;
  if (diff < 86400) return `${Math.round(diff / 3600)}h`;
  if (diff < 7 * 86400) return `${Math.round(diff / 86400)}d`;
  return fmt(iso, { month: "short", day: "numeric", year: diff > 300 * 86400 ? "numeric" : undefined });
}

export const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);