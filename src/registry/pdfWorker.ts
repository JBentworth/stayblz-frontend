/** Same-origin worker file copied from pdfjs-dist. Absolute so nested horse routes cannot load index.html. */
export const PDF_WORKER_SRC = "/pdf.worker.min.mjs";

export const PDF_PREP_TIMEOUT_MS = 15_000;
export const PDF_RENDER_TIMEOUT_MS = 15_000;

type PdfJs = typeof import("pdfjs-dist");

let loading: Promise<PdfJs> | null = null;

function appleTouchDevice() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/iP(hone|ad|od)/.test(ua)) return true;
  return navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
}

function standalonePwa() {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia("(display-mode: standalone)").matches;
}

/** iOS Safari and Home Screen PWAs are more reliable with pdf.js on the page thread. */
export function useMainThreadPdfWorker() {
  return appleTouchDevice() || (standalonePwa() && appleTouchDevice());
}

export function pdfWorkerSrc() {
  if (typeof window === "undefined") return PDF_WORKER_SRC;
  return new URL(PDF_WORKER_SRC, window.location.origin).href;
}

/**
 * Load pdf.js with a worker URL that stays on this origin from any route.
 * On iPhone / iPad / iOS PWA, import the worker module onto the page thread so
 * a blocked or silent module worker cannot hang Step 9.
 */
export function loadPdfJs(): Promise<PdfJs> {
  if (!loading) {
    loading = (async () => {
      const pdfjs = await import("pdfjs-dist");
      const src = pdfWorkerSrc();
      pdfjs.GlobalWorkerOptions.workerSrc = src;
      if (useMainThreadPdfWorker()) {
        try {
          await import(/* @vite-ignore */ src);
        } catch {
          // WorkerSrc still points at the same-origin file if the main-thread import fails.
        }
      }
      return pdfjs;
    })();
  }
  return loading;
}

export function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        window.clearTimeout(timer);
        reject(error);
      },
    );
  });
}
