import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "../../auth";
import { canUse } from "../account/roles";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import { useConfirm } from "../ui/Confirm";
import { stallionMediaUrl, stallionsApi } from "./api";
import { directoryPath, isKnownBreed } from "./breeds";
import ClaimDialog, { ClaimOffer } from "./ClaimDialog";
const BreedingReport = lazy(() => import("./BreedingReport"));
import FeatureStallion from "./FeatureStallion";
import Gallery from "./Gallery";
import OffspringPanel, { OwnRecord } from "./OffspringPanel";
import PedigreeChart from "./PedigreeChart";
import RequestDialog from "./RequestDialog";
import { FarmContactList, FarmName, ListedByBadge, RosterSources, claimConflictMessage, farmLabel, hasStallionPhoto, isUnclaimed, safeWeb, sourcedStallionPhoto, stallionProfileIncomplete } from "./listing";
import { AvailabilityTag } from "./StallionCard";
import StallionPricingDisclaimer from "./StallionPricingDisclaimer";
import StallionsNav, { StallionsDisclaimer, useCompare } from "./StallionsNav";
import {
  FEE_TERMS,
  FOALED_COUNTRIES,
  METHODS,
  ageOf,
  amount,
  breedLabel,
  breedingLine,
  dateText,
  disciplineLabel,
  feeText,
  geneticResult,
  GENETIC_TESTS,
  hands,
  labelOf,
  money,
  regionLabel,
  sireLine,
  takesRequests,
} from "./options";
import { loadStallionProfile, recordStallionView } from "./stallionProfileLoad";
import { readStallionPreview } from "./stallionPreview";
import type { StallionProfile } from "./types";
import AuctionHistory from "../auction/AuctionHistory";
import AiLaunch from "../../ai/AiLaunch";
import HorseChallengeNominate from "../../challenge/HorseChallengeNominate";

function videoLabel(href: string) {
  try {
    const host = new URL(href).hostname.replace(/^www\./, "");
    if (host.includes("youtu")) return "YouTube video";
    if (host.includes("vimeo")) return "Vimeo video";
    return `Video on ${host}`;
  } catch {
    return "Video";
  }
}

/** A page view counts once per stallion per half hour in this tab (refreshing doesn't pad the owner's numbers). */
const counted = new Map<string, number>();
function countThisView(id: string) {
  const last = counted.get(id) ?? 0;
  if (Date.now() - last < 30 * 60_000) return false;
  counted.set(id, Date.now());
  return true;
}

