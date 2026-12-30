import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { PublicAmbient } from "../components/PublicHeader";
import Brand from "../components/Brand";
import ThemeSwitch from "../components/ThemeSwitch";
import ShareJoinInvite from "../components/ShareJoinInvite";
import ShareRecipientFooter from "../components/ShareRecipientFooter";
import { StayblzLoading } from "../components/StartupLoader";
import { useAuth } from "../auth";
import { ApiError } from "../api";
import { loadPublicReport, publicMediaUrl } from "./api";
import { isSchemaPending } from "./errors";
import { showDay, showWhen } from "./format";
import { CHECK_LABEL, METHOD_LABEL, PREG_LABEL, PREGNANCY_STATE_LABEL, SHARE_LABEL } from "./labels";
import { actualStallionName } from "./stallionName";
import { barnInitials, publicShareExtras } from "./publicShareView";
import type { PublicReport } from "./types";
import "./repro-share.css";
import "../pages/landing.css";
import "../components/layout-glass.css";
import "../components/public-glass.css";

function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value || value === "—") return null;
  return (
    <div className="rs-fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export default function PublicSharePage() {
  const { token = "" } = useParams();
  const { user } = useAuth();
  const [report, setReport] = useState<PublicReport | null>(null);
  const [missing, setMissing] = useState(false);
  const [schema, setSchema] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(
    (signal?: AbortSignal) => {
      setLoading(true);
      loadPublicReport(token, signal)
        .then((body) => {
          if (signal?.aborted) return;
          setReport(body.report);
          setMissing(false);
          setSchema(false);
          setError("");
        })
        .catch((reason) => {
          if (signal?.aborted) return;
          setReport(null);
          if (isSchemaPending(reason)) setSchema(true);
          else if (reason instanceof ApiError && reason.status === 404) setMissing(true);
          else setError(reason instanceof Error ? reason.message : "This report couldn't be loaded.");
        })
        .finally(() => {
          if (!signal?.aborted) setLoading(false);
        });
    },
    [token],
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    const barn = report?.stableName;
    const kind = report ? SHARE_LABEL[report.reportType] : "";
    document.title = barn && kind ? `${kind} from ${barn}` : "Reproduction update · Stayblz";
    let robots = document.querySelector('meta[name="robots"]');
    if (!robots) {
      robots = document.createElement("meta");
      robots.setAttribute("name", "robots");
      document.head.appendChild(robots);
    }
    robots.setAttribute("content", "noindex, nofollow");
    return () => {
      document.title = "Stayblz";
    };
  }, [report]);

  const extras = report ? publicShareExtras(report) : null;

  return (
    <div className="rs-page landing gx-layer gx-public">
      <PublicAmbient />
      <header className="rs-bar gx-glass">
        <Link className="rs-brand" to={user ? "/dashboard" : "/"} aria-label="Stayblz">
          <Brand />
          <span>STAYBLZ</span>
        </Link>
        <div className="rs-bar-actions">
          <ThemeSwitch />
          {user ? (
            <Link className="rs-quiet" to="/dashboard">
              Dashboard
            </Link>
          ) : (
            <Link className="rs-quiet" to="/login">
              Log in
            </Link>
          )}
        </div>
      </header>
      <article className="rs-report gx-glass">
        {schema ? (
          <>
            <h1>This report isn't available yet</h1>
            <p>Ask the barn to send the link again in a little while.</p>
          </>
        ) : null}
        {missing ? (
          <>
            <h1>This report is no longer available</h1>
            <p>The link may have expired or been turned off by the barn.</p>
          </>
        ) : null}
        {error ? (
          <div className="rs-error" role="alert">
            <p>{error}</p>
            <button type="button" className="rs-quiet" onClick={() => load()}>
              Try again
            </button>
          </div>
        ) : null}
        {loading && !report && !missing && !schema && !error ? <StayblzLoading label="Loading report…" /> : null}
        {report ? (
          <>
            <header className="rs-sender">
              {extras?.barnLogoUrl ? (
                <img className="rs-logo" src={extras.barnLogoUrl} alt="" />
              ) : (
                <span className="rs-mark" aria-hidden="true">
                  {barnInitials(report.stableName)}
                </span>
              )}
              <div>
                <p className="rs-kicker">From</p>
                <p className="rs-barn">{report.stableName}</p>
                {extras?.sentAt ? <p className="rs-sent">Sent {showWhen(extras.sentAt)}</p> : null}
              </div>
            </header>
            {report.title.toLowerCase().includes(SHARE_LABEL[report.reportType].toLowerCase()) ? null : (
              <p className="rs-kind">{SHARE_LABEL[report.reportType]}</p>
            )}
            <h1>{report.title}</h1>
            <div className="rs-identity">
              {extras?.marePhotoUrl ? (
                <img className="rs-mare-photo" src={extras.marePhotoUrl} alt={report.mare.name} />
              ) : null}
              <dl className="rs-facts">
                {report.title.toLowerCase().includes(report.mare.name.toLowerCase()) ? null : (
                  <Fact label="Mare" value={report.mare.name} />
                )}
                <Fact label="Breed" value={report.mare.breed} />
                <Fact label="Color" value={report.mare.color} />
              </dl>
            </div>
            {report.customNote ? (
              <section className="rs-note">
                <h2>Barn note</h2>
                <p>{report.customNote}</p>
              </section>
            ) : null}
            {report.breeding ? (
              <section className="rs-section">
                <h2>Breeding details</h2>
                <dl className="rs-facts">
                  <Fact label="Stallion" value={actualStallionName(report.breeding.stallionName) || "Stallion"} />
                  <Fact
                    label="Method"
                    value={METHOD_LABEL[report.breeding.breedingMethod as keyof typeof METHOD_LABEL] ?? report.breeding.breedingMethod}
                  />
                  <Fact label="Bred" value={report.breeding.breedingDates.map(showDay).join(", ") || null} />
                  <Fact label="Ovulation" value={report.breeding.ovulationAt ? showWhen(report.breeding.ovulationAt) : null} />
                </dl>
              </section>
            ) : null}
            {report.pregnancy ? (
              <section className="rs-section">
                <h2>Pregnancy</h2>
                <dl className="rs-facts">
                  <Fact label="Status" value={PREGNANCY_STATE_LABEL[report.pregnancy.status]} />
                  <Fact label="Sire" value={actualStallionName(report.pregnancy.stallionName) || null} />
                  <Fact label="Conception" value={showDay(report.pregnancy.conceptionDate)} />
                  <Fact label="Expected foaling" value={showDay(report.pregnancy.expectedFoalingDate)} />
                  <Fact label="Foal watch" value={showDay(report.pregnancy.foalWatchStartDate)} />
                </dl>
              </section>
            ) : null}
            {report.foaling ? (
              <section className="rs-section">
                <h2>Foaling</h2>
                <dl className="rs-facts">
                  <Fact label="Foaled" value={showWhen(report.foaling.foaledAt)} />
                  <Fact label="Foal" value={[report.foaling.foalSex, report.foaling.foalColor].filter(Boolean).join(" · ") || "Foal"} />
                  <Fact label="Markings" value={report.foaling.foalMarkings || null} />
                  <Fact
                    label="Birth weight"
                    value={report.foaling.birthWeightLbs != null ? `${report.foaling.birthWeightLbs} lbs` : null}
                  />
                </dl>
              </section>
            ) : null}
            {report.checks.length ? (
              <section className="rs-section">
                <h2>Mare checks</h2>
                <ul className="rs-checks">
                  {report.checks.map((check) => (
                    <li key={check.id} className="rs-check">
                      <p className="rs-check-title">{CHECK_LABEL[check.checkType]}</p>
                      <dl className="rs-facts">
                        <Fact label="Checked" value={showWhen(check.checkedAt)} />
                        <Fact label="Left follicle" value={check.leftFollicleMm != null ? `${check.leftFollicleMm} mm` : null} />
                        <Fact label="Right follicle" value={check.rightFollicleMm != null ? `${check.rightFollicleMm} mm` : null} />
                        <Fact label="Pregnancy" value={PREG_LABEL[check.pregnancyStatus]} />
                        <Fact label="Gestation" value={check.gestationalDays != null ? `${check.gestationalDays} days` : null} />
                      </dl>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {report.media.length ? (
              <section className="rs-section">
                <h2>Ultrasound photos</h2>
                <div className="rs-gallery">
                  {report.media.map((item) => (
                    <figure key={item.id}>
                      <img src={publicMediaUrl(token, item.id)} alt="Shared ultrasound" />
                    </figure>
                  ))}
                </div>
              </section>
            ) : null}
            {report.expiresAt ? <p className="rs-expires">This link expires {showWhen(report.expiresAt)}.</p> : null}
          </>
        ) : null}
      </article>
      {!user ? <ShareJoinInvite kind="repro_update" barnName={report?.stableName} horseName={report?.mare.name} /> : null}
      <ShareRecipientFooter />
    </div>
  );
}
