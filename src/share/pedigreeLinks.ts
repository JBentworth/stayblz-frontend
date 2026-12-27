/**
 * Clickable Sire / Dam / Dam's Sire on public horse pages.
 *
 * BE #458 adds `pedigreeLinks` to the history and share responses:
 *   { sire, dam, damSire }, each { name, href, kind: "stallion" | "horse", stallionId? } or null.
 * A published stallion links to /stallions/<id>; any other parent links to /h/<code>%7C<name>.
 *
 * Before #458 is live (or when a response has no link for a parent), the parent still opens its
 * own public horse page at /h/<code>%7C<name>, the same race-data key #458 uses. Only internal
 * /stallions/ and /h/ paths are followed, so a bad href can never send a reader off Stayblz.
 */
import { decodeHorseShareId, horseSharePagePath, isHorseShareId } from "./horseShareId";

export type PedigreeLinkKind = "stallion" | "horse";

export type PedigreeLink = {
  name: string;
  href: string;
  kind: PedigreeLinkKind;
};

export type PedigreeLinks = {
  sire: PedigreeLink | null;
  dam: PedigreeLink | null;
  damSire: PedigreeLink | null;
};

export type PedigreeHrefs = {
  sire: string;
  dam: string;
  damSire: string;
};

const STALLION_PATH = /^\/stallions\/[A-Za-z0-9._~%-]{1,120}$/;

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function nameKey(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** An internal stallion or horse page path, or "" when the href is anything else. */
export function safePedigreeHref(value: unknown): string {
  if (typeof value !== "string") return "";
  const href = value.trim();
  if (!href || href.startsWith("//") || /[\s\\]/.test(href)) return "";
  if (STALLION_PATH.test(href)) return href;
  if (href.startsWith("/h/")) {
    const id = decodeHorseShareId(href.slice(3));
    return isHorseShareId(id) ? horseSharePagePath(id) : "";
  }
  return "";
}

function parseLink(value: unknown): PedigreeLink | null {
  const row = record(value);
  if (!row) return null;
  const href = safePedigreeHref(row.href);
  const name = typeof row.name === "string" ? row.name.replace(/\s+/g, " ").trim() : "";
  if (!href || !name) return null;
  return { name, href, kind: href.startsWith("/stallions/") ? "stallion" : "horse" };
}

/** `pedigreeLinks` from a history or share response (root, or nested under horse). Null when absent. */
export function parsePedigreeLinks(body: unknown): PedigreeLinks | null {
  const root = record(body);
  if (!root) return null;
  const source = record(root.pedigreeLinks) ?? record(record(root.horse)?.pedigreeLinks);
  if (!source) return null;
  return {
    sire: parseLink(source.sire),
    dam: parseLink(source.dam),
    damSire: parseLink(source.damSire),
  };
}

/** Public horse page for a parent by race-data key: /h/gallops%7C<name>. "" when the name cannot be a key. */
export function pedigreeHorseHref(code: "gallops" | "harness" | null | undefined, name: string): string {
  const clean = name.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const id = `${code === "harness" ? "harness" : "gallops"}|${clean}`;
  return isHorseShareId(id) ? horseSharePagePath(id) : "";
}

/**
 * Href for each displayed parent. Uses the API link when it names the same horse (or names none),
 * otherwise the parent's own public horse page. Empty when there is no name to link.
 */
export function resolvePedigreeHrefs(input: {
  code: "gallops" | "harness" | null | undefined;
  sire: string;
  dam: string;
  damSire: string;
  links?: Array<PedigreeLinks | null | undefined>;
}): PedigreeHrefs {
  const pick = (key: keyof PedigreeLinks, shown: string): string => {
    const name = shown.replace(/\s+/g, " ").trim();
    if (!name) return "";
    for (const links of input.links ?? []) {
      const link = links?.[key];
      if (link && (!link.name || nameKey(link.name) === nameKey(name))) return link.href;
    }
    return pedigreeHorseHref(input.code, name);
  };
  return {
    sire: pick("sire", input.sire),
    dam: pick("dam", input.dam),
    damSire: pick("damSire", input.damSire),
  };
}
