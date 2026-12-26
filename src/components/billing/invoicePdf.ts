import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { categoryLabel, channelLabel, clientCardFee, dateText, invoiceModeLabel, invoiceStatusLabel, isTestInvoice, methodLabel, money, offlineLabel, percent, testNote, type Invoice, type Payment } from "./billingApi";

/**
 * An invoice or receipt as a real PDF file, for the devices whose browser can't print a page (see PrintInvoice.tsx).
 * Shows what InvoiceView shows, in the same words: change one, change the other (tests/invoice-print.spec.ts compares
 * them). US Letter, as many pages as it needs. Loaded only when needed (pdf-lib is big).
 */

const PAGE = { width: 612, height: 792, margin: 48, bottom: 64 };
const RIGHT = PAGE.width - PAGE.margin;
const INK = rgb(0.043, 0.075, 0.141);
const SOFT = rgb(0.31, 0.37, 0.46);
const GREEN = rgb(0.043, 0.49, 0.361);
const RULE = rgb(0.8, 0.83, 0.87);

type Style = { size?: number; bold?: boolean; color?: typeof INK };
type Column = { title: string; x: number; width: number; right?: boolean };

/** The PDF fonts have no minus sign or special spaces, and can't show control or invisible characters. */
const tidy = (text: unknown) =>
  String(text ?? "")
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/\u2212/g, "-")
    .replace(/[\t\u00a0\u2000-\u200a\u202f]/g, " ")
    .replace(/(?!\n)[\p{Cc}\u200b\u200e\u200f\u2028-\u202e\ufeff]/gu, "");

/** Draws text down the page and starts a new page when the current one is full. */
class Sheet {
  page!: PDFPage;
  y = 0;
  private canvas: CanvasRenderingContext2D | null = null;
  private known: Set<number>;

  constructor(
    private doc: PDFDocument,
    private regular: PDFFont,
    private bold: PDFFont,
  ) {
    this.known = new Set(regular.getCharacterSet());
    this.newPage();
  }

  newPage() {
    this.page = this.doc.addPage([PAGE.width, PAGE.height]);
    this.y = PAGE.height - PAGE.margin;
  }
  /** Starts a new page when `height` doesn't fit on this one. True when it did. */
  ensure(height: number) {
    if (this.y - height >= PAGE.bottom) return false;
    this.newPage();
    return true;
  }
  rule(x = PAGE.margin, color = RULE) {
    this.page.drawLine({ start: { x, y: this.y }, end: { x: RIGHT, y: this.y }, thickness: 0.75, color });
  }

  /** A name in a script the PDF fonts don't have (e.g. Chinese, Polish, an emoji) is drawn by the browser instead. */
  private needsPicture(text: string) {
    return Array.from(text).some((c) => !this.known.has(c.codePointAt(0)!));
  }
  private pen(size: number, bold: boolean) {
    this.canvas ??= document.createElement("canvas").getContext("2d");
    if (this.canvas) this.canvas.font = `${bold ? "700" : "400"} ${size}px Helvetica, Arial, system-ui, sans-serif`;
    return this.canvas;
  }
  width(text: string, { size = 10, bold = false }: Style = {}) {
    if (this.needsPicture(text)) return this.pen(size, bold)?.measureText(text).width ?? 0;
    return (bold ? this.bold : this.regular).widthOfTextAtSize(text, size);
  }

  /** Breaks text into lines that fit, at spaces; a word that is too long on its own is cut. */
  wrap(value: unknown, max: number, style: Style = {}) {
    const lines: string[] = [];
    for (const paragraph of tidy(value).split("\n")) {
      let line = "";
      for (const word of paragraph.split(/ +/)) {
        const longer = line ? `${line} ${word}` : word;
        if (this.width(longer, style) <= max) {
          line = longer;
          continue;
        }
        if (line) lines.push(line);
        line = "";
        for (const char of Array.from(word)) {
          if (line && this.width(line + char, style) > max) {
            lines.push(line);
            line = "";
          }
          line += char;
        }
      }
      lines.push(line);
    }
    return lines;
  }

