import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../auth";
import usePublicMotion from "../components/usePublicMotion";
import PublicHeader from "../components/PublicHeader";
import PublicFooter from "../components/PublicFooter";
import BackButton from "../components/ui/BackButton";
import {
  COMPLIANCE_UPDATED,
  SUPPORT_EMAIL,
  deleteAccountSections,
  support,
  type ComplianceSection,
} from "../content/compliance";
import { useFeatures } from "../features/flags";
import "./landing.css";
import "./faq.css";
import "./legal.css";

export type ComplianceKind = "delete-account" | "support";

const pages: Record<
  ComplianceKind,
  { kicker: string; title: string; intro: string; skip: string; sections: ComplianceSection[]; mainId: string }
> = {
  "delete-account": {
    kicker: "STAYBLZ / ACCOUNT DELETION",
    title: "Delete your Stayblz account",
    intro:
      "How to ask Stayblz LLC to delete a Stayblz account and the personal data that goes with it. You do not need to sign in to read this page.",
    skip: "Skip to account deletion",
    sections: deleteAccountSections(false),
    mainId: "delete-account-main",
  },
  support: {
    kicker: "STAYBLZ / SUPPORT",
    title: "Support & contact",
    intro: `Stayblz LLC support for Stayblz. Email ${SUPPORT_EMAIL}. You do not need to sign in to read this page.`,
    skip: "Skip to support",
    sections: support,
    mainId: "support-main",
  },
};

function withEmailLinks(text: string): ReactNode {
  const bits = text.split(SUPPORT_EMAIL);
  if (bits.length === 1) return text;
  return bits.flatMap((bit, i) =>
    i < bits.length - 1
      ? [bit, <a key={`${SUPPORT_EMAIL}-${i}`} href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>]
      : [bit],
  );
}

/** Public account-deletion and support pages. Readable without an account, same layout as /privacy and /terms. */
export default function Compliance({ kind }: { kind: ComplianceKind }) {
  const pageRef = usePublicMotion();
  const { user } = useAuth();
  const flags = useFeatures();
  const page =
    kind === "delete-account"
      ? {
          ...pages[kind],
          intro: flags.accountDeletion
            ? "How to delete a Stayblz account and the personal data that goes with it. You do not need to sign in to read this page."
            : pages[kind].intro,
          sections: deleteAccountSections(flags.accountDeletion),
        }
      : pages[kind];
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const id = decodeURIComponent(hash.slice(1));
    const frame = window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
    return () => window.cancelAnimationFrame(frame);
  }, [hash]);
  return (
    <div className="landing gx-layer gx-public" id="top" ref={pageRef}>
      <a className="ld-skip" href={`#${page.mainId}`}>
        {page.skip}
      </a>
      <PublicHeader />
      <main className="faq-main legal-main" id={page.mainId}>
        <BackButton className="legal-back" signedIn={!!user} />
        <div className="faq-intro">
          <div>
            <span className="ld-kicker">{page.kicker}</span>
            <h1>{page.title}</h1>
            <p>
              Last updated {COMPLIANCE_UPDATED}. {page.intro}
            </p>
          </div>
        </div>
        {kind === "support" && (
          <p className="legal-support-email">
            Support email:{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
          </p>
        )}
        <div className="faq-layout">
          <aside className="faq-index" aria-label="Sections">
            <div className="legal-index-group">
              <span className="ld-kicker">ON THIS PAGE</span>
              {page.sections.map((section, i) => (
                <a href={`#${section.id}`} key={section.id}>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  {section.heading}
                </a>
              ))}
            </div>
            <div className="faq-account">
              <h2>{kind === "support" ? "Delete an account" : "Need help?"}</h2>
              <p>
                {kind === "support"
                  ? "Ask Stayblz LLC to delete a Stayblz account and associated personal data."
                  : `Email ${SUPPORT_EMAIL} or open Support & contact.`}
              </p>
              <Link to={kind === "support" ? "/delete-account" : "/support"}>
                {kind === "support" ? "Delete account" : "Support & contact"} <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </aside>
          <div className="legal-body">
            <div className="legal-doc">
              {page.sections.map((section) => (
                <section
                  key={section.id}
                  id={section.id}
                  aria-labelledby={`${section.id}-h`}
                  className="legal-section"
                >
                  <h2 id={`${section.id}-h`}>{section.heading}</h2>
                  {section.paragraphs.map((paragraph) => (
                    <p key={paragraph}>{withEmailLinks(paragraph)}</p>
                  ))}
                  {section.id === "related" || section.id === "self-help" ? (
                    <p className="legal-related-links">
                      <Link to="/privacy">Privacy Notice</Link>
                      {" · "}
                      <Link to="/terms">Terms of Service</Link>
                      {" · "}
                      <Link to="/faq">Help & FAQ</Link>
                      {kind === "delete-account" ? (
                        <>
                          {" · "}
                          <Link to="/support">Support</Link>
                        </>
                      ) : (
                        <>
                          {" · "}
                          <Link to="/delete-account">Delete account</Link>
                        </>
                      )}
                    </p>
                  ) : null}
                </section>
              ))}
            </div>
            <p className="legal-note">
              {kind === "delete-account" ? (
                <>
                  Questions about deleting an account? Email{" "}
                  <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>, read the{" "}
                  <Link to="/privacy">Privacy Notice</Link>, the <Link to="/terms">Terms of Service</Link>, or{" "}
                  <Link to="/faq">Help & FAQ</Link>.
                </>
              ) : (
                <>
                  Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> for Stayblz support. Also see the{" "}
                  <Link to="/privacy">Privacy Notice</Link>, the <Link to="/terms">Terms of Service</Link>, and{" "}
                  <Link to="/faq">Help & FAQ</Link>.
                </>
              )}
            </p>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
