import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth";
import { canSeeRacingChallenge } from "./access";
import { fetchHorseProfile, fetchNominationCatalog, isAbortError } from "./api";
import { matchCatalogHorse, matchCatalogSlot, nominatePath } from "./nominateQuery";
import "./horse-challenge-nominate.css";

type Status = "loading" | "nominated" | "ready" | "ineligible" | "guest" | "visitor";

export default function HorseChallengeNominate({
  horseId,
  horseName,
  sireName,
  canNominate,
  signedIn,
  stallion = false,
  stallionName,
  publicPage = false,
  compact = false,
}: {
  horseId: string;
  horseName: string;
  sireName?: string | null;
  canNominate: boolean;
  signedIn: boolean;
  stallion?: boolean;
  stallionName?: string;
  publicPage?: boolean;
  compact?: boolean;
}) {
  const { user } = useAuth();
  const visible = canSeeRacingChallenge(user);
  const [status, setStatus] = useState<Status>(signedIn ? "loading" : "guest");
  const [nominateHorseId, setNominateHorseId] = useState(horseId);
  const [sireSlotId, setSireSlotId] = useState("");

  useEffect(() => {
    if (!visible) return;
    if (!signedIn) {
      setStatus("guest");
      return;
    }
    if (!canNominate) {
      setStatus("visitor");
      return;
    }
    const controller = new AbortController();
    setStatus("loading");
    Promise.all([
      fetchNominationCatalog(controller.signal).catch(() => null),
      stallion ? Promise.resolve(null) : fetchHorseProfile(horseId, undefined, controller.signal).catch(() => null),
    ])
      .then(([catalog, profile]) => {
        if (controller.signal.aborted) return;
        if (stallion) {
          const slot = matchCatalogSlot(catalog, null, stallionName || horseName);
          setSireSlotId(slot?.sireSlotId ?? "");
          setStatus("ready");
          return;
        }
        const matched = matchCatalogHorse(catalog, horseId, horseName);
        if (matched) setNominateHorseId(matched.horseId);
        else setNominateHorseId(horseId);
        const slot = matchCatalogSlot(catalog, null, matched?.sireName || sireName);
        setSireSlotId(slot?.sireSlotId ?? "");
        if (matched?.alreadyNominated || profile) {
          setStatus("nominated");
          return;
        }
        if (matched && !matched.eligibleToNominate) {
          setStatus("ineligible");
          return;
        }
        setStatus("ready");
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
        setStatus("ready");
      });
    return () => controller.abort();
  }, [canNominate, horseId, horseName, signedIn, sireName, stallion, stallionName, visible]);

  const nominateTo = stallion
    ? nominatePath({
        kind: "stallion_slot",
        stallionName: stallionName || horseName,
        sireSlotId: sireSlotId || undefined,
      })
    : nominatePath({
        horseId: nominateHorseId,
        sireSlotId: sireSlotId || undefined,
        kind: "offspring",
      });
  const loginTo = `/login?returnTo=${encodeURIComponent(nominateTo)}`;
  const cardClass = publicPage ? "hc-nominate ph-card gx-glass" : "hc-nominate cm-card gx-glass";
  const primaryClass = publicPage ? "ph-cta" : "cm-btn cm-btn-primary";

  if (!visible) return null;

  if (compact) {
    if (status === "ready") {
      return (
        <Link className={primaryClass} to={nominateTo}>
          {stallion ? "Apply for stallion slot" : "Nominate to Racing Challenge"}
        </Link>
      );
    }
    if (status === "nominated") {
      return (
        <Link className={publicPage ? "ph-cta" : "cm-btn"} to="/challenge">
          Nominated · Challenge standing
        </Link>
      );
    }
    return null;
  }

  return (
    <section className={cardClass} aria-label="Stayblz Racing Challenge" id="racing-challenge">
      <p className="hc-nominate-kicker">Stayblz Racing Challenge</p>
      <h2>Stayblz Racing Challenge</h2>
      {status === "loading" ? <p>Checking this horse's Challenge status…</p> : null}
      {status === "nominated" ? (
        <>
          <span className="hc-nominate-badge">Nominated this quarter</span>
          <p>{horseName} is already in the current Stayblz Racing Challenge.</p>
          <div className="hc-nominate-actions">
            <Link className={primaryClass} to="/challenge">
              See Challenge standing
            </Link>
          </div>
        </>
      ) : null}
      {status === "ready" ? (
        <>
          <p>
            {stallion
              ? `Apply ${horseName} for a Stayblz Racing Challenge stallion slot.`
              : `Nominate ${horseName} to the Stayblz Racing Challenge in one step.`}
          </p>
          <div className="hc-nominate-actions">
            <Link className={primaryClass} to={nominateTo}>
              {stallion ? "Apply for stallion slot" : "Nominate to Racing Challenge"}
            </Link>
          </div>
        </>
      ) : null}
      {status === "ineligible" ? (
        <p>{horseName} is not eligible to nominate in the current Challenge quarter.</p>
      ) : null}
      {status === "guest" ? (
        <>
          <p>Sign in as the owner to nominate this horse to the Stayblz Racing Challenge.</p>
          <div className="hc-nominate-actions">
            <Link className={primaryClass} to={loginTo}>
              Sign in to nominate
            </Link>
          </div>
        </>
      ) : null}
      {status === "visitor" ? (
        <p>The owner can nominate this horse to the Stayblz Racing Challenge from their horse profile.</p>
      ) : null}
    </section>
  );
}