  /** One line at `x` (its right edge when `right`), `drop` points below the current position. */
  async put(value: unknown, x: number, drop: number, style: Style & { right?: boolean } = {}) {
    const text = tidy(value).replace(/\n/g, " ");
    if (!text) return;
    const { size = 10, bold = false, color = INK, right = false } = style;
    const width = this.width(text, style);
    const left = right ? x - width : x;
    const y = this.y - drop;
    if (!this.needsPicture(text)) {
      this.page.drawText(text, { x: left, y, size, font: bold ? this.bold : this.regular, color });
      return;
    }
    const sharp = 4;
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(width * sharp) + sharp * 2;
    canvas.height = Math.ceil(size * 1.5 * sharp);
    const pen = canvas.getContext("2d");
    if (!pen) throw new Error("This device can't draw the PDF.");
    pen.scale(sharp, sharp);
    pen.font = this.pen(size, bold)!.font;
    pen.fillStyle = `rgb(${[color.red, color.green, color.blue].map((c) => Math.round(c * 255)).join(",")})`;
    pen.fillText(text, 0, size * 1.1);
    const picture = await this.doc.embedPng(canvas.toDataURL("image/png"));
    this.page.drawImage(picture, { x: left, y: y - size * 0.4, width: canvas.width / sharp, height: canvas.height / sharp });
  }
}

const isReceipt = (invoice: Invoice) => invoice.status === "paid";
const kindWords = (invoice: Invoice) => (isReceipt(invoice) ? "Receipt" : invoice.status === "draft" ? "Draft invoice" : "Invoice");

const paymentWords = (p: Payment) =>
  [
    dateText(p.createdAt),
    p.channel === "offline" ? (offlineLabel[p.offlineKind ?? ""] ?? "Recorded") : [channelLabel[p.channel], methodLabel(p.method)].filter(Boolean).join(" · "),
    p.reference,
  ]
    .filter(Boolean)
    .join(" · ");

async function heading(sheet: Sheet, invoice: Invoice) {
  const status = invoiceStatusLabel(invoice);
  await sheet.put(kindWords(invoice).toUpperCase(), PAGE.margin, 10, { size: 9, bold: true, color: GREEN });
  await sheet.put(invoice.number ?? "Draft", PAGE.margin, 34, { size: 22, bold: true });
  await sheet.put(`${status.text} · ${invoiceModeLabel(invoice)}`, PAGE.margin, 50, { size: 10, bold: true, color: SOFT });
  const dates: [string, string | null][] = [
    ["Issued", invoice.issuedAt],
    ["Due", invoice.status !== "paid" ? invoice.dueOn : null],
    ["Paid", invoice.paidAt],
    ["Cancelled", invoice.voidedAt],
    ["Written off", invoice.writtenOffAt ?? null],
  ];
  let drop = 10;
  for (const [label, at] of dates) {
    if (!at) continue;
    await sheet.put(label, RIGHT - 90, drop, { size: 9, color: SOFT, right: true });
    await sheet.put(dateText(at), RIGHT, drop, { bold: true, right: true });
    drop += 15;
  }
  sheet.y -= Math.max(50, drop - 15) + 24;
}

async function parties(sheet: Sheet, invoice: Invoice) {
  const to = invoice.billTo ?? {};
  const half = (RIGHT - PAGE.margin - 24) / 2;
  const sides: { x: number; title: string; name: string; rest: (string | undefined)[] }[] = [
    { x: PAGE.margin, title: "FROM", name: invoice.from?.name || invoice.stableName || "Stayblz", rest: [invoice.from?.email, invoice.from?.phone] },
    {
      x: PAGE.margin + half + 24,
      title: "BILL TO",
      name: to.name || "—",
      rest: [to.company, to.email, to.line1, to.city || to.postal ? [to.city, to.region, to.postal].filter(Boolean).join(", ") : ""],
    },
  ];
  let deepest = 0;
  for (const side of sides) {
    await sheet.put(side.title, side.x, 0, { size: 8.5, bold: true, color: SOFT });
    let drop = 16;
    for (const line of sheet.wrap(side.name, half, { bold: true })) {
      await sheet.put(line, side.x, drop, { bold: true });
      drop += 14;
    }
    for (const text of side.rest) {
      if (!text) continue;
      for (const line of sheet.wrap(text, half)) {
        await sheet.put(line, side.x, drop);
        drop += 14;
      }
    }
    deepest = Math.max(deepest, drop);
  }
  sheet.y -= deepest + 12;
}

