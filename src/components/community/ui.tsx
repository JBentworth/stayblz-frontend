import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { CatalogEntry } from "../auction/CatalogEntry";
import { HorseCover } from "./horseCover";
import { useAuth } from "../../auth";
import { isShareablePost } from "../../share/links";
import { warmFramedCards } from "../../share/warmCard";
import { ShareButton } from "../../share/ShareButton";
import "../../care/care.css";
import { useConfirm } from "../ui/Confirm";
import { isEarningsNote } from "./earningsNote";
import { displayBreed } from "../../displayBreed";
import { horseSharePath } from "../../share/horseProfile";
import { useBackToClose } from "../ui/useBackToClose";
import AvatarFace from "../account/AvatarFace";
import {
  racingSexLabel,
  STATUS_LABELS,
  community,
  errorText,
  horseImageUrl,
  money,
  ordinal,
  postImageUrl,
  timeAgo,
  uploadPostImage,
  type Comment,
  type Horse,
  type HorseStatus,
  type Person,
  type Post,
  type Surface,
} from "./api";
import { racingAgeYears } from "../../share/racingAge";
import { HorseShareBlock } from "./HorseShare";
import ReportButton from "../safety/ReportButton";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";
import { careerView, catalogLinked, catalogPageUrl, honestStatLabels } from "../../horses/careerSummary";
import { followedHorsePath, isFollowedHorse } from "../../horses/followedHorse";
import { horseCareerSummaryOn, useFeatures } from "../../features/flags";
import { formatHorsePedigree } from "../../horses/horsePedigree";
import { displayHorseName } from "../../nominations/horseName";
import { usDistance } from "../stayblz-data/usDistance";
import "./community-glass.css";
import { fmtDateTime, fmtDayOrDate } from "../../appTime";
import ListingDraft, { ListingDraftMeta } from "../../ai/ListingDraft";
import { listingCueNotes } from "../../ai/listingDraftRules";
import type { AiResult } from "../../ai/contract";

/* ============================== Icons ============================== */
const I = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;
export const Icon = {
  Heart: ({ filled }: { filled?: boolean }) => (
    <svg {...I} fill={filled ? "currentColor" : "none"}><path d="M12 20s-7-4.4-9.2-8.6C1.2 8.3 3 4.5 6.6 4.5c2.1 0 3.4 1.2 4.4 2.6 1-1.4 2.3-2.6 4.4-2.6 3.6 0 5.4 3.8 3.8 6.9C19 15.6 12 20 12 20z" /></svg>
  ),
  Comment: () => (<svg {...I}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>),
  Share: () => (<svg {...I}><path d="M12 16V3m-5 5 5-5 5 5M5 13v7h14v-7" /></svg>),
  Photo: () => (<svg {...I}><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="2" /><path d="m21 16-5-5-9 9" /></svg>),
  Horse: () => (<svg {...I}><path d="M4 20c0-6 2-10 7-12l3-4 1 3c3 1 5 4 5 7l-3 1-2-2-1 7" /><circle cx="15.5" cy="8.5" r=".6" fill="currentColor" /></svg>),
  Trophy: () => (<svg {...I}><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6" /></svg>),
  Flag: () => (<svg {...I}><path d="M5 21V4M5 4h12l-2 4 2 4H5" /></svg>),
  Mega: () => (<svg {...I}><path d="M4 10v4a1 1 0 0 0 1 1h2l5 4V5L7 9H5a1 1 0 0 0-1 1z" /><path d="M16 8.5a5 5 0 0 1 0 7" /></svg>),
  Plus: () => (<svg {...I}><path d="M12 5v14M5 12h14" /></svg>),
  Close: () => (<svg {...I} width={14} height={14}><path d="M18 6 6 18M6 6l12 12" /></svg>),
  More: () => (<svg {...I}><circle cx="5" cy="12" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="19" cy="12" r="1" fill="currentColor" /></svg>),
  Arrow: () => (<svg {...I} width={14} height={14}><path d="M7 17 17 7M8 7h9v9" /></svg>),
  Left: () => (<svg {...I}><path d="M15 18l-6-6 6-6" /></svg>),
  Right: () => (<svg {...I}><path d="M9 18l6-6-6-6" /></svg>),
  Lock: () => (<svg {...I} width={14} height={14}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>),
  Users: () => (<svg {...I}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6" /></svg>),
  Search: () => (<svg {...I}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>),
  Send: () => (<svg {...I}><path d="M22 2 11 13M22 2l-7 20-4-9-9-4z" /></svg>),
  Edit: () => (<svg {...I} width={14} height={14}><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>),
  Trash: () => (<svg {...I} width={14} height={14}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>),
  Play: () => (<svg {...I} width={12} height={12} fill="currentColor" stroke="none"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>),
  Globe: () => (<svg {...I} width={14} height={14}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></svg>),
};

/* ============================== Small pieces ============================== */

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0))
    .join("")
    .toUpperCase() || "?";

