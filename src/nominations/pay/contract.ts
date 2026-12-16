/**
 * Fill-and-mail kit from backend PR #97 (docs/nominations-api.md).
 * Example data is used only when the route answers 404 route_not_found or 501.
 *
 * GET  /api/nominations/races/:raceId/kit?horseId=&documentId=&deadlineId=
 * POST /api/nominations/races/:raceId/kit
 *   { horseId, documentId, deadlineId, signaturePng } -> { filledForm, cover, pdfBase64 }
 * GET  /api/admin/nominations/races/:raceId/templates
 * POST /api/admin/nominations/templates
 * PATCH /api/admin/nominations/templates/:id
 * GET  /api/admin/nominations/templates/:id/fields
 * POST /api/nominations/filled-forms/:id/payments
 * GET  /api/nominations/payments/:id
 *
 * nominationPay and nominationChecks come from GET /api/features.
 * nominationMultiHorse stays on unless that payload sends false or "off".
 * Several horses call the kit route once per horse. There is no batch kit route.
 * A check price is stayblzFeeCents plus providerCostCents from the payment object.
 */

export type KitStrategy = "acroform" | "overlay" | "sheet";

export type PayCover = {
  payableTo: string | null;
  addressLines: string[];
  payeeVerified: boolean;
  deadlineLabel: string | null;
  dueOn: string | null;
  amountCents: number | null;
  certifiedMail: boolean;
  email: string | null;
  fax: string | null;
};

export type PayKit = {
  raceId: string;
  horseId: string;
  documentId: string;
  deadlineId: string;
  documentTitle: string;
  strategy: KitStrategy;
  facts: Record<string, string>;
  cover: PayCover;
};

export type MappedField = {
  key: string;
  acroName: string;
  page: number;
  x: number;
  y: number;
  size: number;
};

export type FormTemplate = {
  id: string;
  documentId: string;
  raceId: string;
  strategy: KitStrategy;
  fieldMap: { fields: MappedField[] };
  mailMethod: string;
  contactEmail: string;
  contactFax: string;
};

export type CheckPayment = {
  id: string;
  status: string;
  provider: string | null;
  amountCents: number | null;
  providerCostCents: number | null;
  stayblzFeeCents: number | null;
  currency: string;
};

export const FACT_LABELS: Record<string, string> = {
  horseName: "Horse",
  sire: "Sire",
  dam: "Dam",
  foalYear: "Foal year",
  color: "Color",
  sex: "Sex",
  registrationNumber: "Registration",
  ownerName: "Owner",
  ownerAddress: "Address",
  ownerPhone: "Phone",
  ownerEmail: "Email",
};
