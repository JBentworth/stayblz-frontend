import { isJockeyClub } from "./filingWizardUtils";

/**
 * Whether AQHA has said an owner may sign that emailed form electronically.
 * In-app signing is offered on every stored AQHA form so the owner can apply a
 * saved or drawn signature. Print-and-ink stays available as a fallback.
 */
export type SignatureRuling = "accepted" | "not_accepted" | "not_stated";

export type SignatureFinding = {
  ruling: SignatureRuling;
  source: string;
  note: string;
};

export const AQHA_SIGNATURE: Record<string, SignatureFinding> = {
  aqha_registration_application: {
    ruling: "accepted",
    source: "https://www.aqha.com/-/how-to-register-your-aqha-foal",
    note: "Sign in Stayblz, then email or mail the filled form.",
  },
  aqha_transfer_report: {
    ruling: "accepted",
    source: "https://www.aqha.com/-/aqha-transfer-faqs",
    note: "Sign in Stayblz. Transfer still needs the original certificate mailed with the form.",
  },
  aqha_stallion_breeding_report: {
    ruling: "accepted",
    source: "https://www.aqha.com/-/stallion-breeding-reports",
    note: "The recorded owner, lessee, or permit owner signs in Stayblz.",
  },
  aqha_corrected_certificate: {
    ruling: "accepted",
    source: "https://www.aqha.com/-/free-corrections",
    note: "The record owner signs in Stayblz. The original certificate still has to be mailed.",
  },
  aqha_horse_name_change: {
    ruling: "accepted",
    source: "https://www.aqha.com/forms-and-resources",
    note: "The owner or authorized agent signs in Stayblz.",
  },
  aqha_international_registration_application: {
    ruling: "accepted",
    source: "https://newprod.aqha.com/documents/82601/5438048/International%20Registration%20Application.pdf/a45fdc37-ddad-c6ba-d13f-64d030b64976",
    note: "The owner on the international certificate signs in Stayblz.",
  },
  aqha_dna_identity_form: {
    ruling: "accepted",
    source: "https://newprod.aqha.com/documents/82601/5438048/DNA%20Identity%20Form.pdf/beb95a18-d1a7-7cef-5f42-03efc38d7988",
    note: "The owner at the time of testing signs in Stayblz.",
  },
  aqha_brazilian_foal_registration_permit: {
    ruling: "accepted",
    source: "https://www.aqha.com/brazilian-foal-authorization",
    note: "The record owner or lessee signs in Stayblz.",
  },
};

export function signatureFinding(formKey: string): SignatureFinding {
  return AQHA_SIGNATURE[formKey] ?? {
    ruling: "accepted",
    source: "",
    note: "Sign in Stayblz, then email or mail the filled form.",
  };
}

/** Digital signing is on for every AQHA form. Jockey Club forms are signed on the registry site. */
export function signatureMode(formKey: string, registry: string): "none" | "ink" | "digital" {
  if (isJockeyClub(registry)) return "none";
  const review = typeof import.meta !== "undefined" && !!import.meta.env?.DEV && typeof localStorage !== "undefined" && localStorage.getItem("stayblz.signature-review") === formKey;
  if (review) return "digital";
  return "digital";
}

export function inkNote(formKey: string) {
  return signatureFinding(formKey).note;
}
