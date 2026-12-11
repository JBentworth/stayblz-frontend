import { api, apiUpload } from "../../api";
import { zoneDay } from "../../appTime";

/* ==========================================================================
   Horse papers — /api/horse-papers (backend routes/horsePapers.ts).
   A horse's microchip / ID, Coggins test, health certificate, registration papers and other papers,
   each with an optional photo or PDF. Only the horse's owners can see or change them.
   ========================================================================== */

export type PaperKind = "microchip" | "coggins" | "health" | "registration" | "other";

export interface PaperFile {
  name: string;
  type: string;
  size: number;
}

export interface HorsePaper {
  id: string;
  kind: PaperKind;
  label: string;
  number: string;
  issuedOn: string | null;
  expiresOn: string | null;
  notes: string;
  file: PaperFile | null;
  addedBy: { id: string; name: string; me: boolean } | null;
  canRemove: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaperDetails {
  kind: PaperKind;
  label: string;
  number: string;
  issuedOn: string;
  expiresOn: string;
  notes: string;
}

/** Words per kind: the name, what its number and dates are called, and the short tag on the list. */
export const KINDS: Record<
  PaperKind,
  { name: string; tag: string; number: string; numberHint: string; issued: string; expires: string | null; hint: string }
> = {
  microchip: {
    name: "Microchip / ID",
    tag: "ID",
    number: "Microchip number",
    numberHint: "e.g. 985141000123456",
    issued: "Implanted on",
    expires: null,
    hint: "The chip number, a photo of the scan or the ID card.",
  },
  coggins: {
    name: "Coggins test",
    tag: "Coggins",
    number: "Accession / test number",
    numberHint: "From the lab report",
    issued: "Blood drawn on",
    expires: "Valid until",
    hint: "The negative EIA test. Most states and tracks want one from the last 6 or 12 months.",
  },
  health: {
    name: "Health certificate",
    tag: "Health",
    number: "Certificate number",
    numberHint: "From the certificate",
    issued: "Inspected on",
    expires: "Valid until",
    hint: "The vet's certificate for travel (CVI). Usually good for about 30 days.",
  },
  registration: {
    name: "Registration papers",
    tag: "Papers",
    number: "Registration number",
    numberHint: "Breed registry number",
    issued: "Registered on",
    expires: null,
    hint: "The breed registry papers, both sides if you have them.",
  },
  other: {
    name: "Other paper",
    tag: "Other",
    number: "Number",
    numberHint: "Optional",
    issued: "Dated",
    expires: "Valid until",
    hint: "Vaccination records, insurance, bill of sale, anything you want kept with the horse.",
  },
};
export const KIND_ORDER: PaperKind[] = ["microchip", "coggins", "health", "registration", "other"];

export const MAX_PAPER_BYTES = 10 * 1024 * 1024;
/**
 * What the file picker offers. HEIC is left out on purpose: an iPhone then hands over its photos as JPEG,
 * which every browser can read (prepareFile still tries a .heic picked some other way).
 */
export const PAPER_ACCEPT = "image/jpeg,image/png,image/webp,application/pdf,.pdf";

const BASE = "/api/horse-papers";
/** `version` (the paper's updatedAt) makes the browser fetch a replaced photo instead of showing the old one. */
export const paperFileUrl = (horseId: string, paperId: string, download = false, version?: string) =>
  `${BASE}/${horseId}/${paperId}/file${download ? "?download=1" : version ? `?v=${encodeURIComponent(version)}` : ""}`;

const body = (d: PaperDetails) => ({
  kind: d.kind,
  label: d.label.trim(),
  number: d.number.trim(),
  issuedOn: d.issuedOn || null,
  expiresOn: d.expiresOn || null,
  notes: d.notes.trim(),
});

export const papers = {
  list: (horseId: string) => api.get<{ papers: HorsePaper[]; role: "lead" | "coowner" }>(`${BASE}/${horseId}`),
  add: (horseId: string, d: PaperDetails) => api.post<{ paper: HorsePaper }>(`${BASE}/${horseId}`, body(d)),
  update: (horseId: string, paperId: string, d: PaperDetails) => api.post<{ paper: HorsePaper }>(`${BASE}/${horseId}/${paperId}`, body(d)),
  remove: (horseId: string, paperId: string) => api.post<{ ok: true }>(`${BASE}/${horseId}/${paperId}/remove`, {}),
  /** Sends the file (already made ready by `prepareFile`), reporting how much has gone up. */
  upload: (horseId: string, paperId: string, file: { blob: Blob; type: string; name: string }, onProgress?: (f: number) => void) =>
    apiUpload<{ paper: HorsePaper }>(
      `${BASE}/${horseId}/${paperId}/file?name=${encodeURIComponent(file.name)}`,
      file.blob,
      { "Content-Type": file.type },
      onProgress,
    ),
};

/**
 * Gets a chosen file ready to send. PDFs go as they are. Photos are redrawn as JPEG (at most 3000 px on the long
 * side, sharp enough to read): that turns iPhone HEIC photos into something every browser shows, and drops the
 * photo's hidden details such as where it was taken.
 */
export async function prepareFile(file: File): Promise<{ blob: Blob; type: string; name: string }> {
  const isPdf = file.type === "application/pdf" || (!file.type && /\.pdf$/i.test(file.name));
  if (isPdf) {
    if (file.size > MAX_PAPER_BYTES) throw new Error("Files can be up to 10 MB.");
    return { blob: file, type: "application/pdf", name: file.name || "paper.pdf" };
  }
  if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name))
    throw new Error("Add a photo (JPG, PNG, WebP or an iPhone photo) or a PDF.");
  if (file.size > 40 * 1024 * 1024) throw new Error("That photo is too big. Try a smaller one, or a PDF up to 10 MB.");
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("That photo couldn't be read here. Save it as a JPG or PDF and try again.");
  const MAX = 3000;
  const scale = Math.min(1, MAX / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close?.();
    throw new Error("That photo couldn't be prepared. Try again.");
  }
  ctx.fillStyle = "#ffffff"; // see-through parts of a PNG become white paper, not black
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  let blob: Blob | null = null;
  for (const quality of [0.9, 0.8, 0.65]) {
    blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= MAX_PAPER_BYTES) break;
  }
  if (!blob) throw new Error("That photo couldn't be prepared. Try again.");
  if (blob.size > MAX_PAPER_BYTES) throw new Error("Files can be up to 10 MB.");
  const base = (file.name || "paper").replace(/\.[^.]+$/, "") || "paper";
  return { blob, type: "image/jpeg", name: `${base}.jpg` };
}

