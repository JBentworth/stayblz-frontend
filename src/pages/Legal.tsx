import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../auth";
import usePublicMotion from "../components/usePublicMotion";
import PublicHeader from "../components/PublicHeader";
import PublicFooter from "../components/PublicFooter";
import BackButton from "../components/ui/BackButton";
import LegalDocs, { legalDocs, type LegalKind } from "../components/legal/LegalDocs";
import { TERMS_UPDATED } from "../content/legal";
import { useFeatures } from "../features/flags";
import "./landing.css";
import "./faq.css";
import "./legal.css";

const titles: Record<LegalKind, string> = {
  terms: "Terms of Service",
  privacy: "Privacy Notice",
  all: "Terms of Service & Privacy Notice",
};

/** Terms of Service, Privacy Notice, or both on one page (/legal). Public, readable without an account. */
export default function Legal({ kind }: { kind: LegalKind }) {
  const pageRef = usePublicMotion();
  const { user } = useAuth();
  const flags = useFeatures();
  const docs = legalDocs(kind, flags.accountDeletion);
  const title = titles[kind];
  // In-app links like /terms#marketplace (Marketplace rules) open at that section, not the top of the page.
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const id = decodeURIComponent(hash.slice(1));
    const frame = window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
    return () => window.cancelAnimationFrame(frame);
  }, [hash]);
  return (
    <div className="landing gx-layer gx-public" id="top" ref={pageRef}>
      <a className="ld-skip" href="#legal-main">
        Skip to {title.toLowerCase()}
      </a>
      <PublicHeader />
      <main className="faq-main legal-main" id="legal-main">
        <BackButton className="legal-back" signedIn={!!user} />
        <div className="faq-intro">
          <div>
            <span className="ld-kicker">STAYBLZ / {kind === "all" ? "TERMS & PRIVACY" : kind === "terms" ? "TERMS OF SERVICE" : "PRIVACY"}</span>
            <h1>{title}</h1>
            <p>
              Last updated {TERMS_UPDATED}. Written in plain English.
            </p>
          </div>
        </div>
        <div className="faq-layout">
          <aside className="faq-index" aria-label="Sections">
            {docs.map((doc) => (
              <div key={doc.key} className="legal-index-group">
                <span className="ld-kicker">{kind === "all" ? doc.title.toUpperCase() : "ON THIS PAGE"}</span>
                {doc.sections.map((section, i) => (
                  <a href={`#${section.id}`} key={section.id}>
                    <span>{String(i + 1).padStart(2, "0")}</span>
                    {section.heading}
                  </a>
                ))}
              </div>
            ))}
            {kind !== "all" && (
              <div className="faq-account">
                <h2>{kind === "terms" ? "Privacy Notice" : "Terms of Service"}</h2>
                <p>{kind === "terms" ? "How we handle your information." : "The rules for using Stayblz, including the public website and the signed-in app."}</p>
                <Link to="/legal">
                  Read both on one page <span aria-hidden="true">↗</span>
                </Link>
              </div>
            )}
          </aside>
          <div className="legal-body">
            <LegalDocs kind={kind} />
            <p className="legal-note">
              Questions about these pages? Email <a href="mailto:jason@stayblz.com">jason@stayblz.com</a>, open{" "}
              <Link to="/support">Support</Link>, or start with <Link to="/faq">Help & FAQ</Link>.
            </p>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
