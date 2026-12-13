import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFRadioGroup,
  PDFSignature,
  PDFTextField,
  StandardFonts,
} from "pdf-lib";

export type FieldKind = "text" | "choice" | "hand" | "date" | "certificate";
export type FieldInput = "text" | "check" | "options";

export type FormField = {
  name: string;
  label: string;
  group: string;
  kind: FieldKind;
  input: FieldInput;
  options: string[];
  value: string;
  checked: boolean;
  locked: boolean;
};

const HAND = /signature|sign here|card\s*number|cardholder|exp(?:iration)?\.?\s*date|\bssn\b|social security|tax id|\bcvv\b|billing zip/i;
const CHOICE = /rush|overnight|2[-\s]?day|membership|12 month|3 year|(^|\s)life(\s|$)/i;
const DATE = /date|mmdd|birthdate|^mm$|^mm_/i;
const CERT = /breeder/i;

const KNOWN: Record<string, string> = {
  A: "First name choice",
  B: "Second name choice",
  DAM: "Dam",
  SIRE: "Sire",
  "Reg No": "Dam registration number",
  "Reg No_2": "Sire registration number",
  "AQHA ID": "Owner AQHA ID",
  PHONE: "Owner phone",
  EMAIL: "Owner email",
  "Color of Horse": "Color",
  "Microchip number place manufacturer label HERE if possible": "Microchip",
};

const GROUP_ORDER = ["Horse", "Pedigree", "Owner", "Dates", "Fees and mailing", "Breeder's certificate", "Sign by hand", "Other"];

function kindOf(name: string): FieldKind {
  if (HAND.test(name)) return "hand";
  if (CERT.test(name)) return "certificate";
  if (CHOICE.test(name)) return "choice";
  if (DATE.test(name)) return "date";
  return "text";
}

function groupOf(name: string, kind: FieldKind) {
  if (kind === "hand") return "Sign by hand";
  if (kind === "certificate") return "Breeder's certificate";
  if (kind === "choice") return "Fees and mailing";
  if (kind === "date") return "Dates";
  if (/sire|dam|pedigree|reg no/i.test(name)) return "Pedigree";
  if (/owner|phone|email|aqha id|address|city|state|zip/i.test(name)) return "Owner";
  if (/color|sex|name|microchip|foal|horse|stallion|mare|gelding/i.test(name)) return "Horse";
  return "Other";
}

function labelOf(name: string) {
  if (KNOWN[name]) return KNOWN[name];
  const cleaned = name.replace(/_/g, " ").replace(/\s+/g, " ").trim();
  return cleaned || "Field";
}

export type FieldValues = Record<string, { value: string; checked: boolean }>;

export function valuesOf(fields: FormField[]): FieldValues {
  return Object.fromEntries(fields.map((field) => [field.name, { value: field.value, checked: field.checked }]));
}

/** The Stayblz copy: signatures, card, and tax boxes stay blank, and fee boxes stay unchecked. */
export async function stayblzCopy(bytes: Uint8Array) {
  const pdf = await PDFDocument.load(bytes);
  let form;
  try {
    form = pdf.getForm();
  } catch {
    return { bytes, fields: [] as FormField[] };
  }
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const fields: FormField[] = [];
  for (const field of form.getFields()) {
    const name = field.getName();
    const kind = kindOf(name);
    const locked = kind === "hand" || kind === "certificate";
    const base = {
      name,
      label: labelOf(name),
      group: groupOf(name, kind),
      kind,
      locked,
      options: [] as string[],
      value: "",
      checked: false,
    };
    if (field instanceof PDFTextField) {
      if (kind === "hand") field.setText("");
      const value = kind === "hand" ? "" : field.getText() ?? "";
      fields.push({ ...base, input: "text", value });
    } else if (field instanceof PDFCheckBox) {
      if (kind === "choice") field.uncheck();
      fields.push({ ...base, input: "check", checked: kind === "choice" ? false : field.isChecked() });
    } else if (field instanceof PDFRadioGroup || field instanceof PDFDropdown) {
      const options = field.getOptions();
      const selected = field instanceof PDFRadioGroup ? field.getSelected() ?? "" : field.getSelected()[0] ?? "";
      fields.push({ ...base, input: "options", options, value: locked ? "" : selected });
      if (locked && field instanceof PDFRadioGroup) field.clear();
    } else if (field instanceof PDFSignature || kind === "hand") {
      fields.push({ ...base, kind: "hand", group: "Sign by hand", locked: true, input: "text" });
    }
  }
  try {
    form.updateFieldAppearances(font);
  } catch {
    /* A form with no text still previews. */
  }
  fields.sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || a.label.localeCompare(b.label));
  return { bytes: await pdf.save(), fields };
}

/** Refill from the Stayblz copy so an edit never touches a locked box. */
export async function applyFieldEdits(bytes: Uint8Array, fields: FormField[], values: FieldValues) {
  const pdf = await PDFDocument.load(bytes);
  const form = pdf.getForm();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const field of fields) {
    if (field.locked) continue;
    const next = values[field.name] ?? { value: field.value, checked: field.checked };
    const acro = form.getField(field.name);
    if (acro instanceof PDFTextField) acro.setText(next.value.slice(0, 120));
    else if (acro instanceof PDFCheckBox) {
      if (next.checked) acro.check();
      else acro.uncheck();
    } else if (acro instanceof PDFRadioGroup) {
      if (next.value && field.options.includes(next.value)) acro.select(next.value);
      else acro.clear();
    } else if (acro instanceof PDFDropdown) {
      if (next.value && field.options.includes(next.value)) acro.select(next.value);
    }
  }
  try {
    form.updateFieldAppearances(font);
  } catch {
    /* Preview still uses the saved field values. */
  }
  return pdf.save();
}

export function groupFields(fields: FormField[]) {
  const groups: { name: string; fields: FormField[] }[] = [];
  for (const field of fields) {
    const last = groups[groups.length - 1];
    if (last?.name === field.group) last.fields.push(field);
    else groups.push({ name: field.group, fields: [field] });
  }
  return groups;
}
