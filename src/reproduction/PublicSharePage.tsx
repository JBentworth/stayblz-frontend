import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import PublicFooter from "../components/PublicFooter";
import { PublicAmbient } from "../components/PublicHeader";
import Brand from "../components/Brand";
import ThemeSwitch from "../components/ThemeSwitch";
import { useAuth } from "../auth";
import { ApiError } from "../api";
import { loadPublicReport, publicMediaUrl } from "./api";
import { isSchemaPending } from "./errors";
import { showDay, showWhen } from "./format";
import { CHECK_LABEL, METHOD_LABEL, PREG_LABEL, PREGNANCY_STATE_LABEL, SHARE_LABEL } from "./labels";
import { actualStallionName } from "./stallionName";
import SchemaNotice from "./SchemaNotice";
import type { PublicReport } from "./types";
import "./reproduction.css";
import "../pages/landing.css";

export default function PublicSharePage() {
  const { token = "" } = useParams();
  const { user } = useAuth();
  const [report, setReport] = useState<PublicReport | null>(null);
  const [missing, setMissing] = useState(false);
  const [schema, setSchema] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    loadPublicReport(token, controller.signal)
      .then((body) => {
        setReport(body.report);
        setMissing(false);
        setSchema(false);
        setError("");
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        if (isSchemaPending(reason)) setSchema(true);
        else if (reason instanceof ApiError && reason.status === 404) setMissing(true);
        else setError(reason instanceof Error ? reason.message : "This report couldn't be loaded.");
      });
    return () => controller.abort();
  }, [token]);

  return (
    <div className="rp-share gx-layer">
      <PublicAmbient />
      <header className="rp-share-bar gx-glass">
        <Link className="rp-share-brand" to={user ? "/dashboard" : "/"} aria-label="Stayblz">
          <Brand />
          <span>STAYBLZ</span>
        </Link>
        <div className="rp-actions">
          <ThemeSwitch />
          {user ? <Link className="rp-btn" to="/dashboard">Dashboard</Link> : <Link className="rp-btn" to="/login">Log in</Link>}
        </div>
      </header>
      <article className="rp-share-card gx-glass">
        {schema ? <SchemaNotice /> : null}
        {missing ? (
          <>
            <h1>This report is no longer available</h1>
            <p>The link may have expired or been turned off by the barn.</p>
          </>
        ) : null}
        {error ? <p role="alert">{error}</p> : null}
        {!report && !missing && !schema && !error ? <p>Loading report…</p> : null}
        {report ? (
          <>
            <p className="rp-kicker">{report.stableName}</p>
            <h1>{report.title}</h1>
            <p className="rp-muted">{SHARE_LABEL[report.reportType]} · {report.mare.name}{report.mare.breed ? ` · ${report.mare.breed}` : ""}{report.mare.color ? ` · ${report.mare.color}` : ""}</p>
            {report.customNote ? (
              <section className="rp-share-note">
                <h2>Barn note</h2>
                <p>{report.customNote}</p>
              </section>
            ) : null}
            {report.breeding ? (
              <section className="rp-share-section">
                <h2>Breeding details</h2>
                <p>
                  {actualStallionName(report.breeding.stallionName) || "Stallion"} · {METHOD_LABEL[report.breeding.breedingMethod as keyof typeof METHOD_LABEL] ?? report.breeding.breedingMethod}
                </p>
                <p className="rp-muted">
                  Bred {report.breeding.breedingDates.map(showDay).join(", ") || "—"}
                  {report.breeding.ovulationAt ? ` · Ovulation ${showWhen(report.breeding.ovulationAt)}` : ""}
                </p>
              </section>
            ) : null}
            {report.pregnancy ? (
              <section className="rp-share-section">
                <h2>Pregnancy / expected foaling</h2>
                <p>
                  {PREGNANCY_STATE_LABEL[report.pregnancy.status]} · Sire {actualStallionName(report.pregnancy.stallionName) || "—"}
                  {report.pregnancy.donorMareName ? ` · Donor mare ${report.pregnancy.donorMareName}` : ""}
                </p>
                <p className="rp-muted">
                  Conception {showDay(report.pregnancy.conceptionDate)} · Expected foaling {showDay(report.pregnancy.expectedFoalingDate)} · Foal watch {showDay(report.pregnancy.foalWatchStartDate)}
                </p>
              </section>
            ) : null}
            {report.foaling ? (
              <section className="rp-share-section">
                <h2>Foaling</h2>
                <p>
                  {showWhen(report.foaling.foaledAt)} · {report.foaling.foalSex || "Foal"} {report.foaling.foalColor}
                </p>
                <p className="rp-muted">
                  {report.foaling.foalMarkings || "No markings recorded"}
                  {report.foaling.birthWeightLbs != null ? ` · ${report.foaling.birthWeightLbs} lbs` : ""}
                </p>
              </section>
            ) : null}
            {report.checks.length ? (
              <section className="rp-share-section">
                <h2>Mare checks</h2>
                <ul className="rp-list">
                  {report.checks.map((check) => (
                    <li key={check.id} className="rp-row">
                      <div>
                        <strong>{CHECK_LABEL[check.checkType]} · {showWhen(check.checkedAt)}</strong>
                        <p className="rp-muted">
                          L {check.leftFollicleMm ?? "—"} · R {check.rightFollicleMm ?? "—"} · {PREG_LABEL[check.pregnancyStatus]}
                          {check.gestationalDays != null ? ` · ${check.gestationalDays} days` : ""}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {report.media.length ? (
              <section className="rp-share-section">
                <h2>Ultrasound photos</h2>
                <div className="rp-gallery">
                  {report.media.map((item) => (
                    <figure key={item.id}>
                      <img src={publicMediaUrl(token, item.id)} alt="Shared ultrasound" />
                    </figure>
                  ))}
                </div>
              </section>
            ) : null}
            {report.expiresAt ? <p className="rp-muted">This link expires {showWhen(report.expiresAt)}.</p> : null}
          </>
        ) : null}
      </article>
      <PublicFooter />
    </div>
  );
}