async function lineTable(sheet: Sheet, invoice: Invoice) {
  const lines = invoice.lines ?? [];
  const showHorse = lines.some((l) => l.horseName);
  const showShare = lines.some((l) => l.shareBps !== null && l.shareBps !== undefined);
  const rows = lines.map((l) => ({
    description: l.description,
    about: [categoryLabel[l.category] ?? l.category, l.serviceOn ? dateText(l.serviceOn) : "", l.taxable ? "Taxed" : ""].filter(Boolean).join(" · "),
    horse: l.horseName,
    numbers: [
      Number(l.quantity).toLocaleString(undefined, { maximumFractionDigits: 2 }),
      money(l.unit),
      ...(showShare ? [l.shareBps ? percent(l.shareBps) : "100%"] : []),
      money(l.amount),
    ],
  }));
  const titles = ["QTY", "PRICE", ...(showShare ? ["SHARE"] : []), "AMOUNT"];
  // Number columns are as wide as their longest number; the description gets the rest.
  const small = { size: 8.5, bold: true, color: SOFT };
  const numbers: Column[] = [];
  let edge = RIGHT;
  for (let i = titles.length - 1; i >= 0; i--) {
    const width = Math.max(sheet.width(titles[i], small), ...rows.map((r) => sheet.width(tidy(r.numbers[i])))) + 16;
    numbers.unshift({ title: titles[i], x: edge, width, right: true });
    edge -= width;
  }
  const horse: Column | null = showHorse ? { title: "HORSE", x: edge - 104, width: 100 } : null;
  const description: Column = { title: "DESCRIPTION", x: PAGE.margin, width: (horse ? horse.x - 10 : edge) - PAGE.margin };

  const head = async () => {
    for (const column of [description, ...(horse ? [horse] : []), ...numbers]) await sheet.put(column.title, column.x, 0, { ...small, right: column.right });
    sheet.y -= 8;
    sheet.rule(PAGE.margin, SOFT);
  };
  sheet.ensure(60);
  await head();
  for (const row of rows) {
    const words = sheet.wrap(row.description, description.width, { bold: true });
    const about = sheet.wrap(row.about, description.width, { size: 8.5 });
    const horseLines = horse ? sheet.wrap(row.horse, horse.width) : [];
    const height = Math.max(words.length * 13 + about.length * 11, horseLines.length * 13) + 14;
    if (sheet.ensure(height)) {
      sheet.y -= 8;
      await head();
    }
    for (const [i, line] of words.entries()) await sheet.put(line, description.x, 16 + i * 13, { bold: true });
    for (const [i, line] of about.entries()) await sheet.put(line, description.x, 16 + words.length * 13 + i * 11 - 1, { size: 8.5, color: SOFT });
    if (horse) for (const [i, line] of horseLines.entries()) await sheet.put(line, horse.x, 16 + i * 13);
    for (const [i, column] of numbers.entries()) await sheet.put(row.numbers[i], column.x, 16, { right: true });
    sheet.y -= height;
    sheet.rule();
  }
}

async function totals(sheet: Sheet, invoice: Invoice) {
  const rows: [string, string, ("total" | "due")?][] = [["Subtotal", money(invoice.subtotal)]];
  if (invoice.discount > 0) rows.push([`Discount${invoice.couponCode ? ` (${invoice.couponCode})` : ""}`, `-${money(invoice.discount)}`]);
  if (invoice.tax > 0) rows.push([`Tax (${percent(invoice.taxRateBps)})`, money(invoice.tax)]);
  rows.push(["Total", money(invoice.total), "total"]);
  if (invoice.paid > 0) rows.push(["Paid", `-${money(invoice.paid)}`]);
  if (invoice.refunded > 0) rows.push(["Refunded", money(invoice.refunded)]);
  if (invoice.status === "open") rows.push(["Amount due", money(invoice.due), "due"]);
  // Kept together: a total never sits alone on the next page.
  sheet.ensure(rows.length * 22 + 12);
  sheet.y -= 4;
  const left = RIGHT - 240;
  for (const [label, amount, strong] of rows) {
    if (strong) {
      sheet.y -= 6;
      sheet.rule(left);
    }
    const size = strong === "due" ? 14 : strong ? 11 : 10;
    await sheet.put(label, left, 16, { bold: !!strong, color: strong ? INK : SOFT });
    await sheet.put(amount, RIGHT, 16, { size, bold: !!strong, color: strong === "due" ? GREEN : INK, right: true });
    sheet.y -= strong ? 20 : 16;
  }
  sheet.y -= 14;
}