const formatBytes = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** One stallion's page: pictures, fee and terms, pedigree, record, offspring in Stayblz data, genetics, and Ask. */
export default function StallionPage({ signedIn }: { signedIn: boolean }) {
  const { id = "" } = useParams();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const confirm = useConfirm();
  const [state, setState] = useState<{ loading: boolean; error: string; missing: boolean; s: StallionProfile | null; full: boolean }>(() => ({
    loading: true,
    error: "",
    missing: false,
    s: readStallionPreview(id, location.state),
    full: false,
  }));
  const compare = useCompare(state.s && isKnownBreed(state.s.breed) ? state.s.breed : "");
  const [version, setVersion] = useState(0);
  const [asking, setAsking] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const isAdmin = canUse(user, "admin");
  const [hiding, setHiding] = useState<{ reason: string } | null>(null);
  const [secondaryReady, setSecondaryReady] = useState(false);

  useEffect(() => {
    const c = new AbortController();
    const preview = readStallionPreview(id, location.state);
    setState((st) => ({
      loading: true,
      error: "",
      missing: false,
      s: st.s?.id === id ? st.s : preview,
      full: false,
    }));
    setSecondaryReady(false);
    loadStallionProfile(id, { view: false, signal: c.signal })
      .then((s) => {
        if (c.signal.aborted) return;
        setState({ loading: false, error: "", missing: false, s, full: true });
        // Count the view after this mount shows the page. Prefetch never sends view=1.
        if (version === 0 && countThisView(id)) {
          void recordStallionView(id)
            .then((fresh) => setState((st) => (st.s?.id === id ? { ...st, s: fresh, full: true } : st)))
            .catch(() => {
              /* the loaded profile is already on screen */
            });
        }
      })
      .catch((e) => {
        if (c.signal.aborted || (e instanceof DOMException && e.name === "AbortError")) return;
        const status = (e as { status?: number }).status;
        setState((st) => ({
          ...st,
          loading: false,
          full: false,
          missing: status === 404,
          error: e instanceof Error ? e.message : "This stallion couldn't be loaded.",
        }));
      });
    return () => c.abort();
  }, [id, version, location.state]);

  // Auction history, breeding-report check, and nomination catalog wait until the core profile has painted.
  useEffect(() => {
    if (!state.full || !state.s) {
      setSecondaryReady(false);
      return;
    }
    let cancelled = false;
    let frame2 = 0;
    const frame1 = requestAnimationFrame(() => {
      frame2 = requestAnimationFrame(() => {
        if (!cancelled) setSecondaryReady(true);
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame1);
      cancelAnimationFrame(frame2);
    };
  }, [state.full, state.s?.id]);

  const s = state.s;
  // Opened with ?ask=1 or ?claim=1 (e.g. after logging in): straight to that form.
  useEffect(() => {
    if (!s || !signedIn) return;
    if (params.get("claim") === "1" && isUnclaimed(s) && !s.claimPending) setClaiming(true);
    else if (params.get("ask") === "1" && takesRequests(s)) setAsking(true);
  }, [s, params, signedIn]);

  if (state.loading && !s)
    return (
      <div className="st-page">
        <p className="st-count-line" role="status">
          Loading this stallion…
        </p>
        <div className="st-profile-skeleton gx-glass" aria-hidden="true" />
      </div>
    );
  if (!s)
    return (
      <div className="st-page">
        <div className="st-empty gx-glass" role="alert">
          <h2>{state.missing ? "This stallion isn't listed any more." : "This stallion couldn't be loaded."}</h2>
          <p>{state.missing ? "The owner may have taken his page down." : state.error}</p>
          <div className="st-actions">
            {!state.missing && (
              <button type="button" className="btn btn-quiet" onClick={() => setVersion((v) => v + 1)}>
                Try again
              </button>
            )}
            <Link to="/stallions" className="btn btn-primary">
              Browse stallions
            </Link>
          </div>
        </div>
      </div>
    );

  const age = ageOf(s.foaled);
  const line = sireLine(s.pedigree);
  const record = s.raceRecord;
  const externalVideos = (s.videoUrls ?? []).map((url) => safeWeb(url)).filter((url): url is string => !!url);
  const brochure = safeWeb(s.brochureUrl);
  const shareUrl = `${window.location.origin}/stallions/${s.id}`;
  const update = (next: StallionProfile) => setState((st) => ({ ...st, s: next }));

  async function share() {
    const data = { title: `${s!.name} | Stayblz Stallions`, text: `${s!.name}${breedingLine(s!) ? `, ${breedingLine(s!)}` : ""}. ${feeText(s!)}.`, url: shareUrl };
    try {
      if (navigator.share) await navigator.share(data);
      else {
        await navigator.clipboard.writeText(shareUrl);
        setNotice("Link copied. Paste it anywhere to share his page.");
      }
    } catch {
      /* the share sheet was closed */
    }
  }
  async function toggleSave() {
    const on = !s!.saved;
    update({ ...s!, saved: on, saves: Math.max(0, s!.saves + (on ? 1 : -1)) });
    try {
      const r = await stallionsApi.save(s!.id, on);
      update({ ...s!, saved: r.saved, saves: r.saves });
    } catch (e) {
      update(s!);
      setNotice(e instanceof Error ? e.message : "That didn't save.");
    }
  }
  async function setPublished(publish: boolean) {
    if (!publish && !(await confirm({ title: `Take ${s!.name} off the directory?`, message: "His page goes back to a draft only you can see. You can publish him again any time.", confirmLabel: "Unpublish" }))) return;
    setBusy(true);
    try {
      update(await stallionsApi.publish(s!.id, publish));
      setNotice(publish ? `${s!.name} is now in the directory.` : `${s!.name} is a draft again.`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    const removeMessage = s!.mine
      ? "His page, photos, videos and documents are deleted. Requests you received stay in your list. This can't be undone."
      : isUnclaimed(s!)
        ? `This removes the unclaimed listing for ${s!.name}. This can't be undone.`
        : `This removes ${s!.ownerName}'s stallion for everyone. This can't be undone.`;
    if (!(await confirm({ title: `Remove ${s!.name}?`, message: removeMessage, confirmLabel: "Remove stallion", tone: "danger" }))) return;
    setBusy(true);
    try {
      await stallionsApi.remove(s!.id);
      navigate(s!.mine ? "/stallions/manage" : directoryPath(s!.breed), { replace: true });
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "He couldn't be removed.");
      setBusy(false);
    }
  }
  async function moderate(hidden: boolean, reason = "") {
    setBusy(true);
    try {
      update(await stallionsApi.moderate(s!.id, hidden, reason));
      setHiding(null);
      setNotice(hidden ? "Hidden from the directory." : "Unhidden. The owner can publish him again.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  const knownBreed = isKnownBreed(s.breed);
  const qhTests = s.breed === "quarter_horse" ? GENETIC_TESTS.filter((t) => t.breeds.includes("quarter_horse") && s.genetics[t.key] !== undefined) : [];
  const facts: [string, string][] = [
    ["Breed", breedLabel(s.breed)],
    ["Foaled", s.foaled ? `${s.foaled}${age !== null ? ` (${age} years old)` : ""}${s.country ? `, ${labelOf(FOALED_COUNTRIES, s.country)}` : ""}` : ""],
    ["Colour", s.color],
    ["Height", hands(s.heightIn)],
    ["Registry", [s.registry, s.registration].filter(Boolean).join(" · ")],
    ["At stud since", s.firstSeason ? String(s.firstSeason) : ""],
  ].filter(([, v]) => v) as [string, string][];
  const genetics = GENETIC_TESTS.filter((t) => s.genetics[t.key] !== undefined);
  const canAsk = takesRequests(s);
  const unclaimed = isUnclaimed(s);
  const listedByStayblz = s.listedBy === "stayblz";
  const closeClaim = () => {
    setClaiming(false);
    if (params.get("claim")) {
      params.delete("claim");
      setParams(params, { replace: true });
    }
  };
  async function withdrawClaim() {
    const mine = s?.claim?.mine;
    if (!mine) return;
    setBusy(true);
    try {
      await stallionsApi.withdrawClaim(mine.id);
      setNotice("Claim withdrawn.");
      setVersion((v) => v + 1);
    } catch (e) {
      setNotice(claimConflictMessage(e, "That claim couldn't be withdrawn."));
    } finally {
      setBusy(false);
    }
  }

  const askButton = !signedIn ? (
    <Link to="/login" state={{ destination: `/stallions/${s.id}?ask=1` }} className="btn btn-primary">
      Log in to ask about a breeding
    </Link>
  ) : canAsk ? (
    <button type="button" className="btn btn-primary" onClick={() => setAsking(true)}>
      Ask about a breeding
    </button>
  ) : null;

  return (
    <div className="st-page st-profile">
      {!knownBreed && (
        <p className="st-alert is-warn" role="status">
          {s.name} has no breed, so he is not listed with Quarter Horses or Thoroughbreds.
          {s.mine && (
            <>
              {" "}
              <Link to={`/stallions/manage/${s.id}`}>Set the breed</Link>
            </>
          )}
        </p>
      )}
      <StallionsNav
        signedIn={signedIn}
        breed={knownBreed ? s.breed : undefined}
        kicker={
          <>
            Stayblz Stallions · {knownBreed ? <Link to={directoryPath(s.breed)}>{breedLabel(s.breed)}</Link> : "Breed not set"}
          </>
        }
        title={
          <>
            {s.name}
            {s.featured && <span className="st-tag is-featured st-title-tag">Featured</span>}
            <ListedByBadge listedBy={s.listedBy} className="st-title-tag" />
            {s.breed === "quarter_horse" && s.discipline && <span className="st-tag is-discipline st-title-tag">{disciplineLabel(s.discipline)}</span>}
          </>
        }
        lead={breedingLine(s) || undefined}
        actions={
          <>
            {signedIn ? (
              <button type="button" className={`btn btn-quiet st-save${s.saved ? " is-on" : ""}`} aria-pressed={s.saved} onClick={() => void toggleSave()} disabled={s.status !== "published"}>
                {s.saved ? "Saved" : "Save"} · {s.saves}
              </button>
            ) : null}
            <button type="button" className="btn btn-quiet" aria-pressed={compare.ids.includes(s.id)} onClick={() => compare.toggle(s.id)} disabled={compare.full && !compare.ids.includes(s.id)}>
              {compare.ids.includes(s.id) ? "In compare" : "Compare"}
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => void share()}>
              Share
            </button>
            <AiLaunch
              tool="stallion-match"
              label="AI Stallion Match"
              signedIn={signedIn}
              prefill={{ stallion: s.name, stallionId: s.id, breed: breedLabel(s.breed), source: "stallions" }}
            />
            {askButton}
          </>
        }
      />

      {s.status !== "published" && (
        <p className={`st-alert ${s.status === "hidden" ? "is-error" : "is-warn"}`} role="status">
          {s.status === "hidden"
            ? `A Stayblz admin hid this stallion${s.hiddenReason ? `: ${s.hiddenReason}` : "."} Only you${isAdmin ? " and admins" : ""} can see this page.`
            : unclaimed
              ? "This is a draft: it is not in the directory yet."
              : "This is a draft: only you can see it. Publish him to show him in the directory."}
        </p>
      )}
      {listedByStayblz && (
        <p className="st-alert" role="status">
          Listed by Stayblz from public farm information. Stayblz does not own or manage this stallion.
        </p>
      )}
      {stallionProfileIncomplete(s) && (
        <p className="st-incomplete-hint" role="note">
          Profile incomplete
        </p>
      )}
      {notice && (
        <p className="st-alert is-ok" role="status">
          {notice}{" "}
          <button type="button" className="st-link" onClick={() => setNotice("")}>
            Dismiss
          </button>
        </p>
      )}
      {state.error && (
        <p className="st-alert is-error" role="alert">
          {state.error}{" "}
          <button type="button" className="st-link" onClick={() => setVersion((v) => v + 1)}>
            Try again
          </button>
        </p>
      )}

      {(s.mine || isAdmin) && (
        <section className="st-owner-bar gx-glass" aria-label="Manage this stallion">
          {s.mine && s.owner && (
            <dl className="st-owner-stats">
              <div>
                <dt>Page views (30 days)</dt>
                <dd>{s.owner.views30}</dd>
              </div>
              <div>
                <dt>Saved by</dt>
                <dd>{s.saves}</dd>
              </div>
              <div>
                <dt>Breeding requests</dt>
                <dd>
                  <Link to="/stallions/requests">
                    {s.owner.requests}
                    {s.owner.newRequests ? ` (${s.owner.newRequests} new)` : ""}
                  </Link>
                </dd>
              </div>
            </dl>
          )}
          <div className="st-owner-actions">
            {(s.mine || (isAdmin && unclaimed)) && (
              <Link to={`/stallions/manage/${s.id}`} className="btn btn-quiet">
                {s.mine && !hasStallionPhoto(s) ? "Add photos and details" : "Edit"}
              </Link>
            )}
            {(s.mine || (isAdmin && unclaimed)) && s.status !== "hidden" && (
              <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => void setPublished(s.status !== "published")}>
                {s.status === "published" ? "Unpublish" : "Publish"}
              </button>
            )}
            {isAdmin && !s.mine && (
              <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => (s.status === "hidden" ? void moderate(false) : setHiding({ reason: "" }))}>
                {s.status === "hidden" ? "Unhide" : "Hide"}
              </button>
            )}
            <button type="button" className="btn btn-quiet st-danger-text" disabled={busy} onClick={() => void remove()}>
              Remove
            </button>
          </div>
          {s.mine && s.status === "published" && <FeatureStallion stallionId={s.id} name={s.name} featuredUntil={s.featuredUntil} onFeatured={() => setVersion((v) => v + 1)} />}
        </section>
      )}

      {s.mine && secondaryReady ? (
        <HorseChallengeNominate
          horseId={s.id}
          horseName={s.name}
          canNominate
          signedIn={signedIn}
          stallion
          stallionName={s.name}
        />
      ) : null}

      <div className="st-profile-top">
        <Gallery media={s.media} name={s.name} breed={s.breed} photo={sourcedStallionPhoto(s) ? s.photo : null} />
        <aside className="st-fee-card gx-glass" aria-label="Fee and booking">
          <span className="st-label">{s.seasonYear} fee</span>
          <strong className="st-fee">{feeText(s)}</strong>
          {s.fee !== null && <span className="st-fee-terms">{labelOf(FEE_TERMS, s.feeTerms)}</span>}
          {s.bookingFee !== null && <span className="st-muted">Booking fee {money(s.bookingFee, s.feeCurrency)} (part of the fee unless the owner says otherwise)</span>}
          {s.feeNote && <p className="st-fee-note">{s.feeNote}</p>}
          <StallionPricingDisclaimer />
          <AvailabilityTag value={s.availability} />
          <dl className="st-mini-facts">
            <div>
              <dt>Stands at</dt>
              <dd>
                <FarmName name={farmLabel(s)} farmId={s.farmContact?.id} />
                {farmLabel(s) && s.location ? ", " : ""}
                {s.location}
              </dd>
            </div>
            <div>
              <dt>Region</dt>
              <dd>
                {knownBreed ? (
                  <Link to={`${directoryPath(s.breed)}?region=${encodeURIComponent(s.region)}`}>{regionLabel(s.region)}</Link>
                ) : (
                  regionLabel(s.region)
                )}
              </dd>
            </div>
            <div>
              <dt>Breeding</dt>
              <dd>
                {s.methods.map((m) => labelOf(METHODS, m)).join(", ")}
                {s.breed === "thoroughbred" && <span className="st-muted"> Thoroughbred foals are only registered from live cover.</span>}
              </dd>
            </div>
            {qhTests.length > 0 && (
              <div>
                <dt>Genetic tests</dt>
                <dd>{qhTests.map((t) => `${t.label} ${geneticResult(t.key, s.genetics[t.key])}`).join(" · ")}</dd>
              </div>
            )}
            {s.shippingNote && (
              <div>
                <dt>Shipping</dt>
                <dd>{s.shippingNote}</dd>
              </div>
            )}
            {s.programs && (
              <div>
                <dt>Breeders' programs</dt>
                <dd>{s.programs}</dd>
              </div>
            )}
          </dl>
          {askButton}
          {!s.mine && s.status === "published" && !canAsk && !unclaimed && <p className="st-muted">The owner isn't taking requests for him right now.</p>}
          {unclaimed && (
            <ClaimOffer
              signedIn={signedIn}
              loginTo={`/stallions/${s.id}?claim=1`}
              pending={s.claimPending === true || s.claim?.pending === true}
              mine={s.claim?.mine}
              busy={busy}
              onClaim={() => setClaiming(true)}
              onWithdraw={() => void withdrawClaim()}
              label={hasStallionPhoto(s) ? undefined : "Claim this stallion"}
            />
          )}
          <FarmContactList contact={s.farmContact} hideLocation />
          <RosterSources
            source={s.source}
            sourceUrl={s.sourceUrl}
            raceRecordSourceUrl={s.raceRecordSourceUrl}
            pedigreeSourceUrl={s.pedigreeSourceUrl}
            recordAsOf={s.recordAsOf}
          />
          <Link to={`/stallions/mating?stallion=${s.id}`} className="st-check-btn st-mate-cta">
            Check a mating with your mare
          </Link>
          {s.ownerName ? <p className="st-muted st-owner-line">Listed by {s.ownerName}</p> : null}
        </aside>
      </div>

      {secondaryReady ? (
        <Suspense fallback={null}>
          <BreedingReport stallionId={s.id} seasonYear={s.seasonYear} signedIn={signedIn} owner={!!s.mine} stallionName={s.name} registration={s.registration} />
        </Suspense>
      ) : null}

      <div className="st-columns">
        <section className="st-panel gx-glass">
          <h2 className="st-panel-title">About {s.name}</h2>
          {s.description ? <div className="st-description">{s.description.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div> : <p className="st-muted">{unclaimed ? "No description has been added yet." : "The owner hasn't written about him yet."}</p>}
          {s.geneticsNote && genetics.length === 0 ? <p className="st-record">{s.geneticsNote}</p> : null}
          {facts.length > 0 && (
            <dl className="st-facts">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        <section className="st-panel gx-glass">
          <h2 className="st-panel-title">Race record</h2>
          {record.starts !== undefined ? (
            <p className="st-record">
              <span className="st-tag is-muted">{listedByStayblz ? "From the listing" : "From the owner"}</span> {record.starts} starts, {record.wins ?? 0} wins, {record.places ?? 0} seconds, {record.shows ?? 0} thirds
              {record.earnings ? `, earned ${money(record.earnings, record.currency ?? "USD")}` : ""}.
            </p>
          ) : record.earnings ? (
            <p className="st-record">
              <span className="st-tag is-muted">{listedByStayblz ? "From the listing" : "From the owner"}</span> Earned {money(record.earnings, record.currency ?? "USD")}.
            </p>
          ) : !s.highlights.length && !s.speedFigure && s.progenyStakesWinners == null && s.progenyGradedWinners == null ? (
            <p className="st-muted">{listedByStayblz ? "No race record has been added yet." : "The owner hasn't added his race record."}</p>
          ) : null}
          {s.speedFigure ? <p className="st-record">Best speed figure: {s.speedFigure}</p> : null}
          {s.highlights.length > 0 && (
            <ul className="st-highlights">
              {s.highlights.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          )}
          {(s.progenyStakesWinners != null || s.progenyGradedWinners != null || s.progenyG1Winners != null || s.progenyNote) && (
            <p className="st-record">
              <span className="st-tag is-muted">Progeny</span>{" "}
              {[
                s.progenyStakesWinners != null ? `${s.progenyStakesWinners} stakes winners` : "",
                s.progenyGradedWinners != null ? `${s.progenyGradedWinners} graded` : "",
                s.progenyG1Winners != null ? `${s.progenyG1Winners} Grade 1` : "",
                s.progenyEarnings ? `earnings ${money(s.progenyEarnings, "USD")}` : "",
              ].filter(Boolean).join(" · ")}
              {s.progenyNote ? `. ${s.progenyNote}` : ""}
            </p>
          )}
          {s.racing && <OwnRecord racing={s.racing} />}
          {s.fertilityRate !== null && (
            <p className="st-record">
              <span className="st-tag is-muted">{listedByStayblz ? "From the listing" : "From the owner"}</span> Live foal rate {s.fertilityRate}%{s.fertilityNote ? `: ${s.fertilityNote}` : ""}
            </p>
          )}
        </section>
      </div>

      <section className="st-panel gx-glass">
        <div className="st-panel-head">
          <h2 className="st-panel-title">Pedigree</h2>
          {line.length > 1 && <p className="st-muted">Sire line: {line.join(" › ")}</p>}
        </div>
        <PedigreeChart pedigree={s.pedigree} depth={4} label={`${s.name}'s pedigree`} />
        <p className="st-muted">{listedByStayblz ? "From the public listing. Four generations when the names are known." : "As the owner entered it."}</p>
      </section>

      {secondaryReady ? <AuctionHistory subject="stallion" id={s.id} breed={s.breed} /> : null}

      {(externalVideos.length > 0 || brochure) && (
        <section className="st-panel gx-glass">
          <h2 className="st-panel-title">Video and brochure</h2>
          {externalVideos.length > 0 && (
            <ul className="st-links">
              {externalVideos.map((href) => (
                <li key={href}>
                  <a href={href} target="_blank" rel="noreferrer">{videoLabel(href)}</a>
                </li>
              ))}
            </ul>
          )}
          {brochure && (
            <p className="st-record">
              <a href={brochure} target="_blank" rel="noreferrer">Stallion brochure</a>
            </p>
          )}
        </section>
      )}

      <section className="st-panel gx-glass">
        <h2 className="st-panel-title">His offspring in Stayblz racing data</h2>
        <OffspringPanel offspring={s.offspring} name={s.name} breed={s.breed} />
      </section>

      {(genetics.length > 0 || s.documents.length > 0) && (
        <div className="st-columns">
          {genetics.length > 0 && (
            <section className="st-panel gx-glass">
              <h2 className="st-panel-title">Genetic tests</h2>
              <ul className="st-genetic-results">
                {genetics.map((t) => (
                  <li key={t.key} title={t.name}>
                    <strong>{t.label}</strong> <span className={`st-tag is-${s.genetics[t.key] === 0 ? "ok" : "warn"}`}>{geneticResult(t.key, s.genetics[t.key])}</span>
                    <small>{t.name}</small>
                  </li>
                ))}
              </ul>
              {s.geneticsNote ? <p className="st-record">{s.geneticsNote}</p> : null}
              <p className="st-muted">As the owner states them. Ask for the lab report before you book.</p>
            </section>
          )}
          {s.documents.length > 0 && (
            <section className="st-panel gx-glass">
              <h2 className="st-panel-title">Documents</h2>
              <ul className="st-docs">
                {s.documents.map((d) => (
                  <li key={d.id}>
                    <a href={stallionMediaUrl(d.id)} download>
                      {d.name}
                    </a>{" "}
                    <small>PDF · {formatBytes(d.size)}</small>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      <p className="st-muted st-updated">
        Page updated {dateText(s.updatedAt)}
        {s.offspring?.earnings?.length ? ` · offspring earnings ${s.offspring.earnings.map((e) => amount(e.amount, e.currency)).join(" + ")}` : ""}
      </p>
      <StallionsDisclaimer />

      {hiding && (
        <Modal onClose={() => setHiding(null)} label={`Hide ${s.name}`} className="gx-layer modal-sm">
          <DialogHead kicker="Moderation" title={`Hide ${s.name}?`} onClose={() => setHiding(null)} />
          <form
            className="dlg"
            onSubmit={(e) => {
              e.preventDefault();
              if (hiding.reason.trim().length >= 3) void moderate(true, hiding.reason.trim());
            }}
          >
            <p className="dlg-text">He leaves the directory at once. The owner sees your reason and can't publish him again until an admin unhides him.</p>
            <label className="st-field">
              <span>Reason (the owner sees this)</span>
              <input value={hiding.reason} maxLength={300} autoFocus onChange={(e) => setHiding({ reason: e.target.value })} />
            </label>
            <div className="dlg-actions">
              <button type="button" className="btn btn-quiet" onClick={() => setHiding(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-danger" disabled={busy || hiding.reason.trim().length < 3}>
                Hide stallion
              </button>
            </div>
          </form>
        </Modal>
      )}
      {claiming && (
        <ClaimDialog
          title={s.name}
          farmWide={!!s.farmContact?.id}
          draftKey={`stallions.claim.${s.id}`}
          onSubmit={(body) => stallionsApi.claimStallion(s.id, body)}
          onClose={closeClaim}
          onSent={() => {
            setNotice("Claim sent. Stayblz will review it.");
            setVersion((v) => v + 1);
            closeClaim();
          }}
        />
      )}
      {asking && (
        <RequestDialog
          stallion={s}
          onClose={() => {
            setAsking(false);
            if (params.get("ask")) {
              params.delete("ask");
              setParams(params, { replace: true });
            }
          }}
        />
      )}
    </div>
  );
}
