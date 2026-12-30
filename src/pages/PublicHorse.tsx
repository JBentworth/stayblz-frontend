import { createContext, lazy, Suspense, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, Navigate, useLocation, useParams, useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api";
import { useAuth } from "../auth";
import { allowedDestination } from "../authDestination";
import { noteFollow } from "../alerts/alertContract";
import { offerPushPrompt } from "../alerts/alertPrompt";
import usePublicMotion from "../components/usePublicMotion";
import PublicHeader from "../components/PublicHeader";
import PublicFooter from "../components/PublicFooter";
import BackButton from "../components/ui/BackButton";
import { useVirtualApis } from "../components/virtual/api";
import { attributionFromSearch, attributionSearch } from "../share/links";
import {
  decodeHorseShareId,
  horseSharePagePath,
  isHorseProfilePath,
  isHorseShareId,
  isRaceDataHorseShareId,
  parseHorseSharePayload,
  previewFromShareId,
  type HorseSharePreview,
} from "../share/horseLinks";
import FollowPromptBanner from "../components/racing/FollowPrompt";
import ClaimValuePanel from "../claim-value/ClaimValuePanel";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
import { resolvePedigreeHrefs } from "../share/pedigreeLinks";
import PublicHorseHistory, { HorseHeaderPhoto } from "./PublicHorseHistory";
import { careerRaceCount, careerSourceLabel, currentTrainerName, logLabel, parseClaimCareerFromBody, parseHorseHistory, pastRaces, enteredRaces, resolveHeaderStats, type ClaimCareerRecord, type HorseHistory } from "../share/horseHistory";
import { loadHorsePublicProfile, loadRaceCardFacts } from "../share/horseProfile";
import type { HorseCardFacts } from "../share/horseCardFacts";
import { displaySex, horseSexLabel, resolveBreed } from "../share/horseDisplay";
import { useFeatureGate, useFeatures } from "../features/flags";
import { viewFromPublicHorse } from "../components/horses/communityHorseModel";
import { loadPublicHorseWorkouts, type HorseWorkout } from "../share/horseProfile";
import PublicHorseDossier from "./PublicHorseDossier";
import { dossierFromPublic, parseHorseDossier, type HorseDossier } from "../share/horseDossier";
import HorseCatalogLink from "../share/HorseCatalogLink";
import HorsePageShare from "../share/HorsePageShare";
import HorseChallengeNominate from "../challenge/HorseChallengeNominate";
import HorseProfileFacts from "./HorseProfileFacts";
import StayblzScoreCard from "../stayblz/StayblzScoreCard";
import { publicStayblzScore, type StayblzScoreView } from "../stayblz/stayblzScore";
import { verifiedRoseBowl } from "../share/verifiedPedigree";
// Signed-out horse pages do not load the app shell, so pull in the glass tokens.
import "../components/layout-glass.css";
import "./landing.css";
import "./faq.css";
import "./public-horse.css";

const CommunityHorseProfile = lazy(() => import("../components/horses/CommunityHorseProfile"));

/** Horse page share and history stop waiting after this long and offer Try again. */
export const HORSE_PAGE_TIMEOUT_MS = 15_000;
const HISTORY_POLL_MS = 750;
const HISTORY_POLL_CAP = 8;

function historyHasUsableData(history: HorseHistory | null): boolean {
  if (!history) return false;
  if (history.races.length > 0) return true;
  const career = history.profile?.career;
  if (!career) return false;
  return career.starts != null || career.wins != null || career.places != null || career.shows != null;
}

/**
 * /h/:id — a horse shared outside Stayblz.
 * Signed out: a public preview, a hero Follow that sends people to sign in, and a free-account prompt that keeps ref, utm_*, and returnTo.
 * Signed in: a member or racing horse opens that horse, with ?promptFollow=1.
 * A race-data horse stays on this preview with Follow in the hero and a one-tap prompt.
 */
export default function PublicHorse() {
  const { user } = useAuth();
  const flags = useFeatures();
  const featureGate = useFeatureGate();
  const historyPage = flags.horsePageHistory1223;
  const communityProfile = !!user && featureGate.ready && featureGate.flags.communityHorseProfile1223;
  const { id: rawId = "" } = useParams();
  const id = decodeHorseShareId(rawId);
  const raceDataId = isRaceDataHorseShareId(id);
  const location = useLocation();
  const seed = isHorseShareId(id) ? previewFromShareId(id) : null;
  const [horse, setHorse] = useState<HorseSharePreview | null>(seed && seed.name ? seed : null);
  const [phase, setPhase] = useState<"loading" | "ready" | "missing">(seed?.name ? "ready" : "loading");
  const [history, setHistory] = useState<HorseHistory | null>(null);
  const [historyLoading, setHistoryLoading] = useState(raceDataId);
  const [historyTimedOut, setHistoryTimedOut] = useState(false);
  const [profileRefreshing, setProfileRefreshing] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [claimCareer, setClaimCareer] = useState<ClaimCareerRecord | null>(null);
  const [claimPedigree, setClaimPedigree] = useState({ sire: "", dam: "", damSire: "" });
  const [claimSex, setClaimSex] = useState("");
  const [claimAge, setClaimAge] = useState("");
  const [dossier, setDossier] = useState<HorseDossier | null>(null);
  const [cardPedigree, setCardPedigree] = useState<HorseCardFacts>({});
  const [cardLookup, setCardLookup] = useState<"loading" | "done">(raceDataId ? "loading" : "done");
  const [workouts, setWorkouts] = useState<HorseWorkout[]>([]);
  const [stayblzScore, setStayblzScore] = useState<StayblzScoreView | null>(null);
  const historyRef = useRef(history);
  historyRef.current = history;

  useEffect(() => {
    if (!isHorseShareId(id)) {
      setPhase("missing");
      setHorse(null);
      setStayblzScore(null);
      return;
    }
    setStayblzScore(null);
    const local = previewFromShareId(id);
    const controller = new AbortController();
    const apply = (body: unknown) => {
      const parsed = parseHorseSharePayload(id, body);
      if (!parsed) return false;
      setHorse({
        ...parsed,
        sire: parsed.sire || local?.sire || "",
        dam: parsed.dam || local?.dam || "",
        damSire: parsed.damSire || local?.damSire || "",
        breed: parsed.breed || local?.breed || "",
      });
      setStayblzScore(publicStayblzScore(body, { sex: parsed.sex }));
      setPhase("ready");
      return true;
    };
    const finishFromSeed = () => {
      if (local?.name) {
        setHorse(local);
        setPhase("ready");
        return;
      }
      setPhase("missing");
    };
    const loadShare = (attempt: number) => {
      api
        .get<unknown>(`/api/public/horses/${encodeURIComponent(id)}/share`, { signal: controller.signal, timeoutMs: HORSE_PAGE_TIMEOUT_MS })
        .then((body) => {
          if (controller.signal.aborted || apply(body)) return;
          finishFromSeed();
        })
        .catch(async (error: unknown) => {
          if (controller.signal.aborted) return;
          const timedOut = error instanceof ApiError && error.code === "timeout";
          if (timedOut && attempt === 0) {
            loadShare(1);
            return;
          }
          const missing = error instanceof ApiError && (error.status === 404 || error.status === 501);
          if (local?.code && (missing || error instanceof ApiError)) {
            const params = new URLSearchParams({ code: local.code, name: local.name });
            try {
              const body = await api.get<unknown>(`/api/public/racing-horses/share?${params.toString()}`, { signal: controller.signal, timeoutMs: HORSE_PAGE_TIMEOUT_MS });
              if (!controller.signal.aborted && apply(body)) return;
            } catch {
              /* The id itself is enough for a race-data card. */
            }
          }
          if (controller.signal.aborted) return;
          finishFromSeed();
        });
    };
    loadShare(0);
    return () => controller.abort();
  }, [id, loadAttempt]);

  useEffect(() => {
    const local = previewFromShareId(id);
    const name = horse?.name || local?.name || "";
    if (!raceDataId || !name) {
      setHistory(null);
      setHistoryLoading(false);
      return;
    }
    const code = horse?.code || local?.code;
    if (!code) {
      setHistory(null);
      setHistoryLoading(false);
      return;
    }
    const controller = new AbortController();
    let refreshTimer = 0;
    let timeoutTimer = 0;
    let polls = 0;
    let retried = false;
    let expired = false;
    setHistoryTimedOut(false);
    setProfileRefreshing(false);
    setHistoryLoading((current) => current || !historyRef.current);
    setCardPedigree({});
    setCardLookup("loading");
    const params = new URLSearchParams({ code, name });
    const stopRefresh = () => {
      window.clearTimeout(refreshTimer);
      window.clearTimeout(timeoutTimer);
      setProfileRefreshing(false);
    };
    timeoutTimer = window.setTimeout(() => {
      if (controller.signal.aborted) return;
      expired = true;
      window.clearTimeout(refreshTimer);
      setHistoryLoading(false);
      setProfileRefreshing(false);
      setHistoryTimedOut(true);
    }, HORSE_PAGE_TIMEOUT_MS);
    const load = () => {
      polls += 1;
      api
        .get<unknown>(`/api/public/racing-horses/history?${params.toString()}`, { signal: controller.signal, timeoutMs: HORSE_PAGE_TIMEOUT_MS })
        .then((body) => {
          if (controller.signal.aborted) return;
          const parsed = parseHorseHistory(body);
          setHistory(parsed);
          setStayblzScore((current) => current ?? publicStayblzScore(body, { sex: parsed?.sex || horse?.sex || "" }));
          setHistoryLoading(false);
          const usable = historyHasUsableData(parsed) || historyHasUsableData(historyRef.current);
          if (usable) {
            window.clearTimeout(timeoutTimer);
            expired = false;
            setHistoryTimedOut(false);
          } else if (!expired) {
            setHistoryTimedOut(false);
          }
          const refreshing = !!(parsed?.historyRefreshing || parsed?.profileRefreshing || parsed?.profile?.refreshing);
          if (refreshing && polls < HISTORY_POLL_CAP && !expired) {
            setProfileRefreshing(true);
            refreshTimer = window.setTimeout(() => load(), HISTORY_POLL_MS);
            return;
          }
          stopRefresh();
          if (refreshing && !usable) setHistoryTimedOut(true);
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          if (!retried && polls === 1 && !historyRef.current && !expired) {
            retried = true;
            load();
            return;
          }
          if (polls === 1 && !historyRef.current) setHistory(null);
          setHistoryLoading(false);
          setProfileRefreshing(false);
          if (!historyRef.current) setHistoryTimedOut(true);
        });
    };
    load();
    return () => {
      controller.abort();
      window.clearTimeout(refreshTimer);
      window.clearTimeout(timeoutTimer);
    };
  }, [horse?.code, horse?.name, id, raceDataId, loadAttempt]);

  useEffect(() => {
    if (!raceDataId) {
      setClaimCareer(null);
      setClaimPedigree({ sire: "", dam: "", damSire: "" });
      setClaimSex("");
      setClaimAge("");
      return;
    }
    const controller = new AbortController();
    api
      .get<unknown>(`/api/public/horses/${encodeURIComponent(id)}/claim-value`, { signal: controller.signal })
      .then((body) => {
        if (controller.signal.aborted) return;
        setClaimCareer(parseClaimCareerFromBody(body));
        const root = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
        setClaimPedigree({
          sire: typeof root?.sire === "string" ? root.sire.trim() : "",
          dam: typeof root?.dam === "string" ? root.dam.trim() : "",
          damSire: typeof root?.damSire === "string" ? root.damSire.trim() : "",
        });
        setClaimSex(typeof root?.sexLine === "string" ? root.sexLine : typeof root?.sex === "string" ? root.sex : "");
        setClaimAge(typeof root?.age === "number" ? String(root.age) : typeof root?.age === "string" ? root.age.trim() : "");
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setClaimCareer(null);
        setClaimPedigree({ sire: "", dam: "", damSire: "" });
        setClaimSex("");
        setClaimAge("");
      });
    return () => controller.abort();
  }, [id, raceDataId]);

  useEffect(() => {
    if (!flags.horseProfile || !horse?.name) {
      setDossier(null);
      return;
    }
    if (raceDataId && historyLoading) return;
    const controller = new AbortController();
    const fallback = (workouts: HorseDossier["workouts"] = []) =>
      dossierFromPublic({
        horse,
        history,
        claim: {
          sire: claimPedigree.sire,
          dam: claimPedigree.dam,
          damSire: claimPedigree.damSire,
          sex: claimSex,
          age: claimAge,
          earnings: claimCareer?.earnings,
          starts: claimCareer?.starts,
        },
        workouts,
      });
    api
      .get<unknown>(`/api/public/horses/${encodeURIComponent(id)}/profile`, { signal: controller.signal })
      .then((body) => {
        if (controller.signal.aborted) return;
        setDossier(parseHorseDossier(body) ?? fallback());
      })
      .catch(async () => {
        if (controller.signal.aborted) return;
        let workouts: HorseDossier["workouts"] = [];
        if (horse.code === "gallops" || horse.code === "harness") {
          const extra = await loadHorsePublicProfile(horse.code, horse.name, horse.trainer, controller.signal).catch(() => null);
          workouts = extra?.workouts ?? [];
        }
        if (!controller.signal.aborted) setDossier(fallback(workouts));
      });
    return () => controller.abort();
  }, [claimAge, claimCareer?.earnings, claimCareer?.starts, claimPedigree.dam, claimPedigree.damSire, claimPedigree.sire, claimSex, flags.horseProfile, history, historyLoading, horse, id, raceDataId]);

  useEffect(() => {
    if (!raceDataId || !horse?.name || !horse.code) {
      setCardPedigree({});
      setCardLookup("done");
      return;
    }
    if (historyLoading) {
      setCardLookup("loading");
      return;
    }
    // FormFav horse/race routes require a session. Signed-out visitors already get
    // the same empty race-card facts after those calls 401, so skip the round trips.
    if (!user) {
      setCardPedigree({});
      setCardLookup("done");
      return;
    }
    const controller = new AbortController();
    setCardLookup("loading");
    loadRaceCardFacts(horse.code, horse.name, null, historyRef.current, null, controller.signal)
      .then((facts) => {
        if (controller.signal.aborted) return;
        setCardPedigree(facts ?? {});
        setCardLookup("done");
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setCardPedigree({});
        setCardLookup("done");
      });
    return () => controller.abort();
  }, [historyLoading, horse?.code, horse?.name, id, raceDataId, user]);

  useEffect(() => {
    if (!communityProfile || !horse?.name) {
      setWorkouts([]);
      return;
    }
    const controller = new AbortController();
    loadPublicHorseWorkouts(horse.name, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setWorkouts(rows);
      })
      .catch(() => {
        if (!controller.signal.aborted) setWorkouts([]);
      });
    return () => controller.abort();
  }, [communityProfile, horse?.name]);

  const destination = horseReturn(id, location.search, horse);
  if (!flags.horseProfile && user && horse && isHorseProfilePath(horse.profilePath)) {
    const next = allowedDestination(horse.profilePath) ? horse.profilePath : `/community/horses/${id}?promptFollow=1`;
    return <Navigate to={next} replace />;
  }

  if (user && !featureGate.ready && !horse) {
    return <p className="ph-quiet-note" role="status">Loading this horse…</p>;
  }

  if (!flags.horseProfile && communityProfile && phase === "ready" && horse) {
    const view = viewFromPublicHorse({
      horse,
      history,
      claim: claimCareer,
      claimPedigree,
      claimSex,
      card: cardPedigree,
      workouts,
    });
    const raceFollow = !!horse.code;
    const profile = (
      <Suspense fallback={<p className="ph-quiet-note" role="status">Loading this horse…</p>}>
        <CommunityHorseProfile
          view={view}
          loading={false}
          racePending={raceDataId && (historyLoading || cardLookup !== "done" || (profileRefreshing && view.races.length === 0))}
          banner={raceFollow ? <RaceFollowBanner /> : null}
          pedigreeLinks={resolvePedigreeHrefs({
            code: horse.code,
            sire: view.sire,
            dam: view.dam,
            damSire: view.damSire,
            links: [history?.pedigreeLinks, horse.pedigreeLinks],
          })}
          actions={
            <>
              {raceFollow ? <RaceHeroFollowButton /> : null}
              <HorsePageShare horse={horse} history={history} claimCareer={claimCareer} />
            </>
          }
        />
        {stayblzScore ? <StayblzScoreCard view={stayblzScore} horseName={horse.name} expandable /> : null}
        <HorseChallengeNominate
          horseId={horse.id}
          horseName={horse.name}
          sireName={horse.sire}
          canNominate={false}
          signedIn={!!user}
          publicPage
        />
      </Suspense>
    );
    return (
      <>
        {raceFollow ? <RaceFollowProvider horse={horse}>{profile}</RaceFollowProvider> : profile}
        {raceDataId ? (
          <HorseProfileFacts
            history={history}
            loading={historyLoading}
            horse={horse}
            claim={claimCareer}
            preferLoadedHistory={historyPage}
            refreshing={profileRefreshing}
            timedOut={historyTimedOut}
            onRetry={() => setLoadAttempt((n) => n + 1)}
          />
        ) : null}
      </>
    );
  }

  const showHistory = raceDataId;
  const verified = horse
    ? verifiedRoseBowl({
        name: horse.name,
        trainer: dossier?.trainer || horse.trainer,
        track: dossier?.upcoming[0]?.track || dossier?.races[0]?.track || cardPedigree.track,
        sex: dossier?.sex || horse.sex || claimSex,
      })
    : null;
  const body = (
    <div className={`ph${user ? " ph-signed-in" : ""}${flags.horseProfile ? " ph-wide" : ""}`}>
      {phase === "loading" && <p className="ph-quiet-note" role="status">Loading this horse…</p>}
      {phase === "missing" && (
        <section className="ph-card gx-glass" aria-labelledby="ph-missing">
          <h1 id="ph-missing">This horse isn't available to preview</h1>
          <p>The link may be old, or the horse isn't public. You can still join Stayblz and follow horses from the racing pages.</p>
          <p>
            <Link className="btn btn-primary" to={user ? "/stayblz-data?tab=horses" : "/"}>
              {user ? "Search horses" : "Back to Stayblz"}
            </Link>
          </p>
        </section>
      )}
      {phase === "ready" && horse && flags.horseProfile && !dossier ? (
        <p className="ph-quiet-note" role="status">Loading this horse…</p>
      ) : null}
      {phase === "ready" && horse && flags.horseProfile && dossier ? (
        <PublicHorseDossier
          id={horse.id || id}
          dossier={{
            ...dossier,
            sire: verified?.sire || dossier.sire || horse.sire || claimPedigree.sire || cardPedigree.sire || "",
            dam: verified?.dam || dossier.dam || horse.dam || claimPedigree.dam || cardPedigree.dam || "",
            damSire: verified?.damSire || dossier.damSire || claimPedigree.damSire || cardPedigree.damSire || "",
            breed: verified?.breed || dossier.breed,
            sex: dossier.sex || horse.sex || claimSex,
            age: dossier.age || horse.age || claimAge,
            trainer: dossier.trainer || horse.trainer || cardPedigree.trainer || "",
            jockey: dossier.jockey || cardPedigree.jockey || "",
          }}
          photo={history?.photo ?? horse.photo ?? dossier.photos[0] ?? null}
        />
      ) : null}
      {phase === "ready" && horse && !flags.horseProfile && (
        <>
          <HorseCard
            horse={horse}
            history={history}
            claimCareer={claimCareer}
            claimPedigree={claimPedigree}
            claimSex={claimSex}
            cardPedigree={cardPedigree}
            signedIn={!!user}
            destination={destination}
            search={location.search}
            historyPage={historyPage}
            stayblzScore={stayblzScore}
          />
          {showHistory ? (
            <HorseProfileFacts
              history={history}
              loading={historyLoading}
              horse={horse}
              claim={claimCareer}
              preferLoadedHistory={historyPage}
              refreshing={profileRefreshing}
              timedOut={historyTimedOut}
              onRetry={() => setLoadAttempt((n) => n + 1)}
            />
          ) : null}
          <div className={`ph-board${showHistory ? " is-split" : ""}`}>
            <aside className="ph-secondary ph-card gx-glass">
              <ClaimValuePanel id={horse.id} />
            </aside>
            {showHistory ? (
              <div className="ph-primary">
                <PublicHorseHistory
                  history={history}
                  loading={historyLoading}
                  card={cardPedigree}
                  historyPage={historyPage}
                  horseName={horse.name}
                  code={horse.code}
                  signedIn={!!user}
                  backfill={
                    horse.code
                      ? {
                          code: horse.code,
                          name: horse.name,
                          returnTo: horseSharePagePath(id) || `/h/${encodeURIComponent(id)}`,
                          signedIn: !!user,
                          onUpdated: setHistory,
                        }
                      : null
                  }
                />
              </div>
            ) : null}
          </div>
        </>
      )}
      {!user && phase !== "loading" && <Join destination={destination} search={location.search} name={horse?.name} />}
    </div>
  );

  if (user) return body;
  return <GuestShell wide={flags.horseProfile}>{body}</GuestShell>;
}

