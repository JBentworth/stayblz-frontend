import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { textFromPdfContent } from "./catalogPageText";

type PdfPage = {
  getTextContent: () => Promise<{ items?: unknown[] }>;
};

/** Read text from a page pdf.js already opened. This does not fetch the PDF again. */
export async function textFromLoadedPage(page: PdfPage): Promise<string> {
  try {
    return textFromPdfContent(await page.getTextContent());
  } catch {
    return "";
  }
}

/** Fallback when Analyze is tapped before the viewer has finished drawing. */
export async function extractCatalogPageText(bytes: Uint8Array): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument({ data: bytes.slice() });
  try {
    const doc = await task.promise;
    const page = await doc.getPage(1);
    return textFromPdfContent(await page.getTextContent());
  } finally {
    await task.destroy();
  }
}
