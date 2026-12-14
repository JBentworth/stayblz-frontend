import { isJockeyClub } from "./filingWizardUtils";

/**
 * Whether AQHA has said an owner may sign that emailed form electronically.
 * "accepted" requires an AQHA page that says so. DocuSign that AQHA sends after a
 * missing signature is not this. "not stated" is ink. Do not infer from "email a scan".
 */
export type SignatureRuling = "accepted" | "not_accepted" | "not_stated";

export type SignatureFinding = {
  ruling: SignatureRuling;
  source: string;
  note: string;
};

export const AQHA_SIGNATURE: Record<string, SignatureFinding> = {
  aqha_registration_application: {
    ruling: "not_stated",
    source: "https://www.aqha.com/-/how-to-register-your-aqha-foal",
    note: "AQHA says to email a scanned registration application to registration@aqha.org. That is a scan of the paper form. DocuSign is only when AQHA Customer Care sends a form after a signature was left off (https://www.aqha.com/-/aqha-rolls-out-docusign). No page says an owner-drawn or typed signature on the PDF is accepted.",
  },
  aqha_transfer_report: {
    ruling: "not_accepted",
    source: "https://www.aqha.com/-/aqha-transfer-faqs",
    note: "AQHA says transfer reports must be mailed with the original certificate of registration. The seller signs the report.",
  },
  aqha_stallion_breeding_report: {
    ruling: "not_stated",
    source: "https://www.aqha.com/-/stallion-breeding-reports",
    note: "The recorded owner, lessee, or permit owner must sign. A written report can be emailed to sbr@aqha.org (https://helpcenter.aqha.com/hubfs/AQHA%20Stallion%20Breeding%20Report%20Guide.pdf). No page says an electronic signature on the PDF is accepted.",
  },
  aqha_corrected_certificate: {
    ruling: "not_stated",
    source: "https://www.aqha.com/-/free-corrections",
    note: "The record owner signs the Corrected Certificate form. Email to registration@aqha.org holds the date, then the original certificate is mailed. No page says an electronic signature is accepted.",
  },
  aqha_international_registration_application: {
    ruling: "not_stated",
    source: "https://newprod.aqha.com/documents/82601/5438048/International%20Registration%20Application.pdf/a45fdc37-ddad-c6ba-d13f-64d030b64976",
    note: "The owner on the international certificate signs. Completed forms can be sent to internationalreg@aqha.org, and AQHA says it only processes applications received from approved affiliates. No page says an electronic signature is accepted.",
  },
  aqha_dna_identity_form: {
    ruling: "not_stated",
    source: "https://newprod.aqha.com/documents/82601/5438048/DNA%20Identity%20Form.pdf/beb95a18-d1a7-7cef-5f42-03efc38d7988",
    note: "The owner at the time of testing signs. The form says to mail it or email registration@aqha.org. No page says an electronic signature is accepted.",
  },
  aqha_brazilian_foal_registration_permit: {
    ruling: "not_stated",
    source: "https://www.aqha.com/brazilian-foal-authorization",
    note: "The record owner or lessee signs, then emails the permit to international@aqha.org. No page says an electronic signature is accepted.",
  },
};

export function signatureFinding(formKey: string): SignatureFinding {
  return AQHA_SIGNATURE[formKey] ?? {
    ruling: "not_stated",
    source: "",
    note: "AQHA has not published whether an electronic signature is accepted on this form.",
  };
}

/** Digital signing is on only where AQHA has said an electronic signature is accepted. */
export function signatureMode(formKey: string, registry: string): "none" | "ink" | "digital" {
  if (isJockeyClub(registry)) return "none";
  if (import.meta.env.DEV && typeof localStorage !== "undefined" && localStorage.getItem("stayblz.signature-review") === formKey) return "digital";
  return signatureFinding(formKey).ruling === "accepted" ? "digital" : "ink";
}

export function inkNote(formKey: string) {
  const finding = signatureFinding(formKey);
  if (finding.ruling === "not_accepted") return "This form is mailed with the original papers. Sign the highlighted spots in ink.";
  return "AQHA has not said a digital signature is accepted on this form. Sign the highlighted spots in ink.";
}