function HorseCard({
  horse,
  history,
  claimCareer,
  claimPedigree,
  claimSex,
  cardPedigree,
  signedIn,
  destination,
  search,
  historyPage,
  stayblzScore,
}: {
  horse: HorseSharePreview;
  history: HorseHistory | null;
  claimCareer: ClaimCareerRecord | null;
  claimPedigree: { sire: string; dam: string; damSire: string };
  claimSex: string;
  cardPedigree: HorseCardFacts;
  signedIn: boolean;
  destination: string;
  search: string;
  historyPage: boolean;
  stayblzScore: StayblzScoreView | null;
}) {
  const race = enteredRaces(history)[0] ?? pastRaces(history)[0];
  const verified = verifiedRoseBowl({
    name: horse.name,
    trainer: horse.trainer || history?.trainer || race?.trainer,
    track: cardPedigree.track || race?.track,
    sex: horse.sex || history?.sex,
  });
  const sire = verified?.sire || horse.sire || history?.sire || claimPedigree.sire || cardPedigree.sire || "";
  const dam = verified?.dam || horse.dam || history?.dam || claimPedigree.dam || cardPedigree.dam || "";
  const damSire = verified?.damSire || history?.damSire || horse.damSire || claimPedigree.damSire || cardPedigree.damSire || "";
  const pedigreeHrefs = resolvePedigreeHrefs({
    code: horse.code,
    sire,
    dam,
    damSire,
    links: [history?.pedigreeLinks, horse.pedigreeLinks],
  });
  const breed = resolveBreed({
    code: horse.code,
    storedBreed: verified?.breed || horse.breed,
    distance: cardPedigree.distance || race?.distance,
    raceClass: cardPedigree.raceClass || race?.raceClass,
    track: cardPedigree.track || race?.track,
    sire,
  });
  const sex = historyPage
    ? horseSexLabel(horse.sex) || horseSexLabel(history?.sex) || horseSexLabel(history?.profile?.sex) || horseSexLabel(claimSex)
    : displaySex(horse.sex);
  const facts = [breed, historyPage ? "" : sex, horse.age || (history?.profile?.age != null ? String(history.profile.age) : ""), horse.color || history?.color || history?.profile?.color].filter(Boolean).join(" · ");
  const stats = resolveHeaderStats(horse, history, claimCareer, { preferLoadedHistory: historyPage });
  const statsKnown = [stats.starts, stats.wins, stats.earnings].some((value) => value !== "Not on file");
  const logCount = history ? careerRaceCount(history) : horse.logCount;
  const photo = history?.photo ?? horse.photo ?? (horse.photoUrl ? { url: horse.photoUrl, credit: "", sourceUrl: "", verifiedMatch: true } : null);
  const raceFollow = signedIn && !!horse.code;
  const card = (
    <article className="ph-card gx-glass ph-hero-card" aria-label={horse.name}>
      <div className="ph-hero">
        <HorseHeaderPhoto name={horse.name} initials={horse.initials} photo={photo} />
        <div className="ph-id">
          <span className={`ph-kicker${horse.raceData ? " is-race" : ""}`}>{horse.raceData ? "Race data" : "Horse"}</span>
          <h1>{horse.name}</h1>
          <HorsePedigreeLine horse={{ sire, dam, damSire }} links={pedigreeHrefs} wrap />
          {historyPage && sex ? <p className="ph-sex-near">{sex}</p> : null}
          {facts && <p>{facts}</p>}
          {(currentTrainerName(horse.trainer, history) || horse.trainer) && <p>Trainer {currentTrainerName(horse.trainer, history) || horse.trainer}</p>}
        </div>
        <div className="ph-actions">
          {raceFollow ? <RaceHeroFollowButton /> : !signedIn ? <GuestHeroFollow destination={destination} search={search} name={horse.name} /> : null}
          <HorseCatalogLink name={horse.name} className="ph-quiet" />
          <HorsePageShare horse={horse} history={history} claimCareer={claimCareer} />
        </div>
      </div>
      {statsKnown ? (
        <dl className="ph-stats">
          {stats.starts !== "Not on file" ? <div><dt>Starts</dt><dd>{stats.starts}</dd></div> : null}
          {stats.wins !== "Not on file" ? <div><dt>Wins</dt><dd>{stats.wins}</dd></div> : null}
          {stats.earnings !== "Not on file" ? <div><dt>Earnings</dt><dd>{stats.earnings}</dd></div> : null}
        </dl>
      ) : null}
      {careerSourceLabel(stats.source, logCount, stats.starts) ? <p className="ph-log">{careerSourceLabel(stats.source, logCount, stats.starts)}</p> : null}
      {logLabel(logCount) ? <p className="ph-log">{logLabel(logCount)}</p> : null}
      {raceFollow ? <RaceFollowBanner /> : null}
      {stayblzScore ? <StayblzScoreCard view={stayblzScore} horseName={horse.name} expandable /> : null}
      <HorseChallengeNominate
        horseId={horse.id}
        horseName={horse.name}
        sireName={sire}
        canNominate={false}
        signedIn={signedIn}
        publicPage
      />
    </article>
  );
  return raceFollow ? <RaceFollowProvider horse={horse}>{card}</RaceFollowProvider> : card;
}

