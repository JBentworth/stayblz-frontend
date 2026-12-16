/**
 * Nomination Pay Phase 1 contract. The backend route is not on main yet.
 * The client calls these paths. A 404 route_not_found or 501 uses the preview
 * mock in api.ts so the flow can be reviewed. A real 404 not_found is an error.
 *
 * GET /api/nominations/pay/:deadlineId
 *   { deadline, race, payee, horses, form, prefill, certifiedMail }
 *   form.fields[]: { id, key, label, value, page, x, y, w, h }
 *   x,y,w,h are fractions of the page (0–1). No card, SSN, or stored signature fields.
 *
 * POST /api/nominations/pay/:deadlineId/kit
 *   { horseId, fields: [{ id, value }], signaturePng }
 *   signaturePng is this signing only. The server should not keep a signature library.
 *   -> { kitUrl } or the client builds the cover sheet when the route is missing.
 *
 * PUT /api/nominations/horses/:horseId/payments/:deadlineId { status: "paid" }
 *   reused for "Mark as mailed".
 *
 * GET/PUT /api/admin/nominations/races/:raceId/form-template
 *   { kind: "flat" | "fillable", fields }
 * POST /api/admin/nominations/payees/:id/verify { verified: true }
 *
 * Digital pay is not a route. startDigitalPay() returns { provider: null, status: "coming_soon" }.
 */

export type PayField = {
  id: string;
  key: string;
  label: string;
  value: string;
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type PayHorse = { id: string; name: string };

export type PayBundle = {
  deadlineId: string;
  deadlineLabel: string;
  dueOn: string | null;
  amountCents: number | null;
  certifiedMail: boolean;
  raceId: string;
  raceName: string;
  payeeName: string;
  payableTo: string;
  address: string[];
  horses: PayHorse[];
  prefill: boolean;
  formTitle: string;
  formUrl: string;
  pageCount: number;
  fields: PayField[];
};

export type FormTemplate = {
  raceId: string;
  kind: "flat" | "fillable";
  fields: PayField[];
};

export type DigitalPayResult = { provider: null; status: "coming_soon" };
