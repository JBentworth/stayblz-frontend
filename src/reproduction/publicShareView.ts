import type { PublicReport } from "./types";

function text(value: unknown, max = 200): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  return cleaned.slice(0, max);
}

/** Same-origin paths and https images only. */
export function publicShareImageUrl(value: unknown): string | null {
  const raw = text(value, 500);
  if (!raw) return null;
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" ? raw : null;
  } catch {
    return null;
  }
}

export type PublicShareExtras = {
  sentAt: string | null;
  barnLogoUrl: string | null;
  marePhotoUrl: string | null;
};

/** Optional fields the current public report may grow later. Missing keys stay hidden. */
export function publicShareExtras(report: PublicReport): PublicShareExtras {
  const raw = report as PublicReport & Record<string, unknown>;
  const mare = report.mare as PublicReport["mare"] & Record<string, unknown>;
  return {
    sentAt: text(raw.sentAt ?? raw.sent_at, 40),
    barnLogoUrl: publicShareImageUrl(raw.stableLogoUrl ?? raw.barnLogoUrl ?? raw.logoUrl),
    marePhotoUrl: publicShareImageUrl(mare.photoUrl ?? mare.photo ?? raw.marePhotoUrl),
  };
}

/** Quiet identity line. Omits the mare name when the report title already has it. */
export function mareIdentityLine(title: string, mare: { name: string; breed: string; color: string }): string {
  const namedInTitle = title.toLowerCase().includes(mare.name.toLowerCase());
  return [namedInTitle ? "" : mare.name, mare.breed, mare.color]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" · ");
}

export function barnInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "B";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}
