import type { ReactNode } from "react";
import { privacyForAccountDeletion, termsForAccountDeletion, type LegalSection } from "../../content/legal";
import { SUPPORT_EMAIL } from "../../content/compliance";
import { useFeatures } from "../../features/flags";

export type LegalKind = "terms" | "privacy" | "all";

function withEmailLinks(text: string): ReactNode {
  const bits = text.split(SUPPORT_EMAIL);
  if (bits.length === 1) return text;
  return bits.flatMap((bit, i) =>
    i < bits.length - 1
      ? [bit, <a key={`${SUPPORT_EMAIL}-${i}`} href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>]
      : [bit],
  );
}

export const legalDocs = (
  kind: LegalKind,
  accountDeletion = false,
): { key: "terms" | "privacy"; title: string; sections: LegalSection[] }[] =>
  [
    { key: "terms" as const, title: "Terms of Service", sections: termsForAccountDeletion(accountDeletion) },
    { key: "privacy" as const, title: "Privacy Notice", sections: privacyForAccountDeletion(accountDeletion) },
  ].filter((doc) => kind === "all" || doc.key === kind);

/**
 * The Terms of Service and Privacy Notice text. Used by /terms, /privacy, the combined /legal page
 * and the sign-up dialog, so people read both in one place.
 * `idPrefix` keeps heading ids unique when it's shown inside a dialog on another page.
 */
export default function LegalDocs({ kind, idPrefix = "" }: { kind: LegalKind; idPrefix?: string }) {
  const flags = useFeatures();
  const docs = legalDocs(kind, flags.accountDeletion);
  return (
    <>
      {docs.map((doc) => (
        <div key={doc.key} className="legal-doc" id={`${idPrefix}${doc.key}`}>
          {kind === "all" && <h2 className="legal-doc-title">{doc.title}</h2>}
          {doc.sections.map((section) => (
            <section
              key={section.id}
              id={`${idPrefix}${section.id}`}
              aria-labelledby={`${idPrefix}${section.id}-h`}
              className="legal-section"
            >
              {kind === "all" ? (
                <h3 id={`${idPrefix}${section.id}-h`}>{section.heading}</h3>
              ) : (
                <h2 id={`${idPrefix}${section.id}-h`}>{section.heading}</h2>
              )}
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph}>{withEmailLinks(paragraph)}</p>
              ))}
            </section>
          ))}
        </div>
      ))}
    </>
  );
}
