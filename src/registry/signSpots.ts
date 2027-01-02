import { PDFDocument } from "pdf-lib";

export type Signer = { who: string; owner: boolean };

const PAYMENT_MARK = /visa|master\s*card|\bmc[_ ]|amex|discover|american express/i;
const CARD_DATA = /card\s*number|ssn|social|tax id|cvv|cvc|billing zip|exp(?:iry|iration|\.?\s*date)/i;
const NOT_A_SPOT = /please sign here|signature may be used|who must sign|must sign the|by signing|required signatory|signatures needed/i;

/** Who signs a named AcroForm box or a printed signature label. Owner spots are the filer's. */
export function signerOf(name: string, formKey: string): Signer {
  const text = name.replace(/_/g, " ");
  if (/registrar|aqha authorization|aqha personnel/i.test(text)) return { who: "AQHA", owner: false };
  if (/cardholder/i.test(text)) return { who: "Cardholder", owner: true };
  if (/buyer/i.test(text)) return { who: "Buyer", owner: false };
  if (/lessee/i.test(text)) return { who: "Lessee", owner: false };
  if (/secondary party/i.test(text)) return { who: "Secondary party", owner: false };
  if (/stallion|sire owner/i.test(text)) return { who: "Stallion owner", owner: /stallion_breeding/i.test(formKey) };
  if (/breeding/i.test(text) && /dam|mare/i.test(text)) return { who: "Mare owner at breeding", owner: false };
  if (/seller/i.test(text)) return { who: "Seller", owner: /transfer/i.test(formKey) };
  if (/foaling/i.test(text) && /dam|mare/i.test(text)) return { who: "Mare owner at foaling", owner: /registration_application/i.test(formKey) };
  if (/dam at\b/i.test(text) && /owner|lessee|authorized/i.test(text) && !/foaling/i.test(text)) {
    return { who: "Mare owner at breeding", owner: false };
  }
  if (/person agreeing to pay/i.test(text)) return { who: "You", owner: true };
  if (/sign|initial|owner|authorized agent|recorded owner|record owner/i.test(text)) return { who: "You", owner: true };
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

/** Printed signature captions on AQHA forms that often have no AcroForm widget. */
export function isPrintedSignatureLabel(text: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean || NOT_A_SPOT.test(clean)) return false;
  return /\bsignature\b/i.test(clean);
}

export type PdfRect = { page: number; x: number; y: number; width: number; height: number };

export type PrintedSignature = {
  label: string;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Place a signature box on the line that sits just above a printed caption. */
export function printedSignatureRect(item: PrintedSignature): PdfRect {
  const width = Math.max(180, Math.min(340, item.width + 48));
  return {
    page: item.page,
    x: item.x,
    y: item.y + Math.max(item.height, 8),
    width,
    height: 18,
  };
}

export function spotsOverlap(a: PdfRect, b: PdfRect) {
  if (a.page !== b.page) return false;
  const ax2 = a.x + a.width;
  const ay2 = a.y + a.height;
  const bx2 = b.x + b.width;
  const by2 = b.y + b.height;
  const overlapX = Math.min(ax2, bx2) - Math.max(a.x, b.x);
  const overlapY = Math.min(ay2, by2) - Math.max(a.y, b.y);
  if (overlapX > 12 && overlapY > 4) return true;
  return Math.abs(a.y - b.y) < 22 && Math.abs(a.x - b.x) < 90;
}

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
