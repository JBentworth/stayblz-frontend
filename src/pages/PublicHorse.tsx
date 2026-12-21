import { useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, useLocation, useParams } from "react-router-dom";
import { api, ApiError } from "../api";
import { useAuth } from "../auth";
import { allowedDestination } from "../authDestination";
import usePublicMotion from "../components/usePublicMotion";
import PublicHeader from "../components/PublicHeader";
import PublicFooter from "../components/PublicFooter";
import BackButton from "../components/ui/BackButton";
import { useVirtualApis } from "../components/virtual/api";
import { attributionFromSearch, attributionSearch } from "../share/links";
import {
  HORSE_SHARE_ID,
  isHorseProfilePath,
  parseHorseSharePayload,
  previewFromShareId,
  type HorseSharePreview,
} from "../share/horseLinks";
import FollowPromptBanner from "../components/racing/FollowPrompt";
import ClaimValuePanel from "../claim-value/ClaimValuePanel";
import PublicHorseHistory, { HorseHeaderPhoto } from "./PublicHorseHistory";
import { logLabel, parseClaimCareerFromBody, parseHorseHistory, pastRaces, enteredRaces, resolveHeaderStats, type ClaimCareerRecord, type HorseHistory } from "../share/horseHistory";
import { loadRaceCardFacts } from "../share/horseProfile";
import { displaySex, resolveBreed } from "../share/horseDisplay";
import HorseCatalogLink from "../share/HorseCatalogLink";
import { useFeatures } from "../features/flags";
import PublicHorseDossier from "./PublicHorseDossier";
import { dossierFromPublic, parseHorseDossier, type HorseDossier } from "../share/horseDossier";
import { loadHorsePublicProfile } from "../share/horseProfile";
import { verifiedRoseBowl } from "../share/verifiedPedigree";
import "./landing.css";
import "./faq.css";
import "./public-horse.css";

/**
 * /h/:id — a horse shared outside Stayblz.
 * Signed out: a public preview and a free-account prompt that keeps ref, utm_*, and returnTo.
 * Signed in: a member or racing horse opens that horse, with ?promptFollow=1.
 * A race-data horse stays on this preview with a one-tap Follow.
 */
