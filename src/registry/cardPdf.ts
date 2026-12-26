import { PDFDocument, PDFTextField } from "pdf-lib";

export type CardDraft = {
  number: string;
  expiry: string;
  cvc?: string;
  name: string;
  zip?: string;
};

const CARD_BOXES = ["undefined_4", "undefined_5", "CARD NUMBER", "undefined_6"];

/** Digits only, up to 19, matching iOS AutoFill values that include spaces or dashes. */
export function cardDigits(value: string) {
  return value.replace(/\D/g, "").slice(0, 19);
}

export function formatCardNumber(value: string) {
  return cardDigits(value).replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}

/**
 * Normalize expiry from typed or iOS AutoFill values: `MM/YY`, `MM / YY`, `MMYY`,
 * `MM/YYYY`, or `MM / YYYY`. Four-digit years keep the last two digits.
 */
export function formatExpiry(value: string) {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  const month = digits.slice(0, 2);
  const year = digits.length >= 6 ? digits.slice(4, 6) : digits.slice(2, 4);
  if (digits.length < 3) return month;
  return `${month}/${year}`;
}

/** AQHA card boxes store MMYY with no slash. */
export function expiryMmyy(value: string) {
  return formatExpiry(value).replace(/\D/g, "").slice(0, 4);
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

/**
 * Write card values onto an AQHA PDF. Name-change and similar forms split the
 * number across four 4-digit comb boxes and store expiry as MMYY with maxLength 4.
 * Never throw: a rejected stamp used to leave Step 9 on "Preparing the form…".
 */
export async function stampCard(bytes: Uint8Array, card: CardDraft) {
  const pdf = await PDFDocument.load(bytes);
  const form = pdf.getForm();
  const number = cardDigits(card.number);
  const names = form.getFields().map((field) => field.getName());
  const boxes = CARD_BOXES.filter((name) => names.includes(name))
    .map((name) => {
      const field = fieldByName(form, name);
      const x = field?.acroField.getWidgets()[0]?.getRectangle().x ?? 0;
      return { name, field, x };
    })
    .filter((row) => row.field)
    .sort((a, b) => a.x - b.x);

  if (number.length >= 12) {
    if (boxes.length >= 4) {
      const groups = [number.slice(0, 4), number.slice(4, 8), number.slice(8, 12), number.slice(12, 16)];
      boxes.slice(0, 4).forEach((row, index) => writeText(row.field!, groups[index] ?? ""));
    } else {
      const single = fieldByName(form, "CARD NUMBER") ?? form.getFields().find((field) => field instanceof PDFTextField && /card\s*number/i.test(field.getName()));
      if (single instanceof PDFTextField) writeText(single, number);
    }
  }

  const expiry = expiryMmyy(card.expiry);
  if (expiry) {
    const expField = fieldByName(form, "EXP DATE MMYY")
      ?? form.getFields().find((field) => field instanceof PDFTextField && /exp/i.test(field.getName()) && !/phone|zip|address/i.test(field.getName()));
    if (expField instanceof PDFTextField) writeText(expField, expiry);
  }

  if (card.name.trim()) {
    const nameField = fieldByName(form, "CARDHOLDER NAME")
      ?? form.getFields().find((field) => field instanceof PDFTextField && /cardholder|name on card/i.test(field.getName()));
    if (nameField instanceof PDFTextField) writeText(nameField, card.name.trim());
  }

  const zip = (card.zip ?? "").replace(/\D/g, "");
  if (zip) {
    const zipField = fieldByName(form, "BILLING ZIP CODE")
      ?? form.getFields().find((field) => field instanceof PDFTextField && /billing zip/i.test(field.getName()));
    if (zipField instanceof PDFTextField) writeText(zipField, zip);
  }

  return new Uint8Array(await pdf.save());
}
