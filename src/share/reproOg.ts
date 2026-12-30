/**
 * Open Graph tags for /repro/share/:token. Used by Vercel middleware so
 * iMessage, WhatsApp, and other crawlers can read a preview without running
 * the app. Previews name the barn and the kind of update only.
 */
import type { ShareMeta } from "./ogDocument";
import { injectPrivateShareMeta, privateShareHtml } from "./privateShare";
import { parseReproPreview, reproKindLabel, type ReproPreview } from "./reproPreview";

export const REPRO_SHARE_FALLBACK_IMAGE = "https://stayblz-app.com/images/og-repro.png";
export const REPRO_SHARE_IMAGE_WIDTH = 1200;
export const REPRO_SHARE_IMAGE_HEIGHT = 630;
/** Backend tokens are 24 random bytes as base64url (32 characters). */
export const REPRO_SHARE_TOKEN = /^[A-Za-z0-9_-]{24,80}$/;

export function isReproShareToken(value: string): boolean {
  return REPRO_SHARE_TOKEN.test(value);
}

export function reproShareImageUrl(token: string): string {
  // Join the card path at runtime. Middleware imports this module.
  return isReproShareToken(token)
    ? ["https://stayblz-app.com", "api", "og", "repro", token].join("/")
    : REPRO_SHARE_FALLBACK_IMAGE;
}

export function reproShareTitle(preview: ReproPreview | null | undefined): string {
  const parsed = preview ?? parseReproPreview(null);
  const kind = reproKindLabel(parsed.reportType);
  if (parsed.barnName) return `${kind} from ${parsed.barnName}`;
  return `${kind} on Stayblz`;
}

export function reproShareDescription(preview: ReproPreview | null | undefined): string {
  const parsed = preview ?? parseReproPreview(null);
  if (parsed.barnName) return `View this update from ${parsed.barnName}.`;
  return "A barn shared a reproduction update on Stayblz.";
}

export function reproShareImageAlt(preview: ReproPreview | null | undefined): string {
  const parsed = preview ?? parseReproPreview(null);
  return parsed.barnName ? `${reproKindLabel(parsed.reportType)} from ${parsed.barnName}` : "Stayblz reproduction update";
}

/** Card copy for the 1200×630 preview. Barn name is the sender when we have it. */
export function reproShareCardCopy(preview: ReproPreview | null | undefined): {
  kicker: string;
  fromLabel: string;
  hero: string;
  line: string;
  action: string;
} {
  const parsed = preview ?? parseReproPreview(null);
  const kind = reproKindLabel(parsed.reportType);
  if (parsed.barnName) {
    return {
      kicker: "Reproduction",
      fromLabel: "From",
      hero: parsed.barnName,
      line: kind,
      action: "View update",
    };
  }
  return {
    kicker: "Reproduction",
    fromLabel: "From your barn",
    hero: "An update from your barn",
    line: kind,
    action: "View update",
  };
}

export function buildReproShareMeta(token: string, preview?: ReproPreview | null): ShareMeta {
  const safe = isReproShareToken(token) ? token : "";
  const parsed = preview ?? parseReproPreview(null);
  return {
    title: reproShareTitle(parsed),
    description: reproShareDescription(parsed),
    url: safe ? `https://stayblz-app.com/repro/share/${safe}` : "https://stayblz-app.com/",
    image: safe ? reproShareImageUrl(safe) : REPRO_SHARE_FALLBACK_IMAGE,
    imageAlt: reproShareImageAlt(parsed),
    imageWidth: REPRO_SHARE_IMAGE_WIDTH,
    imageHeight: REPRO_SHARE_IMAGE_HEIGHT,
    imageType: "image/png",
    ogType: "website",
  };
}

export function injectReproShareMeta(html: string, meta: ShareMeta): string {
  return injectPrivateShareMeta(html, meta);
}

export function reproShareHtml(token: string, preview?: ReproPreview | null): string {
  return privateShareHtml(buildReproShareMeta(token, preview));
}
