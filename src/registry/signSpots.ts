import { PDFDocument } from "pdf-lib";

export type Signer = { who: string; owner: boolean };

const PAYMENT_MARK = /visa|master\s*card|\bmc[_ ]|amex|discover|american express/i;
const CARD_DATA = /card\s*number|ssn|social|tax id|cvv|cvc|billing zip|exp(?:iry|iration|\.?\s*date)/i;

/** Who signs a named AcroForm box. Owner spots are the filer's. Everyone else's stay blank. */
export function signerOf(name: string, formKey: string): Signer {
  const text = name.replace(/_/g, " ");
  if (/registrar|aqha authorization|aqha personnel/i.test(text)) return { who: "AQHA", owner: false };
  if (/cardholder/i.test(text)) return { who: "Cardholder", owner: true };
  if (/buyer/i.test(text)) return { who: "Buyer", owner: false };
  if (/stallion|sire owner/i.test(text)) return { who: "Stallion owner", owner: false };
  if (/breeding/i.test(text) && /dam|mare/i.test(text)) return { who: "Mare owner at breeding", owner: false };
  if (/seller/i.test(text)) return { who: "Seller", owner: /transfer/i.test(formKey) };
  if (/foaling/i.test(text) && /dam|mare/i.test(text)) return { who: "Mare owner at foaling", owner: /registration/i.test(formKey) };
  if (/sign|initial/i.test(text)) return { who: "You", owner: true };
  return { who: "You", owner: false };
}

/** Real signature boxes only. Payment brand checkboxes are named `visa_es_:signature` and are not spots. */
export function isSignatureField(name: string, fieldType?: string) {
  if (fieldType === "Btn" || fieldType === "Ch") return false;
  if (PAYMENT_MARK.test(name) && !/cardholder/i.test(name)) return false;
  if (CARD_DATA.test(name)) return false;
  if (/cardholder/i.test(name) && /sign/i.test(name)) return true;
  return fieldType === "Sig" || /sign|initial/i.test(name);
}

export type PdfRect = { page: number; x: number; y: number; width: number; height: number };

/** Draw the owner's signature image into the chosen boxes. Nothing is uploaded. */
export async function drawSignatures(bytes: Uint8Array, rects: PdfRect[], png: Uint8Array) {
  const pdf = await PDFDocument.load(bytes);
  try { pdf.getForm().flatten(); } catch { /* A form with no fields still receives the image. */ }
  const image = await pdf.embedPng(png);
  for (const rect of rects) {
    const page = pdf.getPages()[rect.page - 1];
    if (!page) continue;
    const padX = 6;
    const baseline = 1;
    const roomW = Math.max(8, rect.width - padX * 2);
    const roomH = Math.max(8, rect.height - baseline - 1);
    const scale = Math.min(roomW / image.width, roomH / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    page.drawImage(image, {
      x: rect.x + (rect.width - width) / 2,
      y: rect.y + baseline,
      width,
      height,
    });
  }
  return new Uint8Array(await pdf.save());
}