export default function PublicHorse() {
  const { user } = useAuth();
  const flags = useFeatures();
  const { id = "" } = useParams();
  const location = useLocation();
  const [dossier, setDossier] = useState<HorseDossier | null>(null);
  const seed = HORSE_SHARE_ID.test(id) ? previewFromShareId(id) : null;
  const [horse, setHorse] = useState<HorseSharePreview | null>(seed && seed.name ? seed : null);
  const [phase, setPhase] = useState<"loading" | "ready" | "missing">(seed?.name ? "ready" : "loading");
  const [history, setHistory] = useState<HorseHistory | null>(null);
  const [historyLoading, setHistoryLoading] = useState(id.startsWith("ff_"));
  const [claimCareer, setClaimCareer] = useState<ClaimCareerRecord | null>(null);
  const [claimPedigree, setClaimPedigree] = useState({ sire: "", dam: "", damSire: "", sex: "", age: "" });
  const [cardPedigree, setCardPedigree] = useState({ sire: "", dam: "", damSire: "", distance: "", raceClass: "", track: "", raceDate: "", raceNumber: null as number | null, jockey: "", trainer: "", post: "" });

  useEffect(() => {
    if (!HORSE_SHARE_ID.test(id)) {
      setPhase("missing");
      setHorse(null);
      return;
    }
    const local = previewFromShareId(id);
    const controller = new AbortController();
    const apply = (body: unknown) => {
      const parsed = parseHorseSharePayload(id, body);
      if (!parsed) return false;
      setHorse({
        ...parsed,
        sire: parsed.sire || local?.sire || "",
        dam: parsed.dam || local?.dam || "",
        breed: parsed.breed || local?.breed || "",
      });
      setPhase("ready");
      return true;
    };
    api
      .get<unknown>(`/api/public/horses/${encodeURIComponent(id)}/share`, { signal: controller.signal })
      .then((body) => {
        if (controller.signal.aborted || apply(body)) return;
        if (local?.name) {
          setHorse(local);
          setPhase("ready");
          return;
        }
        setPhase("missing");
      })
      .catch(async (error: unknown) => {
        if (controller.signal.aborted) return;
        const missing = error instanceof ApiError && (error.status === 404 || error.status === 501);
        if (local?.code && (missing || error instanceof ApiError)) {
          const params = new URLSearchParams({ code: local.code, name: local.name });
          try {
            const body = await api.get<unknown>(`/api/public/racing-horses/share?${params.toString()}`, { signal: controller.signal });
            if (!controller.signal.aborted && apply(body)) return;
          } catch {
            /* The id itself is enough for a race-data card. */
          }
        }
        if (controller.signal.aborted) return;
        if (local?.name) {
          setHorse(local);
          setPhase("ready");
          return;
        }
        setPhase("missing");
      });
    return () => controller.abort();
  }, [id]);

  useEffect(() => {
    if (!horse?.name) {
      setHistory(null);
      setHistoryLoading(false);
      return;
    }
    const code = horse.code || previewFromShareId(id)?.code;
    if (!code) {
      setHistory(null);
      setHistoryLoading(false);
      return;
    }
    const controller = new AbortController();
    setHistory(null);
    setHistoryLoading(true);
    const params = new URLSearchParams({ code, name: horse.name });
    api
      .get<unknown>(`/api/public/racing-horses/history?${params.toString()}`, { signal: controller.signal })
      .then((body) => {
        if (controller.signal.aborted) return;
        setHistory(parseHorseHistory(body));
        setHistoryLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setHistory(null);
        setHistoryLoading(false);
      });
    return () => controller.abort();
  }, [horse?.code, horse?.name, id]);

  useEffect(() => {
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
          sex: typeof root?.sex === "string" ? root.sex.trim() : "",
          age: typeof root?.age === "number" ? String(root.age) : typeof root?.age === "string" ? root.age.trim() : "",
        });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setClaimCareer(null);
        setClaimPedigree({ sire: "", dam: "", damSire: "", sex: "", age: "" });
      });
    return () => controller.abort();
  }, [id]);

  useEffect(() => {
    if (!horse?.name || !horse.code) {
      setCardPedigree({ sire: "", dam: "", damSire: "", distance: "", raceClass: "", track: "", raceDate: "", raceNumber: null, jockey: "", trainer: "", post: "" });
      return;
    }
    const controller = new AbortController();
    loadRaceCardFacts(horse.code, horse.name, null, history, null, controller.signal)
      .then((facts) => {
        if (controller.signal.aborted) return;
        setCardPedigree({
          sire: facts?.sire?.trim() || "",
          dam: facts?.dam?.trim() || "",
          damSire: facts?.damSire?.trim() || "",
          distance: facts?.distance?.trim() || "",
          raceClass: facts?.raceClass?.trim() || "",
          track: facts?.track?.trim() || "",
          raceDate: facts?.raceDate?.trim() || "",
          raceNumber: facts?.raceNumber ?? null,
          jockey: facts?.jockey?.trim() || "",
          trainer: facts?.trainer?.trim() || "",
          post: facts?.post?.trim() || "",
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) setCardPedigree({ sire: "", dam: "", damSire: "", distance: "", raceClass: "", track: "", raceDate: "", raceNumber: null, jockey: "", trainer: "", post: "" });
      });
    return () => controller.abort();
  }, [history, horse?.code, horse?.name, id]);

  useEffect(() => {
    if (!flags.horseProfile || !horse?.name) {
      setDossier(null);
      return;
    }
    const controller = new AbortController();
    api
      .get<unknown>(`/api/public/horses/${encodeURIComponent(id)}/profile`, { signal: controller.signal })
      .then((body) => {
        if (controller.signal.aborted) return;
        const parsed = parseHorseDossier(body);
        if (parsed) {
          setDossier(parsed);
          return;
        }
        setDossier(dossierFromPublic({ horse, history, claim: { sire: claimPedigree.sire, dam: claimPedigree.dam, damSire: claimPedigree.damSire, sex: claimPedigree.sex, age: claimPedigree.age, earnings: claimCareer?.earnings, starts: claimCareer?.starts } }));
      })
      .catch(async () => {
        if (controller.signal.aborted) return;
        let workouts: HorseDossier["workouts"] = [];
        if (horse.code) {
          const extra = await loadHorsePublicProfile(horse.code, horse.name, horse.trainer, controller.signal).catch(() => null);
          workouts = extra?.workouts ?? [];
        }
        if (!controller.signal.aborted) {
          setDossier(dossierFromPublic({
            horse,
            history,
            claim: { sire: claimPedigree.sire, dam: claimPedigree.dam, damSire: claimPedigree.damSire, sex: claimPedigree.sex, age: claimPedigree.age, earnings: claimCareer?.earnings, starts: claimCareer?.starts },
            workouts,
          }));
        }
      });
    return () => controller.abort();
  }, [claimCareer?.earnings, claimCareer?.starts, claimPedigree.age, claimPedigree.dam, claimPedigree.damSire, claimPedigree.sex, claimPedigree.sire, flags.horseProfile, history, horse, id]);

  const destination = horseReturn(id, location.search, horse);
  if (!flags.horseProfile && user && horse && isHorseProfilePath(horse.profilePath)) {
    const next = allowedDestination(horse.profilePath) ? horse.profilePath : `/community/horses/${id}?promptFollow=1`;
    return <Navigate to={next} replace />;
  }

  const body = (
    <div className={`ph${flags.horseProfile ? " ph-wide" : ""}`}>
      {phase === "loading" && <p className="ph-quiet-note" role="status">Loading this horse…</p>}
      {phase === "missing" && (
        <section className="ph-card gx-glass" aria-labelledby="ph-missing">
          <h1 id="ph-missing">This horse isn't available to preview</h1>
          <p>The link may be old, or the horse isn't public. You can still join Stayblz and follow horses from the racing pages.</p>
        </section>
      )}
      {phase === "ready" && horse && flags.horseProfile && dossier ? (
        <PublicHorseDossier
          id={horse.id || id}
          dossier={{
            ...dossier,
            sire: verifiedRoseBowl({ name: dossier.name, trainer: dossier.trainer || horse.trainer, track: dossier.upcoming[0]?.track || dossier.races[0]?.track, sex: dossier.sex || horse.sex })?.sire || dossier.sire || horse.sire || claimPedigree.sire || cardPedigree.sire,
            dam: verifiedRoseBowl({ name: dossier.name, trainer: dossier.trainer || horse.trainer, track: dossier.upcoming[0]?.track || dossier.races[0]?.track, sex: dossier.sex || horse.sex })?.dam || dossier.dam || horse.dam || claimPedigree.dam || cardPedigree.dam,
            damSire: verifiedRoseBowl({ name: dossier.name, trainer: dossier.trainer || horse.trainer, track: dossier.upcoming[0]?.track || dossier.races[0]?.track, sex: dossier.sex || horse.sex })?.damSire || dossier.damSire || claimPedigree.damSire || cardPedigree.damSire,
            breed: verifiedRoseBowl({ name: dossier.name, trainer: dossier.trainer || horse.trainer, track: dossier.upcoming[0]?.track || dossier.races[0]?.track, sex: dossier.sex || horse.sex })?.breed || dossier.breed,
            sex: dossier.sex || horse.sex || claimPedigree.sex,
            age: dossier.age || horse.age || claimPedigree.age,
            trainer: dossier.trainer || horse.trainer || cardPedigree.trainer,
            jockey: dossier.jockey || cardPedigree.jockey,
          }}
          photo={history?.photo ?? horse.photo ?? dossier.photos[0] ?? null}
        />
      ) : null}
      {phase === "ready" && horse && !flags.horseProfile && (
        <>
          <HorseCard horse={horse} history={history} claimCareer={claimCareer} claimPedigree={claimPedigree} cardPedigree={cardPedigree} signedIn={!!user} />
          {id.startsWith("ff_") ? <PublicHorseHistory history={history} loading={historyLoading} card={cardPedigree} /> : null}
        </>
      )}
      {!user && phase !== "loading" && <Join destination={destination} search={location.search} name={horse?.name} />}
    </div>
  );

  if (user) return <div className={`ph ph-signed-in${flags.horseProfile ? " ph-wide" : ""}`}>{body}</div>;
  return <GuestShell wide={flags.horseProfile}>{body}</GuestShell>;
}

