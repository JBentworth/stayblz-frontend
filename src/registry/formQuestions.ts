import type { RegistryForm } from "./documentCenterApi";

export type FormQuestion = {
  label: string;
  kind: "text" | "date" | "member" | "choice" | "checkbox";
  options: string[];
  multiple: boolean;
};

type QuestionMeta = {
  label?: string;
  kind?: string;
  type?: string;
  input?: string;
  options?: Array<string | { value?: string; label?: string }>;
  choices?: Array<string | { value?: string; label?: string }>;
  multiple?: boolean;
};

const KNOWN: Record<string, Omit<FormQuestion, "label">> = {
  "fee selections: transfer fee / 12-month membership / youth membership": {
    kind: "checkbox",
    options: ["Transfer fee", "12-month membership", "Youth membership"],
    multiple: true,
  },
  "fee selections: transfer fee / 12-month membership / youth membership / rush / shipping": {
    kind: "checkbox",
    options: ["Transfer fee", "12-month membership", "Youth membership", "Rush", "Shipping"],
    multiple: true,
  },
  "areas of interest (marketing checkboxes)": {
    kind: "checkbox",
    options: ["Racing", "Showing", "Ranching", "Other"],
    multiple: true,
  },
  "stallion stands south of the equator (checkbox)": {
    kind: "choice",
    options: ["Yes", "No"],
    multiple: false,
  },
  "breeding method (live cover/transported semen/frozen semen/icsi/embryo in vivo or in vitro)": {
    kind: "choice",
    options: ["Live cover", "Transported semen", "Frozen semen", "ICSI", "Embryo in vivo", "Embryo in vitro"],
    multiple: false,
  },
  "lifetime embryo enrollment (checkbox)": {
    kind: "choice",
    options: ["One breeding season", "Lifetime"],
    multiple: false,
  },
  "lifetime enrollment": {
    kind: "choice",
    options: ["Annual", "Lifetime"],
    multiple: false,
  },
  "part 1: what happened to the certificate (lost / never received / mailed to aqha / mailed to other individual / other)": {
    kind: "choice",
    options: ["Lost", "Never received", "Mailed to AQHA", "Mailed to other individual", "Other"],
    multiple: false,
  },
  "fee selections (stallion fee, per-mare fee, late fee, 12-month membership)": {
    kind: "checkbox",
    options: ["Stallion fee", "Per-mare fee", "Late fee", "12-month membership"],
    multiple: true,
  },
  "membership selection": {
    kind: "choice",
    options: ["12-month", "36-month", "Life", "Already a member"],
    multiple: false,
  },
  "genetic testing selections (dna/pv, panel, hypp, coat color)": {
    kind: "checkbox",
    options: ["DNA/PV", "Panel", "HYPP", "Coat color"],
    multiple: true,
  },
  "demographics: breeding intention": {
    kind: "choice",
    options: ["Racing", "Showing", "Ranching", "Breeding", "Other"],
    multiple: false,
  },
  "markings: no markings / dorsal stripe / excessive white": {
    kind: "checkbox",
    options: ["No markings", "Dorsal stripe", "Excessive white"],
    multiple: true,
  },
  "rush / overnight options": {
    kind: "choice",
    options: ["Regular", "Rush", "Overnight US", "Overnight international", "2-day US"],
    multiple: false,
  },
  "gender - correct horse gender": {
    kind: "choice",
    options: ["Stallion", "Mare", "Gelding"],
    multiple: false,
  },
  "gender (stallion/mare/gelding)": {
    kind: "choice",
    options: ["Stallion", "Mare", "Gelding"],
    multiple: false,
  },
};

function optionText(option: string | { value?: string; label?: string }) {
  if (typeof option === "string") return option.trim();
  return String(option.label || option.value || "").trim();
}

function fromMeta(label: string, meta: QuestionMeta | undefined): FormQuestion | null {
  if (!meta) return null;
  const raw = meta.options ?? meta.choices ?? [];
  const options = raw.map(optionText).filter(Boolean);
  const kindRaw = `${meta.input ?? meta.kind ?? meta.type ?? ""}`.toLowerCase();
  const multiLabel = /genetic testing|markings: no markings|fee selections|areas of interest|checkbox/i.test(label);
  const multiple = meta.multiple === true || kindRaw === "checkbox" || kindRaw === "multi" || (kindRaw === "choice" && multiLabel);
  if (kindRaw === "checkbox" || kindRaw === "choice" || kindRaw === "radio" || options.length) {
    return {
      label,
      kind: multiple ? "checkbox" : "choice",
      options: options.length ? options : inferredOptions(label),
      multiple,
    };
  }
  if (kindRaw === "date") return { label, kind: "date", options: [], multiple: false };
  return null;
}

function inferredOptions(label: string) {
  const inside = label.match(/\(([^)]+)\)/)?.[1] ?? "";
  const parts = (inside || label.split(":").slice(1).join(":"))
    .split(/\s*(?:\/|,|\bor\b)\s*/i)
    .map((part) => part.replace(/\bcheckbox(es)?\b/i, "").trim())
    .filter((part) => part && !/^checkbox/i.test(part));
  return parts.length >= 2 ? parts.map((part) => part.replace(/^\w/, (ch) => ch.toUpperCase())) : [];
}

function infer(label: string): FormQuestion | null {
  const key = label.replace(/\s+/g, " ").trim().toLowerCase();
  if (KNOWN[key]) return { label, ...KNOWN[key] };
  if (/checkbox/i.test(label) || /fee selections/i.test(label) || /areas of interest/i.test(label)) {
    const options = inferredOptions(label);
    const multiple = /checkbox|fee selections|areas of interest/i.test(label) && !/south of the equator|lifetime embryo/i.test(label);
    if (/south of the equator|lifetime embryo/i.test(label)) {
      return { label, kind: "choice", options: options.length ? options : ["Yes", "No"], multiple: false };
    }
    return { label, kind: multiple ? "checkbox" : "choice", options: options.length ? options : ["Yes", "No"], multiple };
  }
  if (/breeding method|what happened|membership selection|lifetime enrollment|genetic testing|demographics|rush \/ overnight|correct horse gender|gender \(stallion/i.test(label)) {
    const options = inferredOptions(label);
    return { label, kind: "choice", options: options.length ? options : ["Yes", "No"], multiple: false };
  }
  if (/markings: no markings|dorsal stripe|excessive white/i.test(label)) {
    const options = inferredOptions(label);
    return { label, kind: "checkbox", options: options.length ? options : ["No markings", "Dorsal stripe", "Excessive white"], multiple: true };
  }
  return null;
}

/** Use backend choice metadata when it is present; otherwise read the catalog label. */
export function questionFor(doc: RegistryForm, label: string): FormQuestion {
  const listed = [...(doc.questions ?? []), ...(doc.fields ?? [])];
  const meta = listed.find((row) => (row.label ?? "").replace(/\s+/g, " ").trim().toLowerCase() === label.replace(/\s+/g, " ").trim().toLowerCase());
  const picked = fromMeta(label, meta) ?? infer(label);
  if (picked) return picked;
  if (/date|foaled|birth/i.test(label)) return { label, kind: "date", options: [], multiple: false };
  if (/member|aqha id|phone|microchip/i.test(label)) return { label, kind: "member", options: [], multiple: false };
  return { label, kind: "text", options: [], multiple: false };
}

export function encodeChoices(values: string[]) {
  return values.map((value) => value.trim()).filter(Boolean).join(", ");
}

export function decodeChoices(value: string) {
  return value.split(/\s*,\s*/).map((part) => part.trim()).filter(Boolean);
}