const BellPlus = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    <path d="M19 2.5v4M17 4.5h4" />
  </svg>
);
const CheckMark = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

function GuestHeroFollow({ destination, search, name }: { destination: string; search: string; name: string }) {
  const account = accountLink(destination, search, `follow ${name}`);
  return (
    <Link className="ph-follow-btn" to={{ pathname: "/login", search: account.search }} state={account.state}>
      <BellPlus /> Follow
    </Link>
  );
}

type RaceFollowValue = {
  name: string;
  following: boolean | null;
  busy: boolean;
  error: string;
  needsPassword: boolean;
  showBanner: boolean;
  follow: () => void;
  unfollow: () => void;
  dismiss: () => void;
};

const RaceFollowContext = createContext<RaceFollowValue | null>(null);

function RaceFollowProvider({ horse, children }: { horse: HorseSharePreview; children: ReactNode }) {
  const { user } = useAuth();
  const apis = useVirtualApis();
  const [params, setParams] = useSearchParams();
  const [following, setFollowing] = useState<boolean | null>(null);
  const [trackedId, setTrackedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dismissed, setDismissed] = useState(false);
  const autoTried = useRef(false);
  const asked = params.get("promptFollow") === "1";
  const needsPassword = !!user?.passwordSetupRequired;
  const code = horse.code;

  useEffect(() => {
    autoTried.current = false;
    setFollowing(null);
    setTrackedId(null);
    setError("");
    setDismissed(false);
    if (!code || needsPassword) {
      setFollowing(false);
      return;
    }
    const controller = new AbortController();
    apis.personal
      .state({ formfav: { name: horse.name, code } }, controller.signal)
      .then((row) => {
        if (controller.signal.aborted) return;
        setFollowing(row.added);
        setTrackedId(row.id);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFollowing(false);
      });
    return () => controller.abort();
  }, [apis, code, horse.name, needsPassword]);

  const clearPrompt = () => {
    if (params.get("promptFollow") !== "1") return;
    const next = new URLSearchParams(params);
    next.delete("promptFollow");
    setParams(next, { replace: true });
  };

  const follow = () => {
    if (!code || busy || needsPassword) return;
    const previous = following;
    const previousId = trackedId;
    setBusy(true);
    setError("");
    setFollowing(true);
    void apis.personal
      .add({ source: "formfav", formfavName: horse.name, formfavCode: code })
      .then((row) => {
        setFollowing(true);
        setTrackedId(row.horse.id);
        noteFollow();
        offerPushPrompt({ reason: "follow", horseName: horse.name });
        clearPrompt();
      })
      .catch(async (caught: unknown) => {
        if (caught instanceof ApiError && caught.code === "already_added") {
          const row = await apis.personal.state({ formfav: { name: horse.name, code } }).catch(() => null);
          setFollowing(true);
          setTrackedId(row?.id ?? previousId);
          clearPrompt();
          return;
        }
        setFollowing(previous);
        setTrackedId(previousId);
        setError(caught instanceof Error ? caught.message : "Your follow could not be saved. Please try again.");
      })
      .finally(() => setBusy(false));
  };

  const unfollow = () => {
    if (!code || busy || needsPassword) return;
    const previous = following;
    const previousId = trackedId;
    setBusy(true);
    setError("");
    setFollowing(false);
    void (async () => {
      try {
        let id = trackedId;
        if (!id) {
          const row = await apis.personal.state({ formfav: { name: horse.name, code } });
          id = row.id;
        }
        if (id) await apis.personal.remove(id);
        setFollowing(false);
        setTrackedId(null);
      } catch (caught: unknown) {
        setFollowing(previous);
        setTrackedId(previousId);
        setError(caught instanceof Error ? caught.message : "That unfollow could not be saved. Please try again.");
      } finally {
        setBusy(false);
      }
    })();
  };

  useEffect(() => {
    if (!asked || needsPassword || following !== false || busy || autoTried.current) return;
    autoTried.current = true;
    follow();
    // Auto-follow once after sign-in returns with ?promptFollow=1.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, busy, following, needsPassword]);

  const showBanner = !needsPassword && !dismissed && following === false && (asked || horse.raceData);
  return (
    <RaceFollowContext.Provider
      value={{
        name: horse.name,
        following,
        busy,
        error,
        needsPassword,
        showBanner,
        follow,
        unfollow,
        dismiss: () => {
          setDismissed(true);
          clearPrompt();
        },
      }}
    >
      {children}
    </RaceFollowContext.Provider>
  );
}

function useRaceFollow() {
  const value = useContext(RaceFollowContext);
  if (!value) throw Error("RaceFollowProvider is required.");
  return value;
}

function RaceHeroFollowButton() {
  const follow = useRaceFollow();
  if (follow.needsPassword) {
    return (
      <Link className="ph-follow-btn" to="/account/security">
        <BellPlus /> Follow
      </Link>
    );
  }
  const on = follow.following === true;
  return (
    <>
      <button
        type="button"
        className={`ph-follow-btn${on ? " is-on" : ""}`}
        aria-pressed={on}
        disabled={follow.busy || follow.following === null}
        onClick={() => (on ? follow.unfollow() : follow.follow())}
      >
        {on ? <CheckMark /> : <BellPlus />}
        {on ? "Following" : "Follow"}
      </button>
      {follow.error ? (
        <p className="ph-follow-error" role="status">
          {follow.error}
        </p>
      ) : null}
    </>
  );
}

function RaceFollowBanner() {
  const follow = useRaceFollow();
  if (!follow.showBanner) return null;
  return (
    <FollowPromptBanner
      name={follow.name}
      busy={follow.busy || follow.following === null}
      onDismiss={follow.dismiss}
      onFollow={follow.follow}
    />
  );
}

function Join({ destination, search, name }: { destination: string; search: string; name?: string }) {
  const account = accountLink(destination, search);
  return (
    <aside className="ph-join gx-glass" aria-labelledby="ph-join-title">
      <p className="ph-kicker">Free account</p>
      <h2 id="ph-join-title">Create a free Stayblz account</h2>
      <p>
        {name ? `See ${name}'s full profile, follow the horse, and get alerts.` : "See the full profile, follow horses, and get alerts."}
      </p>
      <Link className="ph-cta" to={{ pathname: "/signup", search: account.search }} state={account.state}>
        Create a free Stayblz account
      </Link>
      <p className="ph-sign">
        Already on Stayblz? <Link to={{ pathname: "/login", search: account.search }} state={account.state}>Sign in</Link>
      </p>
    </aside>
  );
}

export function horseReturn(id: string, search: string, horse: HorseSharePreview | null): string {
  const profile = horse && isHorseProfilePath(horse.profilePath) ? horse.profilePath : horseSharePagePath(id) || `/h/${encodeURIComponent(id)}`;
  const params = new URLSearchParams(attributionFromSearch(search));
  params.set("promptFollow", "1");
  const bare = profile.split(/[?#]/, 1)[0];
  return `${bare}?${params.toString()}`;
}

function accountLink(destination: string, search: string, intent = "see a shared horse") {
  const params = new URLSearchParams(attributionFromSearch(search));
  if (allowedDestination(destination)) params.set("returnTo", destination);
  const text = params.toString();
  return {
    search: text ? `?${text}` : attributionSearch(search),
    state: { destination: allowedDestination(destination) ? destination : "/dashboard", intent },
  };
}

function GuestShell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const pageRef = usePublicMotion();
  return (
    <div className="landing gx-layer gx-public" id="top" ref={pageRef}>
      <a className="ld-skip" href="#horse-main">Skip to the horse</a>
      <PublicHeader />
      <main className={`faq-main${wide ? " ph-wide-main" : ""}`} id="horse-main">
        <BackButton className="legal-back public-back" signedIn={false} />
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}
