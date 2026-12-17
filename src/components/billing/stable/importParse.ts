import { strFromU8, unzipSync } from "fflate";

/** First worksheet of a CSV or XLSX file, as text rows. The first row is the header. */
export function parseTable(name: string, bytes: Uint8Array): string[][] {
  const lower = name.toLowerCase();
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) return parseCsv(new TextDecoder().decode(bytes));
  if (lower.endsWith(".xlsx")) return parseXlsx(bytes);
  throw new Error("Use a CSV or Excel (.xlsx) file.");
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((value) => value)) rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") cell += ch;
  }
  row.push(cell.trim());
  if (row.some((value) => value)) rows.push(row);
  return rows;
}

function parseXlsx(bytes: Uint8Array): string[][] {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new Error("That Excel file couldn't be read. Save it as .xlsx or CSV.");
  }
  const shared = readShared(files["xl/sharedStrings.xml"]);
  const sheet = files["xl/worksheets/sheet1.xml"];
  if (!sheet) throw new Error("That workbook has no first sheet.");
  const xml = strFromU8(sheet);
  const rows: string[][] = [];
  for (const block of xml.match(/<row\b[^>]*>[\s\S]*?<\/row>/g) ?? []) {
    const cells: string[] = [];
    let col = 0;
    for (const cell of block.match(/<c\b[^>]*(?:\/>|>[\s\S]*?<\/c>)/g) ?? []) {
      const ref = /r="([A-Z]+)/.exec(cell)?.[1] ?? "";
      const at = ref ? colIndex(ref) : col;
      while (cells.length < at) cells.push("");
      const type = /t="([^"]+)"/.exec(cell)?.[1] ?? "";
      const value = /<v>([\s\S]*?)<\/v>/.exec(cell)?.[1] ?? "";
      const inline = /<is>[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>/.exec(cell)?.[1] ?? "";
      cells.push(decode(type === "s" ? shared[Number(value)] ?? "" : inline || value));
      col = at + 1;
    }
    if (cells.some((value) => value.trim())) rows.push(cells.map((value) => value.trim()));
  }
  if (!rows.length) throw new Error("That sheet is empty.");
  return rows;
}

function readShared(file: Uint8Array | undefined) {
  if (!file) return [];
  const xml = strFromU8(file);
  return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((match) =>
    decode([...match[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((part) => part[1]).join("")),
  );
}

function colIndex(letters: string) {
  return [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
}

function decode(value: string) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

const CLIENT_ALIASES: Record<string, string[]> = {
  name: ["name", "client", "client name", "customer", "customer name", "owner", "bill to"],
  email: ["email", "e-mail", "client email", "customer email", "email address"],
  phone: ["phone", "telephone", "mobile", "cell", "client phone", "phone number"],
  company: ["company", "partnership", "company or partnership", "business", "farm"],
  notes: ["notes", "note", "private notes", "memo", "comments"],
};

const INVOICE_ALIASES: Record<string, string[]> = {
  clientName: ["client name", "client", "customer", "customer name", "bill to", "name"],
  clientEmail: ["client email", "email", "e-mail", "customer email"],
  clientPhone: ["client phone", "phone", "telephone", "mobile"],
  externalNumber: ["invoice number", "original invoice number", "number", "inv no", "invoice #", "invoice no"],
  issuedOn: ["issue date", "invoice date", "issued", "date", "issued on"],
  dueOn: ["due date", "due", "due on"],
  description: ["description", "line", "line item", "item", "memo line"],
  amount: ["amount", "line amount", "total", "invoice amount"],
  paid: ["amount paid", "amount already paid", "paid", "payments"],
  balance: ["balance", "balance due", "amount due", "outstanding", "open balance"],
  notes: ["notes", "note", "memo", "private notes"],
};

const fold = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function suggest(header: string, kind: "clients" | "invoices") {
  const aliases = kind === "clients" ? CLIENT_ALIASES : INVOICE_ALIASES;
  const key = fold(header);
  for (const [field, names] of Object.entries(aliases)) {
    if (names.some((name) => fold(name) === key)) return field;
  }
  return "";
}

export function rowsFrom(table: string[][], mapping: Record<number, string>) {
  return table.slice(1).map((cells) => {
    const row: Record<string, string> = {};
    cells.forEach((value, index) => {
      const field = mapping[index];
      if (field) row[field] = value;
    });
    return row;
  }).filter((row) => Object.values(row).some((value) => value.trim()));
}

/** Spreadsheet formula guard, then normal CSV quoting. */
export function csvCell(value: unknown) {
  const text = value == null ? "" : String(value);
  const safe = /^-?\d+(\.\d+)?$/.test(text) || !/^[=+\-@\t\r]/.test(text) ? text : `'${text}`;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(headers: string[], rows: unknown[][]) {
  return [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

export function downloadText(name: string, text: string) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