/** Profile picture, or coloured initials; the hue comes from the id so each member keeps the same colour. */
export function Avatar({ id, name, size = 40 }: { id: string; name: string; size?: number }) {
  let hash = 0;
  for (const c of id || "") hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  const hue = hash % 360;
  return (
    <span
      className="cm-avatar"
      style={{ width: size, height: size, fontSize: size * 0.36, ["--cm-hue" as string]: String(hue) }}
      aria-hidden="true"
    >
      <AvatarFace id={id}>{initials(name)}</AvatarFace>
    </span>
  );
}

export function StatusBadge({ status, label }: { status: HorseStatus; label?: string }) {
  return <span className={`cm-status is-${status}`}>{label || STATUS_LABELS[status] || status}</span>;
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="cm-empty">
      {icon && <span className="cm-empty-icon">{icon}</span>}
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export function Skeletons({ count = 3, kind = "post" }: { count?: number; kind?: "post" | "card" }) {
  return (
    <div className={kind === "card" ? "cm-grid" : "cm-stack"} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={`cm-skeleton gx-glass is-${kind}`}>
          <span className="cm-sk cm-sk-a" />
          <span className="cm-sk cm-sk-b" />
          <span className="cm-sk cm-sk-c" />
        </div>
      ))}
    </div>
  );
}

