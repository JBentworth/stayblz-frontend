import { Link } from "react-router-dom";
import { ApiError } from "../../api";
import { dateText } from "./options";
import { stallionPicture } from "./api";
import type { FarmContact, StallionCard, StallionPhotoCredit, StallionProfile } from "./types";
import { photoCreditName, preferredStallionPhotoUrl } from "./photo";

export { cspSafeImage, photoCreditName, preferredStallionPhotoUrl, safeImage } from "./photo";

/** A missing `unclaimed` flag is an owned listing (older responses, and claimed horses). */
export const isUnclaimed = (s: { unclaimed?: boolean }) => s.unclaimed === true;

/** http(s) only. A bare domain is opened with https://. Anything else is not linked. */
export function safeWeb(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

const CLAIM_CODES: Record<string, string> = {
  farm_claim_pending: "A claim for this farm is already waiting for review.",
  stallion_claim_pending: "A claim for this stallion is already waiting for review.",
  stallion_claims_pending: "Some stallions at this farm already have a claim waiting. Those need a decision before the whole farm can be claimed.",
  claim_pending: "A claim is already waiting for review.",
  already_owner: "You already manage this.",
  already_claimed: "This farm is already on Stayblz.",
  not_unclaimed: "This stallion is already claimed.",
  claim_not_pending: "That claim has already been decided.",
  no_farm: "This stallion isn't attached to a farm, so claim him on his own.",
  claimant_gone: "The person who sent this claim no longer has an account.",
};

/** Words for a 409 from a claim. Known codes win; anything else uses the server's message. */
export function claimConflictMessage(err: unknown, fallback = "That claim couldn't be sent. Try again.") {
  if (err instanceof ApiError && err.code && CLAIM_CODES[err.code]) return CLAIM_CODES[err.code];
  return err instanceof Error && err.message ? err.message : fallback;
}

export const CLAIM_STATUS_LABEL: Record<string, string> = {
  pending: "Waiting for review",
  approved: "Approved",
  rejected: "Not approved",
  withdrawn: "Withdrawn",
};

export function ListedByBadge({ listedBy, className = "" }: { listedBy?: string; className?: string }) {
  if (listedBy !== "stayblz") return null;
  return <span className={`st-tag is-listed${className ? ` ${className}` : ""}`}>Listed by Stayblz</span>;
}

/** Farm name, linked to the farm page when the listing has a farm record. */
export function FarmName({ name, farmId }: { name: string; farmId?: string | null }) {
  const label = name.trim();
  if (!label) return null;
  if (!farmId) return <>{label}</>;
  return <Link to={`/stallions/farms/${farmId}`}>{label}</Link>;
}

export function farmLabel(s: Pick<StallionCard, "farm" | "farmContact">) {
  return (s.farm || s.farmContact?.name || "").trim();
}

/** Phone, email, website and location. Empty fields are skipped. Nothing renders when all are empty. */
export function FarmContactList({
  contact,
  className = "st-contact",
  hideLocation = false,
}: {
  contact?: FarmContact | null;
  className?: string;
  /** Stallion profiles already show where he stands, so a bare farm location is omitted there. */
  hideLocation?: boolean;
}) {
  if (!contact) return null;
  const web = safeWeb(contact.website);
  const phone = contact.phone?.trim() ?? "";
  const email = contact.email?.trim() ?? "";
  const location = hideLocation ? "" : (contact.location?.trim() ?? "");
  const socials = farmSocials(contact);
  if (!phone && !email && !web && !location && !socials.length) return null;
  return (
    <ul className={className}>
      {phone && (
        <li>
          <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a>
        </li>
      )}
      {email && (
        <li>
          <a href={`mailto:${email}`}>{email}</a>
        </li>
      )}
      {web && (
        <li>
          <a href={web} target="_blank" rel="noreferrer">
            {contact.website.replace(/^https?:\/\//i, "")}
          </a>
        </li>
      )}
      {location && <li>{location}</li>}
      {socials.length > 0 && (
        <li className="st-socials">
          {socials.map((item) => (
            <a key={item.label} href={item.href} target="_blank" rel="noreferrer">{item.label}</a>
          ))}
        </li>
      )}
    </ul>
  );
}

const SOCIALS: { key: "facebook" | "instagram" | "x" | "youtube"; label: string }[] = [
  { key: "facebook", label: "Facebook" },
  { key: "instagram", label: "Instagram" },
  { key: "x", label: "X" },
  { key: "youtube", label: "YouTube" },
];

export function farmSocials(contact?: FarmContact | null) {
  if (!contact) return [];
  return SOCIALS.flatMap((item) => {
    const href = safeWeb(contact[item.key]);
    return href ? [{ label: item.label, href }] : [];
  });
}

/** One line for a directory card: phone, email and website. */
export function FarmContactBrief({ contact }: { contact?: FarmContact | null }) {
  if (!contact) return null;
  const web = safeWeb(contact.website);
  const bits = [contact.phone?.trim(), contact.email?.trim()].filter(Boolean) as string[];
  if (!bits.length && !web) return null;
  return (
    <p className="st-card-contact">
      {bits.join(" · ")}
      {web && (
        <>
          {bits.length ? " · " : ""}
          <a href={web} target="_blank" rel="noreferrer">
            {contact.website.replace(/^https?:\/\//i, "")}
          </a>
        </>
      )}
    </p>
  );
}

/**
 * The public photo, when this stallion has no owner-uploaded picture. An uploaded cover (photo or video)
 * wins, so a sourced image is never shown in its place.
 */
/** True when the card or page can show a real picture, including a sourced photo. */
export function hasStallionPhoto(stallion: Pick<StallionCard, "cover" | "photo" | "photoUrl">) {
  return !!(stallionPicture(stallion.cover) || sourcedStallionPhoto(stallion));
}

/** Detail-page only: missing photo, description, or sire/dam. The directory grid does not use this. */
export function stallionProfileIncomplete(
  stallion: Pick<StallionProfile, "cover" | "photo" | "photoUrl" | "description" | "pedigree">,
) {
  return !hasStallionPhoto(stallion) || !stallion.description?.trim() || !stallion.pedigree?.s || !stallion.pedigree?.d;
}

export function sourcedStallionPhoto(
  stallion: Pick<StallionCard, "cover" | "photo" | "photoUrl">,
): StallionPhotoCredit | null {
  if (stallionPicture(stallion.cover)) return null;
  const url = preferredStallionPhotoUrl(stallion);
  if (!url) return null;
  if (stallion.photo) return { ...stallion.photo, url };
  return { url, credit: "", licenseUrl: "", pageUrl: "", source: "" };
}

/**
 * Attribution for a sourced photo. Always visible when that photo is on screen: the credit links to the
 * source page, and the license is its own link (CC BY / BY-SA).
 */
export function PhotoCredit({ photo }: { photo: StallionPhotoCredit }) {
  const page = safeWeb(photo.pageUrl);
  const license = safeWeb(photo.licenseUrl);
  const name = photoCreditName(photo);
  return (
    <p className="st-photo-credit">
      Photo: {page ? <a href={page} target="_blank" rel="noreferrer">{name}</a> : name}
      {license ? (
        <>
          {" "}
          (<a href={license} target="_blank" rel="noreferrer">license</a>)
        </>
      ) : null}
    </p>
  );
}

/** Race-record and pedigree pages, plus the listing source, in one small line. */
export function RosterSources({
  source,
  sourceUrl,
  raceRecordSourceUrl,
  pedigreeSourceUrl,
  recordAsOf,
}: Pick<StallionProfile, "source" | "sourceUrl" | "raceRecordSourceUrl" | "pedigreeSourceUrl" | "recordAsOf">) {
  const links = [
    { label: source?.trim() || "Listing", href: safeWeb(sourceUrl) },
    { label: "Race record", href: safeWeb(raceRecordSourceUrl) },
    { label: "Pedigree", href: safeWeb(pedigreeSourceUrl) },
  ].filter((item) => item.href);
  if (!links.length && !recordAsOf) return null;
  return (
    <p className="st-source">
      Sources
      {links.map((item) => (
        <span key={item.label}>
          {" · "}
          <a href={item.href!} target="_blank" rel="noreferrer">{item.label}</a>
        </span>
      ))}
      {recordAsOf ? ` · as of ${dateText(recordAsOf)}` : ""}
    </p>
  );
}

/** "Info from X, updated <date>". Hidden when there is no source and no link. */
export function SourceLine({
  source,
  sourceUrl,
  sourceUpdatedAt,
  className = "st-source",
}: {
  source?: string;
  sourceUrl?: string;
  sourceUpdatedAt?: string | null;
  className?: string;
}) {
  const name = source?.trim() ?? "";
  const href = safeWeb(sourceUrl);
  if (!name && !href) return null;
  const when = sourceUpdatedAt ? dateText(sourceUpdatedAt) : "";
  const label = name || "the source";
  return (
    <p className={className}>
      Info from {href ? <a href={href} target="_blank" rel="noreferrer">{label}</a> : label}
      {when ? `, updated ${when}` : ""}
    </p>
  );
}

/** What a held breeding request tells the mare owner when the server omits `notice`. */
export const HELD_NOTICE =
  "This farm isn't on Stayblz yet, so this wasn't sent as a chat. Use the farm's phone, email or website. Your request is saved, and the farm will see it if they claim the listing.";
