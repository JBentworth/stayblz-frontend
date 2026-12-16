import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { PayKit } from "./contract";
import { FACT_LABELS } from "./contract";
import { moneyCents, dayLabel } from "../format";

/** Cover sheet for this mailing only. The signature image is not stored. */
export async function buildCoverSheet(bundle: PayKit, fields: Record<string, string>, signaturePng: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let y = 740;
  const line = (text: string, strong = false) => {
    page.drawText(text.slice(0, 90), { x: 48, y, size: strong ? 16 : 12, font: strong ? bold : font, color: rgb(0.1, 0.1, 0.1) });
    y -= strong ? 28 : 18;
  };
  line("Stayblz mailing kit", true);
  line(bundle.documentTitle, true);
  line(bundle.cover.deadlineLabel || "Payment");
  line(`Payable to: ${bundle.cover.payableTo || "the association"}`);
  for (const row of bundle.cover.addressLines) line(row);
  line(`Deadline: ${dayLabel(bundle.cover.dueOn)}`);
  line(`Amount: ${bundle.cover.amountCents == null ? "see the form" : moneyCents(bundle.cover.amountCents)}`);
  if (bundle.cover.certifiedMail) line("Send this by certified mail.");
  y -= 8;
  line("Form details", true);
  for (const [key, value] of Object.entries(fields)) line(`${FACT_LABELS[key] ?? key}: ${value || "—"}`);
  if (signaturePng.startsWith("data:image/png")) {
    const bytes = Uint8Array.from(atob(signaturePng.split(",")[1] ?? ""), (char) => char.charCodeAt(0));
    const image = await doc.embedPng(bytes);
    page.drawImage(image, { x: 48, y: 80, width: 180, height: 60 });
    page.drawText("Signature for this form only", { x: 48, y: 64, size: 10, font, color: rgb(0.3, 0.3, 0.3) });
  }
  return doc.save();
}

function pdfBytes(bytes: Uint8Array | string): Uint8Array {
  if (typeof bytes !== "string") return bytes;
  const raw = bytes.includes(",") ? bytes.slice(bytes.indexOf(",") + 1) : bytes;
  return Uint8Array.from(atob(raw), (char) => char.charCodeAt(0));
}

function ink(text: string): string {
  return text.replace(/[^\x20-\x7E]/g, " ").replace(/\s+/g, " ").trim().slice(0, 90);
}

type GroupPart = { kit: PayKit; facts: Record<string, string>; pdf: Uint8Array | string | null; signaturePng: string };

async function loadForm(part: GroupPart): Promise<PDFDocument> {
  if (part.pdf) {
    try {
      return await PDFDocument.load(pdfBytes(part.pdf));
    } catch {
      /* The server bytes were not a PDF. The cover sheet still has this horse's form. */
    }
  }
  return PDFDocument.load(await buildCoverSheet(part.kit, part.facts, part.signaturePng));
}

/** One mailing PDF: shared payee, address, deadline, each horse, then one form per horse. */
export async function saveGroupKit(parts: GroupPart[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let y = 740;
  const line = (text: string, strong = false) => {
    if (y < 72) return;
    page.drawText(ink(text) || " ", { x: 48, y, size: strong ? 16 : 12, font: strong ? bold : font, color: rgb(0.1, 0.1, 0.1) });
    y -= strong ? 28 : 18;
  };
  const first = parts[0]?.kit.cover;
  const payeeShared = !!first && parts.every((part) => part.kit.cover.payableTo === first.payableTo);
  const addressShared = !!first && parts.every((part) => part.kit.cover.addressLines.join("|") === first.addressLines.join("|"));
  const deadlineShared = !!first && parts.every((part) => part.kit.cover.deadlineLabel === first.deadlineLabel && part.kit.cover.dueOn === first.dueOn);
  const amounts = parts.map((part) => part.kit.cover.amountCents);
  const total = amounts.every((amount) => amount != null) ? amounts.reduce<number>((sum, amount) => sum + (amount ?? 0), 0) : null;
  line("Stayblz mailing kit", true);
  line(first?.deadlineLabel || "Payment");
  if (payeeShared) line(`Payable to: ${first?.payableTo || "the association"}`);
  if (addressShared) for (const row of first?.addressLines ?? []) line(row);
  if (deadlineShared) line(`Deadline: ${dayLabel(first?.dueOn ?? null)}`);
  line("One form for each horse", true);
  for (const part of parts) {
    const name = part.facts.horseName || "Horse";
    const amount = part.kit.cover.amountCents == null ? "see the form" : moneyCents(part.kit.cover.amountCents);
    line(`${name}: ${amount}`);
    if (!payeeShared) line(`Payable to: ${part.kit.cover.payableTo || "the association"}`);
    if (!addressShared) line(part.kit.cover.addressLines.join(", ") || "Address on the form");
    if (!deadlineShared) line(`${part.kit.cover.deadlineLabel || "Payment"}${part.kit.cover.dueOn ? ` · ${part.kit.cover.dueOn}` : ""}`);
  }
  if (total != null) line(`Total: ${moneyCents(total)}`, true);
  if (parts.every((part) => part.kit.cover.certifiedMail)) line("Send this by certified mail.");
  for (const part of parts) {
    const src = await loadForm(part);
    const copied = await doc.copyPages(src, src.getPageIndices());
    copied.forEach((item) => doc.addPage(item));
  }
  return doc.save();
}

export function downloadPdf(bytes: Uint8Array | string, filename: string) {
  const body = pdfBytes(bytes);
  const copy = new Uint8Array(body);
  const blob = new Blob([copy], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return url;
}