export function FollowButton({
  personId,
  isFollowing,
  onChange,
  size = "md",
}: {
  personId: string;
  isFollowing: boolean;
  onChange?: (following: boolean, followers: number) => void;
  size?: "sm" | "md";
}) {
  const [on, setOn] = useState(isFollowing);
  const [busy, setBusy] = useState(false);
  const [hover, setHover] = useState(false);
  useEffect(() => setOn(isFollowing), [isFollowing]);
  async function toggle() {
    if (busy) return;
    setBusy(true);
    const next = !on;
    setOn(next);
    try {
      const r = await community.follow(personId, next);
      setOn(r.isFollowing);
      onChange?.(r.isFollowing, r.followers);
    } catch {
      setOn(!next);
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      type="button"
      className={`cm-btn cm-follow${on ? " is-on" : " cm-btn-primary"}${size === "sm" ? " cm-btn-sm" : ""}`}
      aria-pressed={on}
      disabled={busy}
      onClick={toggle}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      {on ? (hover ? "Unfollow" : "Following") : "Follow"}
    </button>
  );
}

function Pedigree({ horse, canEdit }: { horse: Horse; canEdit: boolean }) {
  if (formatHorsePedigree(horse) || !canEdit) return null;
  return (
    <div className="cm-pedigree">
      <Link className="cm-pedigree-add" to={`/account/horses?edit=${horse.id}`}>Add pedigree</Link>
    </div>
  );
}

/* ============================== Horse card ============================== */

export type HorseCardTrainer = {
  owner: string;
  client?: boolean;
  stable?: string;
  statusLabel?: string;
  acquired?: string;
  valueLabel?: string;
  linkedLabel?: string;
};

export function HorseCard({
  horse,
  showOwnerTools,
  onEdit,
  onShare,
  careHref,
  photoUrl,
  profileTo,
  trainer,
  eagerPhoto = false,
}: {
  horse: Horse;
  showOwnerTools?: boolean;
  onEdit?: () => void;
  onShare?: () => void;
  careHref?: string;
  /** Stable photo, when this card is a barn record rather than a community cover. */
  photoUrl?: string | null;
  profileTo?: string;
  trainer?: HorseCardTrainer;
  /** First cards on a page load their cover immediately; later cards stay lazy. */
  eagerPhoto?: boolean;
}) {
  const flags = useFeatures();
  const careerOn = horseCareerSummaryOn(flags);
  const career = careerView(horse, careerOn);
  const labels = honestStatLabels(career);
  const years = horse.foaledYear ? racingAgeYears(horse.foaledYear) : null;
  const age = years === null ? null : years === 1 ? "1 yr" : `${years} yrs`;
  const sex = horse.sex ? racingSexLabel(horse.sex, years) : "";
  const followed = isFollowedHorse(horse);
  const canEdit = !!showOwnerTools && !!onEdit && !followed;
  const ownerContext = Boolean(profileTo || showOwnerTools) && !followed;
  const publicHref = horse.raceData?.name && horse.raceData.code
    ? horseSharePath(horse.raceData.code, horse.raceData.name, horse.trainer, { breed: horse.breed, sire: horse.sire, dam: horse.dam, damSire: horse.damSire })
    : `/community/horses/${horse.id}?view=public`;
  const href = followed ? followedHorsePath(horse) : profileTo || (ownerContext ? `/community/horses/${horse.id}` : publicHref);
  const picture = photoUrl || (horse.coverImageId ? horseImageUrl(horse.coverImageId) : "");
  const shownName = displayHorseName(horse.name, { sire: horse.sire, dam: horse.dam, foalYear: horse.foaledYear, color: horse.color, sex: horse.sex });
  return (
    <article className="cm-horse gx-glass">
      <Link to={href} className="cm-horse-media" aria-label={`Open ${shownName}'s profile`}>
        {picture ? (
          <HorseCover src={picture} eager={eagerPhoto} />
        ) : (
          <span className="cm-horse-placeholder" aria-hidden="true"><Icon.Horse /></span>
        )}
        <StatusBadge status={horse.status} label={trainer?.statusLabel} />
        {!!horse.imageCount && horse.imageCount > 1 && (
          <span className="cm-photo-count" aria-label={`${horse.imageCount} photos`}><Icon.Photo /> {horse.imageCount}</span>
        )}
        {followed && <span className="cm-private-chip">Following</span>}
        {showOwnerTools && !followed && horse.visibility && horse.visibility !== "inherit" && horse.visibility !== "members" && (
          <span className="cm-private-chip"><Icon.Lock /> {horse.visibility === "private" ? "Only you" : "Followers"}</span>
        )}
      </Link>
      <div className="cm-horse-body">
        <div className="cm-horse-title">
          <h3><Link to={href}>{shownName}</Link></h3>
          {showOwnerTools && !followed && (onEdit || onShare) && (
            <span className="cm-horse-tools">
              {onShare && (
                <button type="button" className="cm-icon-btn" onClick={onShare} aria-label={`Share ${horse.name}`} title="Share">
                  <Icon.Share />
                </button>
              )}
              {onEdit && (
                <button type="button" className="cm-icon-btn" onClick={onEdit} aria-label={`Edit ${shownName}`} title="Edit">
                  <Icon.Edit />
                </button>
              )}
            </span>
          )}
        </div>
        <HorsePedigreeLine horse={horse} />
        <p className="cm-horse-meta">{[displayBreed(horse.breed), sex && sex !== "—" ? sex : "", age, horse.color].filter(Boolean).join(" · ") || "Details not added yet"}</p>
        {trainer && (
          <p className="cm-horse-trainer">
            {trainer.client ? <span className="cm-tag">Client</span> : <span>This stable</span>}
            {trainer.client && trainer.owner ? <span>{trainer.owner}</span> : null}
            {trainer.stable ? <span>{trainer.stable}</span> : null}
            {trainer.acquired ? <span>Acquired {trainer.acquired}</span> : null}
            {trainer.valueLabel ? <span>{trainer.valueLabel}</span> : null}
            {trainer.linkedLabel ? <span className="cm-tag is-muted">{trainer.linkedLabel}</span> : null}
          </p>
        )}
        <Pedigree horse={horse} canEdit={canEdit} />
        <CatalogEntry show={catalogLinked(horse.catalog)} href={catalogPageUrl(horse.catalog)} catalogPage={horse.catalogPage} horse={{ name: horse.name, sire: horse.sire, dam: horse.dam, year: horse.foaledYear, horseId: horse.id }} from="/account/horses" />
        {careHref && !followed && (
          <Link className="cm-btn cm-horse-care" to={careHref}>Care</Link>
        )}
        {showOwnerTools && !followed && (horse.role === "coowner" || !!horse.coOwners || !!horse.pendingChanges) && (
          <p className="cm-horse-owners">
            {(horse.role === "coowner" || !!horse.coOwners) && (
              <span className="cm-tag is-muted">
                <Icon.Users /> {horse.role === "coowner" ? "Co-owned" : `Shared with ${horse.coOwners}`}
              </span>
            )}
            {!!horse.pendingChanges && (
              <button type="button" className="cm-tag cm-tag-btn" onClick={onEdit}>
                {horse.pendingChanges} to approve
              </button>
            )}
          </p>
        )}
        {!(trainer && !(horse.stats?.starts) && !(horse.stats?.wins) && horse.stats?.earningsCents == null) && (
          <dl className="cm-horse-stats">
            <div><dt>Starts</dt><dd className={careerOn && career.kind === "unknown" ? "is-pending" : undefined}>{careerOn ? labels.starts : (horse.stats?.starts ?? 0)}</dd></div>
            <div><dt>Wins</dt><dd>{careerOn ? labels.wins : (horse.stats?.wins ?? 0)}</dd></div>
            <div><dt>Earnings</dt><dd className={!careerOn && horse.stats?.earningsCents === null ? "is-hidden" : undefined}>{careerOn ? labels.earnings : money(horse.stats?.earningsCents ?? 0, true)}</dd></div>
          </dl>
        )}
      </div>
    </article>
  );
}

/* ============================== Member card ============================== */

export function PersonCard({ person, onFollow }: { person: Person; onFollow?: (p: Person) => void }) {
  return (
    <article className="cm-person gx-glass">
      <Link to={`/community/people/${person.id}`} className="cm-person-id">
        <Avatar id={person.id} name={person.name} size={52} />
        <span>
          <strong>{person.name}{person.me && <em> (you)</em>}</strong>
          <small>{person.headline || (person.followsYou ? "Follows you" : "Stayblz member")}</small>
        </span>
      </Link>
      <dl className="cm-person-stats">
        <div><dt>Horses</dt><dd>{person.horses}</dd></div>
        <div><dt>Wins</dt><dd>{person.wins}</dd></div>
        <div><dt>Earnings</dt><dd className={person.earningsCents === null ? "is-hidden" : undefined}>{money(person.earningsCents, true)}</dd></div>
        <div><dt>Followers</dt><dd>{person.followers}</dd></div>
      </dl>
      <div className="cm-person-actions">
        {person.me ? (
          <Link className="cm-btn cm-btn-sm" to="/account/horses">Manage my horses</Link>
        ) : (
          <FollowButton
            personId={person.id}
            isFollowing={person.isFollowing}
            size="sm"
            onChange={(isFollowing, followers) => onFollow?.({ ...person, isFollowing, followers })}
          />
        )}
        <Link className="cm-btn cm-btn-sm cm-btn-ghost" to={`/community/people/${person.id}`}>View profile <Icon.Arrow /></Link>
      </div>
    </article>
  );
}

/* ============================== Photo viewer ============================== */

/**
 * Full-screen photo viewer. Rendered on <body>: inside a post card (a glass card with backdrop-filter) a fixed
 * overlay only covers the card, so on phones the close button could sit off screen while the page can't scroll —
 * the "can't get out of the photo" report. Close: the × (below the iPhone status bar), the dark area, Escape, or Back.
 */
export function Lightbox({ urls, start, onClose }: { urls: string[]; start: number; onClose: () => void }) {
  const [index, setIndex] = useState(start);
  const closeRef = useRef<HTMLButtonElement>(null);
  const close = useBackToClose(onClose);
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") setIndex((i) => (i + 1) % urls.length);
      if (e.key === "ArrowLeft") setIndex((i) => (i - 1 + urls.length) % urls.length);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      previous?.focus();
    };
  }, [close, urls.length]);
  return createPortal(
    <div className="cm-lightbox gx-layer" role="dialog" aria-modal="true" aria-label="Photo viewer">
      <button type="button" className="cm-lightbox-scrim" tabIndex={-1} aria-label="Close" onClick={close} />
      <img src={urls[index]} alt="" />
      <button ref={closeRef} type="button" className="cm-icon-btn cm-lightbox-close" onClick={close} aria-label="Close photo viewer"><Icon.Close /></button>
      {urls.length > 1 && (
        <>
          <button type="button" className="cm-icon-btn cm-lightbox-prev" onClick={() => setIndex((i) => (i - 1 + urls.length) % urls.length)} aria-label="Previous photo"><Icon.Left /></button>
          <button type="button" className="cm-icon-btn cm-lightbox-next" onClick={() => setIndex((i) => (i + 1) % urls.length)} aria-label="Next photo"><Icon.Right /></button>
          <span className="cm-lightbox-count">{index + 1} / {urls.length}</span>
        </>
      )}
    </div>,
    document.body,
  );
}

