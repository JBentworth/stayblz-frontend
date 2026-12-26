import { PDFDocument, PDFTextField, StandardFonts } from "pdf-lib";

const REG_LABEL = /^(horse\s+)?registration(\s+number)?$/i;
const AQHA_LABEL = /aqha\s*(id|membership)|member(ship)?\s*id/i;

/** Local calendar date as MM/DD/YYYY. Uses the device year/month/day, not UTC. */
export function localFormDate(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${month}/${day}/${now.getFullYear()}`;
}

function firstAnswer(answers: Record<string, string>, match: (label: string) => boolean) {
  for (const [label, value] of Object.entries(answers)) {
    const clean = value.replace(/\s+/g, " ").trim();
    if (clean && match(label.replace(/\s+/g, " ").trim())) return clean;
  }
  return "";
}

export function registrationFromAnswers(answers: Record<string, string>, fallback = "") {
  return firstAnswer(answers, (label) => REG_LABEL.test(label) || label === "horse.registration_number") || fallback.trim();
}

export function aqhaIdFromAnswers(answers: Record<string, string>) {
  return firstAnswer(answers, (label) => AQHA_LABEL.test(label) || label === "owner.member_id");
}

function writeText(field: PDFTextField, value: string) {
  const max = field.getMaxLength();
  const next = max && max > 0 ? value.slice(0, max) : value.slice(0, 120);
  try {
    field.setText(next);
  } catch {
    // A comb or max-length box that still rejects the value stays as the backend left it.
  }
}

function fieldByName(form: ReturnType<PDFDocument["getForm"]>, name: string) {
  try {
    const field = form.getField(name);
    return field instanceof PDFTextField ? field : null;
  } catch {
    return null;
  }
}

function findText(form: ReturnType<PDFDocument["getForm"]>, names: string[], pattern: RegExp) {
  for (const name of names) {
    const field = fieldByName(form, name);
    if (field) return field;
  }
  const found = form.getFields().find((field) => field instanceof PDFTextField && pattern.test(field.getName()));
  return found instanceof PDFTextField ? found : null;
}

function digitsOrText(value: string, max?: number) {
  const trimmed = value.replace(/\s+/g, " ").trim();
  const digits = trimmed.replace(/\D/g, "");
  const next = digits && digits.length >= Math.min(trimmed.length, 5) ? digits : trimmed;
  return max && max > 0 ? next.slice(0, max) : next;
}

export type FormStamp = {
  registrationNumber?: string;
  aqhaId?: string;
  date?: string;
};

/**
 * Write Registration Number, AQHA ID, and the local date onto an AQHA PDF.
 * The live name-change boxes are `REGISTRATION NUMBER` (max 8) and `AQHA ID NUMBER` (max 7).
 * The backend looks up `horse.registration_number` / `owner.member_id`, and its answer
 * reader strips spaces from labels, so a wizard answer keyed "Registration number"
 * never reached the form. This stamp runs after prefill so Step 9 and downloads match
 * what the owner typed.
 */
export async function stampFormFields(bytes: Uint8Array, stamp: FormStamp) {
  const pdf = await PDFDocument.load(bytes);
  const form = pdf.getForm();
  const font = await pdf.embedFont(StandardFonts.Helvetica);

  const registration = (stamp.registrationNumber ?? "").trim();
  if (registration) {
    const field = findText(form, ["REGISTRATION NUMBER", "REGISTRATION NO", "Reg No"], /^(registration(\s+(number|no\.?))|reg\.?\s*no\.?)$/i);
    if (field) writeText(field, digitsOrText(registration, field.getMaxLength() ?? 8));
  }

  const aqhaId = (stamp.aqhaId ?? "").trim();
  if (aqhaId) {
    const field = findText(form, ["AQHA ID NUMBER", "AQHA ID", "AQHA MEMBER ID", "AQHA MEMBERSHIP ID"], /aqha\s*(id|member)/i);
    if (field) writeText(field, digitsOrText(aqhaId, field.getMaxLength() ?? 7));
  }

  const date = (stamp.date ?? "").trim();
  if (date) {
    const field = findText(form, ["DATE", "Date"], /^(date|form\.date)$/i);
    if (field) writeText(field, date);
  }

  try {
    form.updateFieldAppearances(font);
  } catch {
    /* Preview still uses the saved field values. */
  }
  return new Uint8Array(await pdf.save());
}