function HorseCard({
  horse,
  history,
  claimCareer,
  claimPedigree,
  cardPedigree,
  signedIn,
}: {
  horse: HorseSharePreview;
  history: HorseHistory | null;
  claimCareer: ClaimCareerRecord | null;
  claimPedigree: { sire: string; dam: string; damSire: string };
  cardPedigree: { sire: string; dam: string; damSire: string; distance: string; raceClass: string; track: string; raceDate: string; raceNumber: number | null; jockey: string; trainer: string; post: string };
  signedIn: boolean;
}) {
  const sire = horse.sire || claimPedigree.sire || cardPedigree.sire;
  const dam = horse.dam || claimPedigree.dam || cardPedigree.dam;
  const damSire = claimPedigree.damSire || cardPedigree.damSire;
  const race = enteredRaces(history)[0] ?? pastRaces(history)[0];
  const breed = resolveBreed({
    code: horse.code,
    storedBreed: horse.breed,
    distance: cardPedigree.distance || race?.distance,
    raceClass: cardPedigree.raceClass || race?.raceClass,
    track: cardPedigree.track || race?.track,
    sire,
  });
  const facts = [breed, displaySex(horse.sex), horse.age, horse.color].filter(Boolean).join(" · ");
  const parents = [sire && `Sire ${sire}`, dam && `Dam ${dam}`, damSire && `Dam sire ${damSire}`].filter(Boolean).join(" · ");
  const stats = resolveHeaderStats(horse, history, claimCareer);
  const statsKnown = [stats.starts, stats.wins, stats.earnings].some((value) => value !== "Not on file");
  const logCount = history ? pastRaces(history).length : horse.logCount;
  const photo = history?.photo ?? horse.photo ?? (horse.photoUrl ? { url: horse.photoUrl, credit: "", sourceUrl: "", verifiedMatch: true } : null);
  return (
    <article className="ph-card gx-glass" aria-label={horse.name}>
      <div className="ph-hero">
        <HorseHeaderPhoto name={horse.name} initials={horse.initials} photo={photo} />
        <div className="ph-id">
          <span className={`ph-kicker${horse.raceData ? " is-race" : ""}`}>{horse.raceData ? "Race data" : "Horse"}</span>
          <h1>{horse.name}</h1>
          {facts && <p>{facts}</p>}
          {horse.trainer && <p>Trainer {horse.trainer}</p>}
          {parents && <p>{parents}</p>}
          <HorseCatalogLink name={horse.name} className="ph-quiet" />
        </div>
      </div>
      {statsKnown ? (
        <dl className="ph-stats">
          {stats.starts !== "Not on file" ? <div><dt>Starts</dt><dd>{stats.starts}</dd></div> : null}
          {stats.wins !== "Not on file" ? <div><dt>Wins</dt><dd>{stats.wins}</dd></div> : null}
          {stats.earnings !== "Not on file" ? <div><dt>Earnings</dt><dd>{stats.earnings}</dd></div> : null}
        </dl>
      ) : null}
      {logLabel(logCount) ? <p className="ph-log">{logLabel(logCount)}</p> : null}
      <ClaimValuePanel id={horse.id} />
      {signedIn && horse.code && <RaceFollow horse={horse} />}
    </article>
  );
}