/* ============================== Post card ============================== */

const KIND_LABEL: Record<Post["kind"], { label: string; icon: ReactNode } | null> = {
  update: null,
  horse_update: { label: "Horse update", icon: <Icon.Horse /> },
  new_horse: { label: "New horse", icon: <Icon.Plus /> },
  result: { label: "Race result", icon: <Icon.Flag /> },
  achievement: { label: "Winner", icon: <Icon.Trophy /> },
  announcement: { label: "Announcement", icon: <Icon.Mega /> },
  horse_share: { label: "Shared a horse", icon: <Icon.Horse /> },
};

const surfaceText = (s: Surface) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");

export function PostCard({ post, onChange, onRemoved }: { post: Post; onChange?: (p: Post) => void; onRemoved?: (id: string) => void }) {
  const { user } = useAuth();
  const confirm = useConfirm();
  const [p, setP] = useState(post);
  const [showComments, setShowComments] = useState(false);
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.body);
  const [viewer, setViewer] = useState<number | null>(null);
  const [error, setError] = useState("");
  useEffect(() => setP(post), [post]);
  const update = (next: Post) => {
    setP(next);
    onChange?.(next);
  };
  const earningsNote = isEarningsNote(p.result?.raceName);
  const kind = earningsNote ? KIND_LABEL.horse_update : KIND_LABEL[p.kind];

  async function like() {
    const on = !p.liked;
    const optimistic = { ...p, liked: on, likes: p.likes + (on ? 1 : -1) };
    setP(optimistic);
    try {
      const r = await community.like(p.id, on);
      update({ ...optimistic, liked: r.liked, likes: r.likes });
    } catch {
      setP(p);
    }
  }
  async function remove() {
    setMenu(false);
    const sure = await confirm({
      title: "Remove this post?",
      message: "It's removed for everyone, with its photos, likes and comments. This can't be undone.",
      confirmLabel: "Remove post",
      cancelLabel: "Keep post",
      tone: "danger",
    });
    if (!sure) return;
    try {
      await community.removePost(p.id);
      onRemoved?.(p.id);
    } catch (e) {
      setError(errorText(e, "The post couldn't be removed."));
    }
  }
  async function saveEdit() {
    try {
      const before = p.images.map((image) => image.id).join(",");
      const r = await community.editPost(p.id, draft);
      if (r.post) {
        const imageId = r.post.images[0]?.id;
        if (imageId && r.post.images.map((image) => image.id).join(",") !== before) warmFramedCards(r.post.id, [imageId]);
        update(r.post);
      }
      setEditing(false);
      setError("");
    } catch (e) {
      setError(errorText(e, "Your changes couldn't be saved."));
    }
  }

  const urls = (p.imageUrls?.length ? p.imageUrls : p.images.map((i) => postImageUrl(i.id))).filter(
    (url) => url.startsWith("/") || url.startsWith("https://") || url.startsWith("blob:") || url.startsWith("data:"),
  );
  const shareable = isShareablePost(p);
  return (
    <article className={`cm-post gx-glass${p.kind === "announcement" ? " is-announcement" : ""}${p.kind === "achievement" ? " is-achievement" : ""}`}>
      {p.example && <p className="cm-example-flag">Example — sample post for review, not a real one</p>}
      <header className="cm-post-head">
        <Link to={`/community/people/${p.author.id}`} className="cm-post-author">
          <Avatar id={p.author.id} name={p.author.name} size={42} />
          <span>
            <strong>{p.author.name}</strong>
            <small>
              {p.author.headline && <>{p.author.headline} · </>}
              <time dateTime={p.createdAt} title={fmtDateTime(p.createdAt, { dateStyle: "medium", timeStyle: "short" })}>{timeAgo(p.createdAt)}</time>
              {p.editedAt && " · edited"}
              {p.visibility === "followers" && <> · <Icon.Lock /> Followers</>}
              {shareable && p.visibility !== "followers" && <> · <Icon.Globe /> Public</>}
            </small>
          </span>
        </Link>
        {kind && <span className={`cm-kind is-${p.kind}`}>{kind.icon} {kind.label}</span>}
        {!p.mine && user && <ReportButton targetType="post" targetId={p.id} />}
        {p.mine && (
          <div className="cm-menu">
            <button type="button" className="cm-icon-btn" aria-label="Post options" aria-expanded={menu} onClick={() => setMenu((v) => !v)}><Icon.More /></button>
            {menu && (
              <div className="cm-menu-list gx-glass" role="menu">
                <button type="button" role="menuitem" onClick={() => { setEditing(true); setMenu(false); setDraft(p.body); }}><Icon.Edit /> Edit text</button>
                <button type="button" role="menuitem" className="is-danger" onClick={remove}><Icon.Trash /> Remove post</button>
              </div>
            )}
          </div>
        )}
      </header>

      {editing ? (
        <div className="cm-edit">
          <textarea value={draft} maxLength={2000} rows={3} onChange={(e) => setDraft(e.target.value)} aria-label="Edit post" />
          <div className="cm-row-end">
            <button type="button" className="cm-btn cm-btn-sm cm-btn-ghost" onClick={() => setEditing(false)}>Cancel</button>
            <button type="button" className="cm-btn cm-btn-sm cm-btn-primary" onClick={saveEdit}>Save</button>
          </div>
        </div>
      ) : (
        p.body && <p className="cm-post-body">{p.body}</p>
      )}

      {earningsNote && p.result && !p.body.trim() && (
        <p className="cm-post-body">
          {p.result.raceName}
          {p.result.earningsCents ? ` — ${money(p.result.earningsCents)}` : ""}
        </p>
      )}

      {p.result && !earningsNote && (
        <div className={`cm-result${p.result.finish === 1 ? " is-win" : ""}`}>
          <span className="cm-result-pos">{p.result.finish ? ordinal(p.result.finish) : "DNF"}</span>
          <span className="cm-result-text">
            <strong>{p.result.raceName || "Race"}</strong>
            <small>
              {[p.result.track, p.result.raceDate ? fmtDayOrDate(p.result.raceDate) : null, usDistance(p.result.distance), surfaceText(p.result.surface)]
                .filter(Boolean)
                .join(" · ")}
              {p.result.fieldSize ? ` · ${p.result.fieldSize} runners` : ""}
            </small>
          </span>
          {p.result.earningsCents !== undefined && p.result.earningsCents > 0 && <span className="cm-result-money">{money(p.result.earningsCents)}</span>}
        </div>
      )}

      {urls.length > 0 && (
        <div className={`cm-photos is-${Math.min(urls.length, 4)}`}>
          {urls.map((u, i) => (
            <button type="button" key={u} onClick={() => setViewer(i)} aria-label={`Open photo ${i + 1} of ${urls.length}`}>
              <img src={u} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}

      {p.kind === "horse_share" ? (
        p.horse ? (
          <HorseShareBlock horse={p.horse} />
        ) : (
          <p className="cm-muted">This horse isn't available.</p>
        )
      ) : p.horse && (
        <Link to={`/community/horses/${p.horse.id}?view=public`} className="cm-horse-chip">
          {p.horse.coverImageId ? <img src={horseImageUrl(p.horse.coverImageId)} alt="" /> : <span className="cm-horse-chip-icon"><Icon.Horse /></span>}
          <span>
            <strong>{p.horse.name}</strong>
            <HorsePedigreeLine horse={p.horse} />
            <small>{[displayBreed(p.horse.breed), STATUS_LABELS[p.horse.status]].filter(Boolean).join(" · ")}</small>
          </span>
          <Icon.Arrow />
        </Link>
      )}

      {error && <p className="cm-error" role="alert">{error}</p>}

      <footer className="cm-post-actions">
        <button type="button" className={`cm-action${p.liked ? " is-liked" : ""}`} aria-pressed={p.liked} onClick={like}>
          <Icon.Heart filled={p.liked} /> <span>{p.likes || ""}</span><span className="cm-sr">{p.liked ? "Unlike" : "Like"}</span>
        </button>
        <button type="button" className="cm-action" aria-expanded={showComments} onClick={() => setShowComments((v) => !v)}>
          <Icon.Comment /> <span>{p.comments || ""}</span><span className="cm-sr">Comments</span>
        </button>
        {shareable && (
          <ShareButton
            postId={p.id}
            sharerId={user?.id ?? ""}
            authorName={p.author.name}
            horseName={p.horse?.name}
            text={p.body}
            count={p.shares ?? 0}
            onCount={(shares) => update({ ...p, shares })}
          />
        )}
      </footer>

      {showComments && <Comments postId={p.id} onCount={(n) => update({ ...p, comments: n })} />}
      {viewer !== null && <Lightbox urls={urls} start={viewer} onClose={() => setViewer(null)} />}
    </article>
  );
}

function Comments({ postId, onCount }: { postId: string; onCount: (n: number) => void }) {
  const [list, setList] = useState<Comment[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    community
      .comments(postId)
      .then((r) => live && setList(r.comments))
      .catch((e) => live && setError(errorText(e, "Comments couldn't be loaded.")));
    return () => {
      live = false;
    };
  }, [postId]);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    try {
      const r = await community.addComment(postId, text);
      const next = [...(list ?? []), r.comment];
      setList(next);
      onCount(next.length);
      setText("");
      setError("");
    } catch (err) {
      setError(errorText(err, "Your comment couldn't be posted."));
    } finally {
      setBusy(false);
    }
  }
  async function remove(id: string) {
    try {
      await community.removeComment(id);
      const next = (list ?? []).filter((c) => c.id !== id);
      setList(next);
      onCount(next.length);
    } catch (err) {
      setError(errorText(err, "That comment couldn't be removed."));
    }
  }
  return (
    <section className="cm-comments" aria-label="Comments">
      {list === null && !error && <p className="cm-muted">Loading comments…</p>}
      {list?.length === 0 && <p className="cm-muted">No comments yet. Start the conversation.</p>}
      {list?.map((c) => (
        <div key={c.id} className="cm-comment">
          <Avatar id={c.author.id} name={c.author.name} size={30} />
          <div className="cm-comment-bubble">
            <Link to={`/community/people/${c.author.id}`}>{c.author.name}</Link>
            <p>{c.body}</p>
            <small>
              {timeAgo(c.createdAt)}
              {c.canRemove && (
                <button type="button" onClick={() => remove(c.id)}>Remove</button>
              )}
            </small>
          </div>
        </div>
      ))}
      {error && <p className="cm-error" role="alert">{error}</p>}
      <form className="cm-comment-form" onSubmit={send}>
        <input value={text} maxLength={1000} placeholder="Write a comment…" aria-label="Write a comment" onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="cm-icon-btn cm-send" disabled={!text.trim() || busy} aria-label="Post comment"><Icon.Send /></button>
      </form>
    </section>
  );
}

/* ============================== Composer ============================== */

type Pending = { key: string; file: File; preview: string; id?: string; error?: string };

export type ComposerHorse = {
  id: string;
  name: string;
  sire?: string;
  dam?: string;
  damSire?: string | null;
  breed?: string;
  sex?: string;
  foaledYear?: number | null;
  color?: string;
  location?: string;
  description?: string;
  trainer?: string;
  status?: string;
};

function horseDraftFacts(horse: ComposerHorse) {
  return {
    sire: horse.sire,
    dam: horse.dam,
    damSire: horse.damSire ?? undefined,
    breed: horse.breed,
    sex: horse.sex,
    foaledYear: horse.foaledYear,
    color: horse.color,
    location: horse.location,
    description: horse.description,
    trainer: horse.trainer,
    status: horse.status,
  };
}

/** Glass horse list for the Feed composer. Portaled so feed cards cannot cover the options. */
function HorseTagPicker({
  horses,
  horseId,
  onPick,
}: {
  horses: ComposerHorse[];
  horseId: string;
  onPick: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState<{ top: number; left: number; width: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const tagged = horses.find((horse) => horse.id === horseId) ?? null;

  useLayoutEffect(() => {
    if (!open || !root.current) {
      setBox(null);
      return;
    }
    const place = () => {
      const trigger = root.current?.getBoundingClientRect();
      if (!trigger) return;
      const width = Math.min(280, Math.max(180, window.innerWidth - 32));
      let left = trigger.left;
      if (left + width > window.innerWidth - 16) left = Math.max(16, window.innerWidth - 16 - width);
      const estimated = Math.min(280, 56 + horses.length * 44);
      const below = trigger.bottom + 6;
      const top = below + estimated > window.innerHeight - 12 && trigger.top > estimated ? trigger.top - estimated - 6 : below;
      setBox({ top, left, width });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, horses.length]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      const target = event.target as Node;
      if (root.current?.contains(target) || menu.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="cm-tool cm-tool-select" ref={root}>
      <Icon.Horse />
      <button
        type="button"
        className="cm-horse-pick"
        aria-label="Tag one of your horses"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {tagged?.name || "Tag a horse"}
      </button>
      {open && box
        ? createPortal(
            <ul
              ref={menu}
              className="cm-horse-menu gx-glass is-portal"
              role="listbox"
              aria-label="Tag one of your horses"
              style={{ top: box.top, left: box.left, width: box.width }}
            >
              <li>
                <button
                  type="button"
                  role="option"
                  aria-selected={!horseId}
                  onClick={() => {
                    onPick("");
                    setOpen(false);
                  }}
                >
                  Tag a horse
                </button>
              </li>
              {horses.map((horse) => (
                <li key={horse.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={horse.id === horseId}
                    onClick={() => {
                      onPick(horse.id);
                      setOpen(false);
                    }}
                  >
                    <strong>{horse.name}</strong>
                    <HorsePedigreeLine horse={horse} />
                  </button>
                </li>
              ))}
            </ul>,
            document.body,
          )
        : null}
    </div>
  );
}

export function Composer({
  me,
  horses,
  isStaff,
  presetHorseId,
  onPosted,
}: {
  me: { id: string; name: string };
  horses: ComposerHorse[];
  isStaff?: boolean;
  presetHorseId?: string;
  onPosted: (post: Post) => void;
}) {
  const [body, setBody] = useState("");
  const [typedCue, setTypedCue] = useState("");
  const [horseId, setHorseId] = useState(presetHorseId ?? "");
  const [announcement, setAnnouncement] = useState(false);
  const [photos, setPhotos] = useState<Pending[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [draftResult, setDraftResult] = useState<AiResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const tagged = horses.find((horse) => horse.id === horseId) ?? null;
  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.preview)), []); // eslint-disable-line react-hooks/exhaustive-deps

  async function addFiles(files: FileList | null) {
    if (!files) return;
    const room = 4 - photos.length;
    const chosen = [...files].slice(0, room);
    if (files.length > room) setError("You can add up to 4 photos to a post.");
    const added: Pending[] = chosen.map((file) => ({ key: `${file.name}-${Math.random()}`, file, preview: URL.createObjectURL(file) }));
    setPhotos((list) => [...list, ...added]);
    setOpen(true);
    for (const item of added) {
      try {
        const r = await uploadPostImage(item.file);
        setPhotos((list) => list.map((p) => (p.key === item.key ? { ...p, id: r.image.id } : p)));
      } catch (e) {
        setPhotos((list) => list.map((p) => (p.key === item.key ? { ...p, error: errorText(e, "Upload failed") } : p)));
      }
    }
  }
  function removePhoto(key: string) {
    const item = photos.find((p) => p.key === key);
    if (item?.id) void community.removeUpload(item.id).catch(() => undefined);
    if (item) URL.revokeObjectURL(item.preview);
    setPhotos((list) => list.filter((p) => p.key !== key));
  }
  const uploading = photos.some((p) => !p.id && !p.error);
  const ready = photos.filter((p) => p.id).map((p) => p.id!) as string[];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || uploading || (!body.trim() && !ready.length)) return;
    setBusy(true);
    setError("");
    try {
      const r = await community.createPost({
        body,
        kind: announcement ? "announcement" : "update",
        horseId: horseId || null,
        visibility: "members",
        shareable: true,
        imageIds: ready,
      });
      photos.forEach((p) => URL.revokeObjectURL(p.preview));
      setBody("");
      setTypedCue("");
      setPhotos([]);
      setAnnouncement(false);
      setDraftResult(null);
      if (!presetHorseId) setHorseId("");
      setOpen(false);
      if (r.post) {
        const imageId = r.post.images[0]?.id ?? ready[0];
        if (imageId) warmFramedCards(r.post.id, [imageId]);
        onPosted(r.post);
      }
    } catch (err) {
      setError(errorText(err, "Your post couldn't be published."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={`cm-composer gx-glass${open ? " is-open" : ""}`} onSubmit={submit}>
      <div className="cm-composer-main">
        <Avatar id={me.id} name={me.name} size={42} />
        <textarea
          value={body}
          maxLength={2000}
          rows={open ? 3 : 1}
          placeholder={horses.length ? "Share a horse update…" : "Share an update…"}
          aria-label="Write a post"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setBody(e.target.value);
            setTypedCue(e.target.value);
          }}
        />
      </div>
      {photos.length > 0 && (
        <div className="cm-pending">
          {photos.map((p) => (
            <figure key={p.key} className={p.error ? "is-error" : !p.id ? "is-uploading" : undefined}>
              <img src={p.preview} alt="" />
              {!p.id && !p.error && <span className="cm-spinner" aria-label="Uploading" />}
              {p.error && <figcaption>{p.error}</figcaption>}
              <button type="button" className="cm-icon-btn" aria-label="Remove photo" onClick={() => removePhoto(p.key)}><Icon.Close /></button>
            </figure>
          ))}
        </div>
      )}
      {tagged ? (
        <ListingDraft
          label="Draft update with Stayblz AI"
          loadingLabel="Drafting update…"
          kind="syndicate"
          horse={tagged.name}
          horseId={tagged.id}
          facts={{ ...horseDraftFacts(tagged), notes: listingCueNotes(typedCue) }}
          max={2000}
          disabled={busy}
          onDraft={(text) => {
            setBody(text);
            setOpen(true);
          }}
          onResult={setDraftResult}
        />
      ) : null}
      <ListingDraftMeta result={draftResult} />
      {error && <p className="cm-error" role="alert">{error}</p>}
      {(open || photos.length > 0) && (
        <>
        <p className="cm-hint cm-share-note">Posts can be shared with a public link.</p>
        <div className="cm-composer-bar">
          <div className="cm-composer-tools">
            <button type="button" className="cm-tool" onClick={() => fileRef.current?.click()} disabled={photos.length >= 4}>
              <Icon.Photo /> <span>Photo</span>
            </button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
            {horses.length > 0 && !presetHorseId && (
              <HorseTagPicker
                horses={horses}
                horseId={horseId}
                onPick={(id) => {
                  setHorseId(id);
                  if (!id) setDraftResult(null);
                }}
              />
            )}
            {isStaff && (
              <button
                type="button"
                className="cm-tool cm-check"
                role="checkbox"
                aria-checked={announcement}
                onClick={() => setAnnouncement((on) => !on)}
              >
                Announcement
              </button>
            )}
          </div>
          <button type="submit" className="cm-btn cm-btn-primary" disabled={busy || uploading || (!body.trim() && !ready.length)}>
            {busy ? "Posting…" : uploading ? "Uploading…" : "Post"}
          </button>
        </div>
        </>
      )}
    </form>
  );
}