/** "2026-03-01" → a whole-day number (same scale as appTime's zoneDay). */
function dayNumber(day: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86_400_000) : null;
}

export type ExpiryState = { tone: "ok" | "soon" | "expired"; words: string } | null;

/** How a paper stands today (Utah date): expired, expiring within 30 days, or still good. */
export function expiryState(expiresOn: string | null, now: number = Date.now()): ExpiryState {
  if (!expiresOn) return null;
  const end = dayNumber(expiresOn);
  if (end === null) return null;
  const left = end - zoneDay(now);
  if (left < 0) return { tone: "expired", words: left === -1 ? "Expired yesterday" : `Expired ${-left} days ago` };
  if (left === 0) return { tone: "soon", words: "Expires today" };
  if (left <= 30) return { tone: "soon", words: left === 1 ? "Expires tomorrow" : `Expires in ${left} days` };
  return { tone: "ok", words: "Valid" };
}

/** The same calendar date `months` later ("2026-01-31" + 1 → "2026-02-28"), for the quick expiry buttons. */
export function addMonths(day: string, months: number) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return "";
  const y = +m[1];
  const mo = +m[2] - 1 + months;
  const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  const d = new Date(Date.UTC(y, mo, Math.min(+m[3], last)));
  return d.toISOString().slice(0, 10);
}

export function addDays(day: string, days: number) {
  const n = dayNumber(day);
  return n === null ? "" : new Date((n + days) * 86_400_000).toISOString().slice(0, 10);
}

export const fileSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
