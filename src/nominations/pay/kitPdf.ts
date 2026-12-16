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

export function downloadPdf(bytes: Uint8Array | string, filename: string) {
  const body = typeof bytes === "string"
    ? Uint8Array.from(atob(bytes.includes(",") ? bytes.slice(bytes.indexOf(",") + 1) : bytes), (char) => char.charCodeAt(0))
    : bytes;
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