function RaceFollow({ horse }: { horse: HorseSharePreview }) {
  const apis = useVirtualApis();
  const [following, setFollowing] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const asked = new URLSearchParams(window.location.search).get("promptFollow") === "1" || horse.raceData;

  useEffect(() => {
    if (!horse.code) return;
    const controller = new AbortController();
    apis.personal
      .state({ formfav: { name: horse.name, code: horse.code } }, controller.signal)
      .then((row) => setFollowing(row.added))
      .catch(() => setFollowing(false));
    return () => controller.abort();
  }, [apis, horse.code, horse.name]);

  if (!asked || dismissed || following) return null;
  return (
    <FollowPromptBanner
      name={horse.name}
      busy={busy || following === null}
      onDismiss={() => setDismissed(true)}
      onFollow={() => {
        if (!horse.code || busy) return;
        setBusy(true);
        void apis.personal
          .add({ source: "formfav", formfavName: horse.name, formfavCode: horse.code })
          .then(() => setFollowing(true))
          .catch(() => setBusy(false));
      }}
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
  const profile = horse && isHorseProfilePath(horse.profilePath) ? horse.profilePath : `/h/${id}`;
  const params = new URLSearchParams(attributionFromSearch(search));
  params.set("promptFollow", "1");
  const bare = profile.split(/[?#]/, 1)[0];
  return `${bare}?${params.toString()}`;
}

function accountLink(destination: string, search: string) {
  const params = new URLSearchParams(attributionFromSearch(search));
  if (allowedDestination(destination)) params.set("returnTo", destination);
  const text = params.toString();
  return {
    search: text ? `?${text}` : attributionSearch(search),
    state: { destination: allowedDestination(destination) ? destination : "/dashboard", intent: "see a shared horse" },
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
