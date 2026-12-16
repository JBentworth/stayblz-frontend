import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { PayBundle } from "./contract";
import { moneyCents, dayLabel } from "../format";

/** Cover sheet for this mailing only. The signature image is not stored. */
export async function buildCoverSheet(bundle: PayBundle, fields: { label: string; value: string }[], signaturePng: string): Promise<Uint8Array> {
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
  line(bundle.raceName, true);
  line(bundle.deadlineLabel);
  line(`Payable to: ${bundle.payableTo || bundle.payeeName}`);
  line(`Payee: ${bundle.payeeName}`);
  for (const row of bundle.address) line(row);
  line(`Deadline: ${dayLabel(bundle.dueOn)}`);
  line(`Amount: ${moneyCents(bundle.amountCents)}`);
  if (bundle.certifiedMail) line("Send this by certified mail.");
  y -= 8;
  line("Form details", true);
  for (const field of fields) line(`${field.label}: ${field.value || "—"}`);
  if (signaturePng.startsWith("data:image/png")) {
    const bytes = Uint8Array.from(atob(signaturePng.split(",")[1] ?? ""), (char) => char.charCodeAt(0));
    const image = await doc.embedPng(bytes);
    page.drawImage(image, { x: 48, y: 80, width: 180, height: 60 });
    page.drawText("Signature for this form only", { x: 48, y: 64, size: 10, font, color: rgb(0.3, 0.3, 0.3) });
  }
  return doc.save();
}

export function downloadPdf(bytes: Uint8Array, filename: string) {
  const copy = new Uint8Array(bytes);
  const blob = new Blob([copy], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return url;
}
