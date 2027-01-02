import { Suspense, lazy, useEffect, useState } from "react";

const SendHorseSheet = lazy(() => import("../handoff/SendHorseSheet"));
const OwnerHandoffs = lazy(() => import("../handoff/OwnerHandoffs"));
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import HorseShareSheet from "../share/HorseShareSheet";
import { previewFromHorse } from "../share/horseLinks";
import { CommunityFollowPrompt } from "../components/racing/FollowPrompt";
import { useAuth } from "../auth";
import { fmtDay } from "../appTime";
import {
  racingSexLabel,
  SURFACE_LABELS,
  community,
  errorText,
  horseImageUrl,
  horseMediaPicture,
  money,
  ordinal,
  type HorseDetail,
  type Post,
} from "../components/community/api";
import AddToVirtualButton from "../components/virtual/AddToVirtualButton";
import RaceDataLink from "../components/community/RaceDataLink";
import { isEarningsNote } from "../components/community/earningsNote";
import { CLAIM_LABEL, OWNERSHIP_DISCLAIMER, badgeClass, claimStatusFromHorse, papersOnFile } from "../care/api";
import { useFeatures } from "../features/flags";
import SectionBoundary from "../components/status/SectionBoundary";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
import DocumentCenter from "../registry/DocumentCenter";
import RegistrySection from "../registry/RegistrySection";
import BreedConfirm, { needsBreedConfirm } from "../registry/BreedConfirm";
import PapersFold, { PapersRow } from "../registry/PapersFold";
import HorsePapersCard from "../components/community/HorsePapersCard";
import { Avatar, Composer, Empty, FollowButton, Icon, PostCard, Skeletons, StatusBadge } from "../components/community/ui";
import { HorseViewer } from "../components/community/HorseShare";
import { HorseWorkouts } from "../components/tv/WorkoutRows";
import { peekVisit, rememberVisit } from "../visitCache";
import { displayTrackSlug } from "../trackSlug";
import AuctionHistory from "../components/auction/AuctionHistory";
import SaleCatalogSection from "../components/auction/SaleCatalogSection";
import HorseNominations from "../nominations/HorseNominations";
import { displayBreed } from "../displayBreed";
import { displayHorseName } from "../nominations/horseName";
import AboutTheSire from "../components/horses/AboutTheSire";
import RaceYearStrip from "../nominations/RaceYearStrip";
import SuggestedRaces from "../nominations/SuggestedRaces";
import PublicFactsFill from "../horses/PublicFactsFill";
import HorseChallengeNominate from "../challenge/HorseChallengeNominate";
import { horseCareerSummaryOn } from "../features/flags";
import { racingAge } from "../nominations/racingAge";
import {
  CAREER_POLL_LIMIT_MS,
  CAREER_POLL_MS,
  careerView,
  racingOnlyHidden,
  shareStarts,
} from "../horses/careerSummary";
import { isBroodmare, parseHorsePageFacts } from "../horses/horsePageFacts";
import { dedupePerformanceHistory } from "../horses/performanceHistory";
import { followedHorsePath, isFollowedHorse, isVirtualHorseId } from "../horses/followedHorse";
import {
  CareerByYear,
  CareerRecordCard,
  CatalogViewCard,
  SalesHistory,
  StakesAndHighlights,
} from "../horses/CareerRecord";
import {
  HorseDetailsGrid,
  PedigreeChart,
  ProduceRecord,
  TrainerOwnerHistory,
} from "../horses/HorsePageFactsView";