async function paragraph(sheet: Sheet, text: string, style: Style = {}) {
  for (const line of sheet.wrap(text, RIGHT - PAGE.margin, style)) {
    sheet.ensure(16);
    await sheet.put(line, PAGE.margin, 11, style);
    sheet.y -= 14;
  }
  sheet.y -= 8;
}

async function paymentList(sheet: Sheet, invoice: Invoice) {
  const payments = (invoice.payments ?? []).filter((p) => p.status !== "pending");
  if (!payments.length) return;
  sheet.ensure(50);
  await sheet.put("Payments", PAGE.margin, 12, { size: 11, bold: true });
  sheet.y -= 20;
  for (const p of payments) {
    const status = p.status === "succeeded" ? "Paid" : p.status === "processing" ? "Clearing" : "Failed";
    const fee = p.status === "succeeded" ? clientCardFee(p) : null;
    const notes = [
      p.status === "failed" ? p.failureMessage : "",
      fee ? `Invoice ${money(fee.invoiceAmount)} · Card processing fee ${money(fee.fee)} · Total ${money(fee.total)}` : "",
      p.refunded > 0 ? `Refunded ${money(p.refunded)}` : "",
    ].filter(Boolean);
    const amount = `${status}   ${money(p.amount)}`;
    const room = RIGHT - PAGE.margin - sheet.width(tidy(amount), { bold: true }) - 20;
    const words = sheet.wrap(paymentWords(p), room);
    const small = notes.flatMap((note) => sheet.wrap(note, RIGHT - PAGE.margin, { size: 8.5 }));
    sheet.ensure(words.length * 13 + small.length * 11 + 6);
    await sheet.put(amount, RIGHT, 11, { bold: true, right: true });
    for (const line of words) {
      await sheet.put(line, PAGE.margin, 11);
      sheet.y -= 13;
    }
    for (const line of small) {
      await sheet.put(line, PAGE.margin, 9, { size: 8.5, color: SOFT });
      sheet.y -= 11;
    }
    sheet.y -= 6;
  }
  sheet.y -= 4;
}

/** The finished file, e.g. "Invoice-BR-0007.pdf". Never says what Stayblz keeps: a stable may send it to its client. */
export async function invoicePdf(invoice: Invoice): Promise<File> {
  const doc = await PDFDocument.create();
  const sheet = new Sheet(doc, await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold));
  const title = invoice.number ? `${kindWords(invoice)} ${invoice.number}` : kindWords(invoice);
  doc.setTitle(title, { showInWindowTitleBar: true });
  doc.setAuthor(invoice.from?.name || invoice.stableName || "Stayblz");
  doc.setCreator("Stayblz");
  doc.setLanguage("en-US");

  await heading(sheet, invoice);
  await parties(sheet, invoice);
  await lineTable(sheet, invoice);
  await totals(sheet, invoice);
  if (invoice.memo) await paragraph(sheet, invoice.memo);
  if (invoice.status === "uncollectible" && invoice.writeOffReason?.trim()) await paragraph(sheet, `Write-off note ${invoice.writeOffReason.trim()}`);
  if (invoice.periodStart && invoice.periodEnd) await paragraph(sheet, `Covers ${dateText(invoice.periodStart)} to ${dateText(invoice.periodEnd)}.`, { color: SOFT });
  await paymentList(sheet, invoice);
  if (isTestInvoice(invoice)) await paragraph(sheet, testNote(invoice), { size: 8.5, color: SOFT });

  const pages = doc.getPages();
  for (const [i, page] of pages.entries()) {
    sheet.page = page;
    sheet.y = 36;
    await sheet.put(title, PAGE.margin, 0, { size: 8.5, color: SOFT });
    await sheet.put(`Page ${i + 1} of ${pages.length}`, RIGHT, 0, { size: 8.5, color: SOFT, right: true });
  }

  const bytes = await doc.save();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new File([copy], `${title.replace(/[^\w-]+/g, "-")}.pdf`, { type: "application/pdf" });
}