function cleanRaceNote(note: string | null | undefined): string {
  const text = (note ?? "").trim();
  if (!text) return "";
  if (/^[{[]/.test(text)) return "";
  if (/(scraped|chart notes?|raw chart|equibase chart|formfav|ocr dump)/i.test(text)) return "";
  if (text.length > 180 && /(https?:\/\/|pdf|chart)/i.test(text)) return "";
  return text;
}

function papersStatus(horse: HorseDetail, count: number | null) {
  const confirmed = horse.breedConfirmed || horse.breedConfirmStatus === "confirmed";
  const breed = confirmed ? "Breed confirmed" : "Breed not confirmed";
  if (count === null) return breed;
  return `${count} ${count === 1 ? "document" : "documents"} · ${breed}`;
}

export type BarnContext = {
  owner: string;
  client: boolean;
  status: string;
  stable: string;
  acquired: string;
  valueLabel: string | null;
  saddlecloth: number;
  canEdit: boolean;
  onEdit: () => void;
};

/** /community/horses/:id — one horse's profile: photos, details, race history and posts. */
export default function HorseProfile({ profileId, barn }: { profileId?: string; barn?: BarnContext } = {}) {
  const { id: routeId = "" } = useParams();
  const navigate = useNavigate();
  const [profileParams] = useSearchParams();
  const publicView = profileParams.get("view") === "public";
  const id = profileId || routeId;
  const flags = useFeatures();
  const { user } = useAuth();
  const [horse, setHorse] = useState<HorseDetail | null>(() => peekVisit<HorseDetail>(`community-horse:${profileId || routeId}`) ?? null);
  const [error, setError] = useState("");
  const [active, setActive] = useState(0);
  const [viewer, setViewer] = useState<string | null>(null);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [paperCount, setPaperCount] = useState<number | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [brokenPhoto, setBrokenPhoto] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [sendingHorse, setSendingHorse] = useState(false);
  const [filling, setFilling] = useState(false);
  const [reload, setReload] = useState(0);
  const careerOn = horseCareerSummaryOn(flags);

  useEffect(() => {
    let live = true;
    const cached = peekVisit<HorseDetail>(`community-horse:${id}`);
    setHorse(cached ?? null);
    setPosts(null);
    setPaperCount(null);
    setError("");
    setActive(0);
    const loadHorse = async () => {
      try {
        return await community.horse(id);
      } catch (first) {
        const status = first && typeof first === "object" && "status" in first ? Number((first as { status?: number }).status) : 0;
        if (![502, 503, 504].includes(status)) throw first;
        await new Promise((resolve) => window.setTimeout(resolve, 700));
        if (!live) throw first;
        return community.horse(id);
      }
    };
    loadHorse()
      .then((r) => {
        if (!live) return;
        const nextHorse = r.horse;
        if (!nextHorse?.id) {
          setError("This horse isn't available.");
          return;
        }
        if (isFollowedHorse(nextHorse)) {
          navigate(followedHorsePath(nextHorse), { replace: true });
          return;
        }
        rememberVisit(`community-horse:${id}`, nextHorse);
        setHorse(nextHorse);
        const images = Array.isArray(nextHorse.images) ? nextHorse.images : [];
        const cover = images.findIndex((i) => i.id === nextHorse.coverImageId);
        setBrokenPhoto(null);
        setActive(cover > 0 ? cover : 0);
      })
      .catch((e) => {
        if (!live) return;
        if (cached) {
          window.setTimeout(() => {
            if (live) setReload((n) => n + 1);
          }, 1200);
          return;
        }
        const status = e && typeof e === "object" && "status" in e ? Number((e as { status?: number }).status) : 0;
        if (status === 404 && isVirtualHorseId(id)) {
          navigate(`/h/${encodeURIComponent(id)}`, { replace: true });
          return;
        }
        setError(errorText(e, "This horse isn't available."));
      });
    community
      .horsePosts(id)
      .then((r) => {
        if (!live) return;
        setPosts(Array.isArray(r.posts) ? r.posts : []);
        setNext(r.next ?? null);
      })
      .catch(() => live && setPosts([]));
    return () => {
      live = false;
    };
  }, [id, navigate, reload]);

  useEffect(() => {
    if (!careerOn || !horse) return;
    const view = careerView(horse, true);
    if (view.kind !== "pending" && view.kind !== "unknown") return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      if (Date.now() - started > CAREER_POLL_LIMIT_MS) {
        window.clearInterval(timer);
        return;
      }
      community.horse(id).then((r) => setHorse(r.horse)).catch((reason) => {
        const status = reason && typeof reason === "object" && "status" in reason ? Number((reason as { status?: number }).status) : 0;
        if (status === 404) window.clearInterval(timer);
      });
    }, CAREER_POLL_MS);
    return () => window.clearInterval(timer);
  }, [careerOn, horse, id]);

  async function refreshHorse() {
    try {
      const r = await community.horse(id);
      setHorse(r.horse);
    } catch {
      /* Keep the horse already on screen. */
    }
  }

  async function more() {
    if (!next || loadingMore) return;
    setLoadingMore(true);
    try {
      const r = await community.horsePosts(id, next);
      setPosts((p) => [...(p ?? []), ...r.posts]);
      setNext(r.next);
    } finally {
      setLoadingMore(false);
    }
  }

  if (error)
    return (
      <div className="cm">
        <Empty icon={<Icon.Lock />} title="This horse isn't available">
          <p>{error}</p>
          <p>It may be private, shared only with the owner's followers, or removed.</p>
          <button type="button" className="cm-btn" onClick={() => setReload((n) => n + 1)}>Try again</button>
          <Link className="cm-btn" to="/community">Back to Feeds</Link>
        </Empty>
      </div>
    );
  if (!horse)
    return (
      <div className="cm cm-horse-page" role="status" aria-label="Loading this horse">
        <section className="cm-horse-hero gx-glass cm-horse-skel" aria-hidden="true">
          <p className="care-kicker">Loading this horse…</p>
          <span className="cm-sk cm-horse-skel-photo" />
          <span className="cm-sk cm-horse-skel-title" />
          <span className="cm-sk cm-horse-skel-line" />
          <span className="cm-horse-skel-stats">
            <span className="cm-sk" />
            <span className="cm-sk" />
            <span className="cm-sk" />
          </span>
        </section>
      </div>
    );

  // Owners are listed for everyone; shares stay private to the owners (not shown here).
  const owner = horse.owner && typeof horse.owner.id === "string" ? horse.owner : null;
  const coOwners = (Array.isArray(horse.owners) ? horse.owners : []).filter((o) => o && !o.lead && (o.status ?? "accepted") === "accepted");
  const images = Array.isArray(horse.images) ? horse.images.filter((image) => image && image.id) : [];
  const records = dedupePerformanceHistory(
    (Array.isArray(horse.records) ? horse.records : []).filter(
      (race) => race && typeof race === "object" && !race.earningsSummary && !isEarningsNote(race.raceName),
    ),
  );
  // Starts come from the races on the page. Earnings are the horse total, so an earnings note cannot change either figure.
  const stats = records.reduce(
    (sum, race) => {
      if (race.finish === 1) sum.wins += 1;
      else if (race.finish === 2) sum.places += 1;
      else if (race.finish === 3) sum.shows += 1;
      if (typeof race.raceDate === "string" && race.raceDate > (sum.lastRace ?? "")) sum.lastRace = race.raceDate;
      return sum;
    },
    { starts: records.length, wins: 0, places: 0, shows: 0, lastRace: null as string | null },
  );
  const career = careerView({ ...horse, records }, careerOn);
  let pageFacts = parseHorsePageFacts({});
  try {
    pageFacts = parseHorsePageFacts(horse as unknown as Record<string, unknown>);
  } catch {
    pageFacts = parseHorsePageFacts({});
  }
  const hideRacing = careerOn && racingOnlyHidden(horse.status);
  const earningsCents = careerOn
    ? career.figures.earningsCents
    : horse.stats?.earningsCents ?? null;
  const urls = images.map((i) => horseImageUrl(i.id));
  const current = images[active];
  const photoUrl = current ? urls[active] : "";
  const showPhoto = !!current && brokenPhoto !== photoUrl;
  const age = racingAge(horse.foaledYear);
  const displayStarts = careerOn ? career.figures.starts : stats.starts;
  const displayWins = careerOn ? career.figures.wins : stats.wins;
  const displaySeconds = careerOn ? career.figures.seconds : stats.places;
  const displayThirds = careerOn ? career.figures.thirds : stats.shows;
  const winRate = displayStarts ? Math.round(((displayWins ?? 0) / displayStarts) * 100) : 0;
  const itm = displayStarts ? Math.round((((displayWins ?? 0) + (displaySeconds ?? 0) + (displayThirds ?? 0)) / displayStarts) * 100) : 0;
  const trainer = !!(barn && flags.stableInventoryCards);
  const quietStats = trainer && (displayStarts ?? 0) === 0 && earningsCents == null && !careerOn;
  const showHistory = !trainer || records.length > 0 || careerOn;
  const showPosts = !trainer || horse.mine || (posts !== null && posts.length > 0);
  const ownerActions = !barn?.client || horse.mine;
  const facts: [string, string][] = [
    ["Breed", displayBreed(horse.breed)],
    ["Sex", typeof horse.sex === "string" && horse.sex ? racingSexLabel(horse.sex, age) : ""],
    ["Age", age !== null ? `${age} (foaled ${horse.foaledYear})` : ""],
    ["Colour", horse.color],
    ["Sire", horse.sire],
    ["Dam", horse.dam],
    ["Dam Sire", horse.damSire ?? ""],
    ["Trainer", horse.trainer],
    ["Location", horse.location],
    ["Foaling state", horse.stateBred || horse.foalingState || ""],
    ["In foal to", horse.inFoalTo || ""],
    ["Cover date", horse.coverDate || ""],
  ].filter(([, v]) => v) as [string, string][];
  const showOwnerTools = !publicView && ownerActions && (horse.mine || (flags.ownershipStates && horse.careAccess === "provider"));
  const listedBy = owner ? (
    <>
      <div className="cm-owner">
        <Link to={`/community/people/${owner.id}`} className="cm-owner-id">
          <Avatar id={owner.id} name={owner.name} size={40} />
          <span>
            <small>{horse.registryDocumented || horse.owned ? "Registry papers on file" : "Listed by"}</small>
            <strong>{owner.name}{owner.me && " (you)"}</strong>
          </span>
        </Link>
        {!owner.me && <FollowButton personId={owner.id} isFollowing={owner.isFollowing} size="sm" />}
      </div>
      {coOwners.length > 0 && (
        <ul className="cm-coowners" aria-label="Co-owners">
          {coOwners.filter((o) => o.id).map((o) => (
            <li key={o.id}>
              <Link to={`/community/people/${o.id}`} className="cm-owner-id">
                <Avatar id={o.id} name={o.name} size={32} />
                <span>
                  <small>Co-owner</small>
                  <strong>{o.name}{o.me && " (you)"}</strong>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {!horse.mine && <AddToVirtualButton target={{ communityHorseId: horse.id }} name={horse.name} />}
    </>
  ) : null;

  return (
    <div className={`cm cm-horse-page${trainer ? " is-stable" : ""}`}>
      <CommunityFollowPrompt id={horse.id} name={horse.name} mine={horse.mine} />
      <div id="page-note-slot" />
      {/* ---------- Hero: gallery + identity ---------- */}
      <section className="cm-horse-hero gx-glass">
        <div className="cm-gallery">
          {current?.kind === "video" ? (
            <div className="cm-gallery-main is-video">
              <video key={current.id} src={urls[active]} poster={horseMediaPicture(current) ?? undefined} controls playsInline preload="metadata" />
              {urls.length > 1 && <span className="cm-photo-count"><Icon.Photo /> {active + 1} / {urls.length}</span>}
            </div>
          ) : (
            <button type="button" className="cm-gallery-main" onClick={() => current && setViewer(current.id)} disabled={!current} aria-label="Open photo viewer">
              {showPhoto ? <img src={photoUrl} alt="" onError={() => setBrokenPhoto(photoUrl)} /> : <span className="cm-horse-placeholder is-large" aria-hidden="true"><Icon.Horse /></span>}
              {urls.length > 1 && <span className="cm-photo-count"><Icon.Photo /> {active + 1} / {urls.length}</span>}
            </button>
          )}
          {urls.length > 1 && (
            <div className="cm-thumbs" role="list">
              {images.map((img, i) => (
                <button key={img.id} type="button" role="listitem" className={`${i === active ? "is-active" : ""}${img.kind === "video" ? " is-video" : ""}`.trim() || undefined} onClick={() => setActive(i)} aria-label={`Show ${img.kind === "video" ? "video" : "photo"} ${i + 1}`}>
                  {horseMediaPicture(img) ? <img src={horseMediaPicture(img)!} alt="" loading="lazy" /> : <span className="cm-hshare-blank" />}
                  {img.kind === "video" && <span className="cm-hv-thumb-play" aria-hidden="true"><Icon.Play /></span>}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="cm-horse-identity">
          {!trainer && (
            <div className="cm-horse-identity-top">
              <StatusBadge status={horse.status} />
              {showOwnerTools && (
                <div className="cm-horse-actions">
                  {flags.ownershipStates && (horse.mine || horse.careAccess === "provider") && (
                    <Link className="cm-btn" to={`/account/horses/${horse.id}/care`}>Care</Link>
                  )}
                  {horse.mine && (
                    <Link className="cm-btn" to={`/account/horses?edit=${horse.id}${horse.pendingChanges ? "&tab=owners" : ""}`}>
                      <Icon.Edit /> {horse.pendingChanges ? `Edit horse · ${horse.pendingChanges} to approve` : "Edit horse"}
                    </Link>
                  )}
                  {horse.mine && (
                    <button type="button" className="cm-btn cm-btn-primary" onClick={() => setSendingHorse(true)}>Send horse</button>
                  )}
                  {horse.mine && !hideRacing && (
                    <HorseChallengeNominate
                      horseId={horse.id}
                      horseName={horse.name}
                      sireName={horse.sire}
                      canNominate
                      signedIn={!!user}
                      compact
                    />
                  )}
                </div>
              )}
            </div>
          )}
          <div className="cm-horse-title">
            <h1>{displayHorseName(horse.name, { sire: horse.sire, dam: horse.dam, foalYear: horse.foaledYear, color: horse.color, sex: horse.sex })}</h1>
            <button type="button" className="cm-icon-btn" aria-label={`Share ${horse.name}`} onClick={() => setSharing(true)}>
              <Icon.Share />
            </button>
          </div>
          <HorsePedigreeLine horse={horse} wrap />
          <p className="cm-horse-sub">{[displayBreed(horse.breed), age === null ? "" : age === 1 ? "1 yr" : `${age} yrs`, typeof horse.sex === "string" && horse.sex ? racingSexLabel(horse.sex, age) : ""].filter(Boolean).join(" · ")}</p>
          {horse.mine ? <PublicFactsFill horse={horse} onBusy={setFilling} onSaved={(next) => setHorse((cur) => (cur ? { ...cur, ...next } : next))} /> : null}
          {trainer && barn && (
            <div className="sg-stable-summary gx-glass">
              <StatusBadge status={horse.status} label={barn.status || undefined} />
              <p>
                {barn.client ? <><span className="cm-tag">Client</span> {barn.owner}</> : "Stable-owned"}
                {barn.stable ? ` · ${barn.stable}` : ""}
                {barn.acquired ? ` · Acquired ${barn.acquired}` : ""}
                {barn.valueLabel ? ` · ${barn.valueLabel}` : ""}
              </p>
              {barn.canEdit && (
                <button type="button" className="cm-btn" onClick={barn.onEdit}>Edit stable record</button>
              )}
            </div>
          )}
          {trainer && listedBy}
          {trainer && showOwnerTools && (
            <div className="cm-horse-actions">
              {flags.ownershipStates && (horse.mine || horse.careAccess === "provider") && (
                <Link className="cm-btn" to={`/account/horses/${horse.id}/care`}>Care</Link>
              )}
              {horse.mine && (
                <Link className="cm-btn" to={`/account/horses?edit=${horse.id}${horse.pendingChanges ? "&tab=owners" : ""}`}>
                  <Icon.Edit /> {horse.pendingChanges ? `Edit horse · ${horse.pendingChanges} to approve` : "Edit horse"}
                </Link>
              )}
              {horse.mine && (
                <button type="button" className="cm-btn cm-btn-primary" onClick={() => setSendingHorse(true)}>Send horse</button>
              )}
              {(horse.mine || barn?.canEdit) && !hideRacing && (
                <HorseChallengeNominate
                  horseId={horse.id}
                  horseName={horse.name}
                  sireName={horse.sire}
                  canNominate
                  signedIn={!!user}
                  compact
                />
              )}
            </div>
          )}
          {flags.ownershipStates && (
            <>
              <p className={badgeClass(claimStatusFromHorse(horse))}>{CLAIM_LABEL[claimStatusFromHorse(horse)]}</p>
              {claimStatusFromHorse(horse) === "registry_documented" && papersOnFile(horse.registry, horse.registrationNumber) && (
                <p className="care-note">{papersOnFile(horse.registry, horse.registrationNumber)}</p>
              )}
              <p className="care-note">{horse.disclaimer || OWNERSHIP_DISCLAIMER}</p>
            </>
          )}
        </div>
        {ownerActions && (
          <div className="cm-horse-hero-catalog" id="sale-catalog">
            {flags.generatedCatalogPages ? (
              <SectionBoundary label="Sale catalog">
                <SaleCatalogSection horseId={horse.id} catalogPage={horse.catalogPage} />
              </SectionBoundary>
            ) : (
              <>
                {careerOn && career.catalog?.url ? <CatalogViewCard view={career} /> : null}
                {!(careerOn && career.catalog?.url) && (
                  <SectionBoundary label="Sale catalog">
                    <SaleCatalogSection horseId={horse.id} horseName={horse.name} sire={horse.sire} dam={horse.dam} year={horse.foaledYear ? String(horse.foaledYear) : ""} breed={horse.breed} mine={horse.mine} />
                  </SectionBoundary>
                )}
              </>
            )}
          </div>
        )}
        {careerOn ? (
          <div className="cm-horse-hero-metrics">
            <CareerRecordCard view={career} horseId={horse.id} mine={horse.mine} onRetry={() => void refreshHorse()} />
          </div>
        ) : !quietStats && (
          <div className="cm-horse-hero-metrics">
            <dl className="cm-big-stats">
              <div><dt>Starts</dt><dd>{stats.starts}</dd></div>
              <div><dt>Record</dt><dd>{stats.wins}-{stats.places}-{stats.shows}</dd></div>
              <div><dt>Win rate</dt><dd>{winRate}%</dd></div>
              {earningsCents != null && (
                <div className="is-wide"><dt>Earnings</dt><dd>{money(earningsCents)}</dd></div>
              )}
            </dl>
            {stats.starts > 0 && (
              <div className="cm-itm" aria-label={`In the money ${itm}% of starts`}>
                <span>In the money</span>
                <span className="cm-meter"><span style={{ width: `${itm}%` }} /></span>
                <strong>{itm}%</strong>
              </div>
            )}
          </div>
        )}
        {!trainer && <div className="cm-horse-hero-listed">{listedBy}</div>}
      </section>

      {!hideRacing && (
        <HorseChallengeNominate
          horseId={horse.id}
          horseName={horse.name}
          sireName={horse.sire}
          canNominate={horse.mine || Boolean(barn?.canEdit)}
          signedIn={!!user}
        />
      )}

      {horse.mine && flags.horsePapersCard1230 ? (
        <SectionBoundary label="Papers">
          <HorsePapersCard horseId={horse.id} horseName={horse.name} registryDocuments={paperCount} />
        </SectionBoundary>
      ) : null}

      {barn && !trainer && <BarnCard barn={barn} />}

      {flags.nominationsCalendar && !hideRacing && (
        <SectionBoundary label="Race year">
          <RaceYearStrip horseId={horse.id} />
        </SectionBoundary>
      )}

      {flags.workoutVideos && !hideRacing && (
        <SectionBoundary label="Workouts">
          <HorseWorkouts horseId={horse.id} horseName={horse.name} mine={horse.mine} />
        </SectionBoundary>
      )}
      <nav className="cm-jumps" aria-label="On this profile">
        {flags.nominationsCalendar && !hideRacing && <a href="#nominations">Nominations</a>}
        {flags.nominationsCalendar && !hideRacing && <a href="#suggested-races">Suggested races</a>}
        {horse.mine && flags.horsePapersCard1230 && <a href="#horse-papers">Papers</a>}
        {horse.mine && flags.registryDocumentCenter && <a href="#horse-documents">Documents</a>}
        {showHistory && <a href="#cm-history">Performance</a>}
        {!hideRacing && <a href="#racing-challenge">Racing Challenge</a>}
        <a href="#horse-details">Details</a>
      </nav>

      {horse.mine && (flags.registryDocumentCenter || flags.registryFilings || flags.breedConfirmation) && (
        <SectionBoundary label="Registration and papers">
          <PapersFold
            status={papersStatus(horse, paperCount)}
            action={flags.filingWizard && flags.registryDocumentCenter ? <div id="file-next-slot" /> : undefined}
            storePapers={flags.horsePapersCard1230}
          >
            {flags.breedConfirmation && needsBreedConfirm(horse) && (
              <PapersRow storageKey="breed" title="Breed confirmation">
                <BreedConfirm horse={horse} onConfirmed={() => setHorse((cur) => (cur ? { ...cur, breedConfirmed: true, breedConfirmationNeeded: false, breedConfirmStatus: "confirmed" } : cur))} />
              </PapersRow>
            )}
            {flags.registryDocumentCenter && (
              <PapersRow storageKey="forms" title="Registry forms">
                <DocumentCenter horse={horse} onBreed={(breed) => setHorse((cur) => (cur ? { ...cur, breed } : cur))} onCount={setPaperCount} />
              </PapersRow>
            )}
            {flags.registryFilings && (
              <PapersRow storageKey="filings" title="Filings">
                <RegistrySection horse={horse} documentsOnly={flags.registryDocumentCenter} onBreed={(patch) => setHorse((cur) => (cur ? { ...cur, ...patch } : cur))} />
              </PapersRow>
            )}
          </PapersFold>
        </SectionBoundary>
      )}

      {careerOn ? (
        <>
          <CareerByYear view={career} />
          <StakesAndHighlights view={career} />
          <SalesHistory view={career} />
        </>
      ) : null}

      <div className="cm-horse-layout">
        <div className="cm-horse-main">
          {flags.nominationsCalendar && !hideRacing && (
            <SectionBoundary label="Nominations">
              <HorseNominations horseId={horse.id} horseName={horse.name} />
            </SectionBoundary>
          )}
          {flags.nominationsCalendar && !hideRacing && (
            <SectionBoundary label="Suggested races">
              <SuggestedRaces horseId={horse.id} horseName={horse.name} foaledYear={horse.foaledYear} />
            </SectionBoundary>
          )}
          {(horse.description || (careerOn && career.figures.peakFigure != null)) && (
            <section className="cm-card gx-glass">
              <h2>About {horse.name}</h2>
              {horse.description ? <p className="cm-prose">{horse.description}</p> : null}
              {careerOn && career.figures.peakFigure != null ? (
                <p className="cm-prose">
                  Peak figure {career.figures.peakFigure}
                  {career.figures.peakFigureLabel ? ` ${career.figures.peakFigureLabel}` : ""}
                </p>
              ) : null}
            </section>
          )}

          {showHistory && <section className="cm-card gx-glass" aria-labelledby="cm-history">
            <div className="cm-card-head">
              <h2 id="cm-history">Performance history</h2>
              {stats.lastRace && <small className="cm-muted">Last raced {fmtDay(stats.lastRace)}</small>}
            </div>
            {records.length ? (
              <div className="cm-table">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Race</th>
                      <th scope="col">Track</th>
                      <th scope="col">Dist.</th>
                      <th scope="col">Surface</th>
                      <th scope="col">Finish</th>
                      <th scope="col" className="is-num">Earnings</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((r) => (
                      <tr key={r.id}>
                        <td className="is-mono">{fmtDay(r.raceDate, { month: "short", day: "numeric", year: "2-digit" })}</td>
                        <th scope="row">
                          {r.raceName || "—"}
                          {r.fromRaceData && <em className="cm-race-data-tag">Race data</em>}
                          {cleanRaceNote(r.notes) && <small>{cleanRaceNote(r.notes)}</small>}
                        </th>
                        <td>{displayTrackSlug(r.track || "") || "—"}</td>
                        <td>{r.distance || "—"}</td>
                        <td>{SURFACE_LABELS[r.surface] ?? "—"}</td>
                        <td>
                          <span className={`cm-pos${r.finish === 1 ? " is-win" : r.finish && r.finish <= 3 ? " is-place" : ""}`}>{r.finish ? ordinal(r.finish) : "—"}</span>
                          {r.fieldSize ? <small className="cm-muted"> of {r.fieldSize}</small> : null}
                        </td>
                        <td className="is-num is-mono">{r.earningsCents === null ? "—" : money(r.earningsCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : careerOn ? (
              <p className="cm-muted">
                {career.kind === "pending"
                  ? "Looking up race record…"
                  : career.kind === "not_found"
                    ? "Race record not found."
                    : career.kind === "error"
                      ? career.statusReason || "The race record could not be loaded."
                      : career.kind === "unraced"
                        ? "Unraced."
                        : career.kind === "found" || career.kind === "partial"
                          ? "Individual race results are not listed on this page yet."
                          : "Not loaded yet."}
                {horse.mine && career.kind !== "pending" && (
                  <>
                    {" "}
                    <Link to={`/account/horses?edit=${horse.id}&tab=records`}>Add race record</Link>
                  </>
                )}
              </p>
            ) : (
              <p className="cm-muted">
                No races recorded yet.
                {horse.mine && <> <Link to={`/account/horses?edit=${horse.id}&tab=records`}>Add a race</Link></>}
              </p>
            )}
          </section>}

          {!hideRacing && (
            <SectionBoundary label="Race data">
              <RaceDataLink horse={horse} onChange={(h) => setHorse((cur) => (cur ? { ...cur, ...h } : h))} />
            </SectionBoundary>
          )}

          {careerOn && isBroodmare(horse.status, horse.sex) ? (
            <ProduceRecord facts={pageFacts} filling={filling} mine={horse.mine} />
          ) : null}
          {careerOn ? <TrainerOwnerHistory facts={pageFacts} filling={filling} mine={horse.mine} /> : null}

          <SectionBoundary label="Auction history">
            <AuctionHistory subject="horse" id={horse.id} breed={horse.breed} />
          </SectionBoundary>
          {showPosts && <SectionBoundary label="Updates">
          <section className="cm-stack" aria-labelledby="cm-horse-posts">
            <h2 id="cm-horse-posts" className="cm-section-title">Updates</h2>
            {horse.mine && user && (
              <Composer
                me={{ id: user.id, name: user.displayName }}
                horses={[{
                  id: horse.id,
                  name: horse.name,
                  sire: horse.sire,
                  dam: horse.dam,
                  damSire: horse.damSire,
                  breed: horse.breed,
                  sex: horse.sex,
                  foaledYear: horse.foaledYear,
                  color: horse.color,
                  location: horse.location,
                  description: horse.description,
                  trainer: horse.trainer,
                  status: horse.status,
                }]}
                presetHorseId={horse.id}
                onPosted={(p) => setPosts((list) => [p, ...(list ?? [])])}
              />
            )}
            {posts === null ? (
              <Skeletons count={1} />
            ) : posts.length ? (
              <>
                {posts.map((p) => (
                  <PostCard key={p.id} post={p} onRemoved={(pid) => setPosts((l) => (l ?? []).filter((x) => x.id !== pid))} />
                ))}
                {next && (
                  <button type="button" className="cm-btn cm-more" onClick={more} disabled={loadingMore}>{loadingMore ? "Loading…" : "Show more"}</button>
                )}
              </>
            ) : (
              <p className="cm-muted">No posts about {horse.name} yet.</p>
            )}
          </section>
          </SectionBoundary>}
        </div>

        <aside className="cm-horse-side">
          {careerOn ? (
            <>
              <HorseDetailsGrid facts={pageFacts} fallback={facts} filling={filling} mine={horse.mine} />
              <PedigreeChart facts={pageFacts} filling={filling} mine={horse.mine} />
            </>
          ) : facts.length > 0 ? (
            <section className="cm-card gx-glass" id="horse-details">
              <h2>Details</h2>
              <dl className="cm-facts">
                {facts.map(([k, v]) => (
                  <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
                ))}
              </dl>
            </section>
          ) : null}
          {horse.sire ? <AboutTheSire sireName={horse.sire} breed={horse.breed} facts={pageFacts.sire} /> : null}
        </aside>
      </div>

      {horse && horse.mine && (
        <Suspense fallback={null}>
          <OwnerHandoffs horseId={horse.id} />
        </Suspense>
      )}
      {horse && sendingHorse && (
        <Suspense fallback={null}>
          <SendHorseSheet horseId={horse.id} onClose={() => setSendingHorse(false)} />
        </Suspense>
      )}
      {viewer !== null && <HorseViewer horseId={horse.id} name={horse.name} initial={[]} startId={viewer} onClose={() => setViewer(null)} />}
      {sharing && (
        <HorseShareSheet
          horse={previewFromHorse({
            name: horse.name,
            breed: horse.breed,
            sex: horse.sex,
            foaledYear: horse.foaledYear,
            color: horse.color,
            sire: horse.sire,
            dam: horse.dam,
            trainer: horse.trainer,
            coverImageId: horse.coverImageId,
            communityHorseId: horse.id,
            starts: careerOn ? shareStarts(career) : stats.starts,
            wins: careerOn ? career.figures.wins : stats.wins,
            earningsCents,
          })}
          onClose={() => setSharing(false)}
        />
      )}
    </div>
  );
}

function BarnCard({ barn }: { barn: BarnContext }) {
  return (
    <section className="cm-card gx-glass sg-barn" aria-label="Stable record">
      <h2>Stable record</h2>
      <dl className="cm-facts">
        <div><dt>Owner</dt><dd>{barn.client ? <><span className="cm-tag">Client</span> {barn.owner}</> : "This stable"}</dd></div>
        {barn.status ? <div><dt>Status</dt><dd>{barn.status}</dd></div> : null}
        {barn.stable ? <div><dt>Stable</dt><dd>{barn.stable}</dd></div> : null}
        {barn.acquired ? <div><dt>Acquired</dt><dd>{barn.acquired}</dd></div> : null}
        {barn.valueLabel ? <div><dt>Value</dt><dd>{barn.valueLabel}</dd></div> : null}
        {barn.saddlecloth > 0 ? <div><dt>Saddlecloth</dt><dd>{barn.saddlecloth}</dd></div> : null}
      </dl>
      {barn.canEdit && (
        <button type="button" className="cm-btn" onClick={barn.onEdit}>Edit stable record</button>
      )}
    </section>
  );
}
