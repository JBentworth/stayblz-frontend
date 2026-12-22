import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { textFromLoadedPage } from "./catalogPageExtract";

const MIN_ZOOM = 1;
const MAX_ZOOM = 2.5;
const ZOOM_STEPS = [1, 1.5, 2, 2.5];

function clampZoom(value: number) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
}

function stepZoom(current: number, direction: 1 | -1) {
  if (direction > 0) return ZOOM_STEPS.find((step) => step > current + 0.01) ?? MAX_ZOOM;
  return [...ZOOM_STEPS].reverse().find((step) => step < current - 0.01) ?? MIN_ZOOM;
}

function shellTheme(): "dark" | "light" {
  return document.querySelector(".gx-shell")?.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function touchDistance(touches: TouchList) {
  const [a, b] = [touches[0], touches[1]];
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

/** Draws one catalog PDF page onto a canvas. Never uses an iframe. */
export function CatalogPdfCanvas({
  bytes,
  label,
  zoom,
  fitWidth,
  onText,
}: {
  bytes: Uint8Array;
  label: string;
  zoom: number;
  fitWidth: number;
  onText?: (text: string) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;
  const pageRef = useRef<{
    page: {
      getViewport: (opts: { scale: number }) => { width: number; height: number };
      getTextContent: () => Promise<{ items?: unknown[] }>;
      render: (opts: { canvas: HTMLCanvasElement; viewport: { width: number; height: number } }) => {
        cancel: () => void;
        promise: Promise<unknown>;
      };
    };
    destroy: () => Promise<void>;
    width: number;
    height: number;
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(0);

  useEffect(() => {
    let cancel = false;
    setFailed(false);
    setReady(0);
    void (async () => {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
      const task = pdfjs.getDocument({ data: bytes.slice() });
      const doc = await task.promise;
      if (cancel) {
        await task.destroy();
        return;
      }
      const page = await doc.getPage(1);
      const unscaled = page.getViewport({ scale: 1 });
      pageRef.current = {
        page: page as unknown as NonNullable<typeof pageRef.current>["page"],
        destroy: () => task.destroy(),
        width: unscaled.width,
        height: unscaled.height,
      };
      void textFromLoadedPage(page).then((text) => {
        if (!cancel && text) onTextRef.current?.(text);
      });
      setReady((value) => value + 1);
    })().catch(() => {
      if (!cancel) setFailed(true);
    });
    return () => {
      cancel = true;
      const current = pageRef.current;
      pageRef.current = null;
      void current?.destroy();
    };
  }, [bytes]);

  useEffect(() => {
    const host = hostRef.current;
    const loaded = pageRef.current;
    if (!host || !loaded || fitWidth < 40) return;
    const cssWidth = Math.max(240, fitWidth) * zoom;
    const cssHeight = cssWidth * (loaded.height / loaded.width);
    const existing = host.querySelector("canvas");
    if (existing) {
      existing.style.width = `${Math.round(cssWidth)}px`;
      existing.style.height = `${Math.round(cssHeight)}px`;
    }
    let cancel = false;
    let renderTask: { cancel: () => void; promise: Promise<unknown> } | null = null;
    const timer = window.setTimeout(() => {
      void (async () => {
        const dpr = Math.min(3, window.devicePixelRatio || 1);
        const maxEdge = 4096;
        const pixelScale = Math.min(dpr, maxEdge / cssWidth, maxEdge / cssHeight);
        const viewport = loaded.page.getViewport({ scale: cssWidth / loaded.width });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.floor(viewport.width * pixelScale));
        canvas.height = Math.max(1, Math.floor(viewport.height * pixelScale));
        canvas.style.width = `${Math.round(cssWidth)}px`;
        canvas.style.height = `${Math.round(cssHeight)}px`;
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", label);
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("Canvas unavailable");
        context.setTransform(pixelScale, 0, 0, pixelScale, 0, 0);
        renderTask = loaded.page.render({ canvas, viewport });
        await renderTask.promise;
        if (cancel || !hostRef.current) return;
        hostRef.current.replaceChildren(canvas);
      })().catch((error: unknown) => {
        if (cancel) return;
        if (error && typeof error === "object" && "name" in error && (error as { name: string }).name === "RenderingCancelledException") return;
        setFailed(true);
      });
    }, 40);
    return () => {
      cancel = true;
      window.clearTimeout(timer);
      renderTask?.cancel();
    };
  }, [label, zoom, fitWidth, ready]);

  if (failed) return <p className="lc-house">This catalog page could not be drawn. Open the original PDF to read it.</p>;
  return <div className="lc-pdf-canvas" ref={hostRef} />;
}

export function CatalogPdfToolbar({
  zoom,
  onZoomOut,
  onZoomIn,
  onFit,
  onExpand,
}: {
  zoom: number;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onFit: () => void;
  onExpand?: () => void;
}) {
  const percent = `${Math.round(zoom * 100)}%`;
  return (
    <div className="lc-pdf-toolbar gx-glass" role="toolbar" aria-label="Catalog page zoom">
      <button type="button" className="lc-pdf-tool" onClick={onZoomOut} disabled={zoom <= MIN_ZOOM} aria-label="Zoom out">
        −
      </button>
      <button type="button" className="lc-pdf-tool lc-pdf-zoom" onClick={onFit} aria-label={zoom <= 1 ? "Catalog page zoom Fit. Fit page" : `Catalog page zoom ${percent}. Fit page`}>
        {zoom <= 1 ? "Fit" : percent}
      </button>
      <button type="button" className="lc-pdf-tool" onClick={onZoomIn} disabled={zoom >= MAX_ZOOM} aria-label="Zoom in">
        +
      </button>
      {onExpand ? (
        <button type="button" className="lc-pdf-tool lc-pdf-expand" onClick={onExpand} aria-label="Expand catalog page">
          Expand
        </button>
      ) : null}
    </div>
  );
}

export function CatalogPdfReader({
  bytes,
  label,
  onExpand,
  onText,
  fitPage = false,
  zoomOpensExpand = false,
}: {
  bytes: Uint8Array;
  label: string;
  onExpand?: () => void;
  onText?: (text: string) => void;
  /** Draw the page at the column width and its full height, with no inner scroll box. */
  fitPage?: boolean;
  /** Phone and tablet: + opens the full-screen viewer instead of zooming inside the card. */
  zoomOpensExpand?: boolean;
}) {
  const readerRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [fitWidth, setFitWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);
  const lastTap = useRef(0);
  zoomRef.current = zoom;
  const openOnZoom = zoomOpensExpand && Boolean(onExpand);

  useEffect(() => {
    const reader = readerRef.current;
    const viewport = viewportRef.current;
    if (!reader) return;
    const measure = () => {
      const width = viewport?.clientWidth || reader.clientWidth;
      setFitWidth(Math.max(0, Math.floor(width)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(reader);
    if (viewport) observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || fitPage) return;

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 2) {
        pinch.current = { dist: touchDistance(event.touches), zoom: zoomRef.current };
      }
    };
    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length === 2 && pinch.current) {
        event.preventDefault();
        const next = clampZoom(pinch.current.zoom * (touchDistance(event.touches) / pinch.current.dist));
        setZoom(next);
      }
    };
    const onTouchEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) pinch.current = null;
      if (event.changedTouches.length === 1 && event.touches.length === 0) {
        const now = Date.now();
        if (now - lastTap.current < 280) {
          event.preventDefault();
          setZoom((current) => (current > 1.05 ? 1 : 2));
          lastTap.current = 0;
          return;
        }
        lastTap.current = now;
      }
    };

    viewport.addEventListener("touchstart", onTouchStart, { passive: true });
    viewport.addEventListener("touchmove", onTouchMove, { passive: false });
    viewport.addEventListener("touchend", onTouchEnd, { passive: false });
    return () => {
      viewport.removeEventListener("touchstart", onTouchStart);
      viewport.removeEventListener("touchmove", onTouchMove);
      viewport.removeEventListener("touchend", onTouchEnd);
    };
  }, [fitPage]);

  const shownZoom = fitPage && openOnZoom ? 1 : zoom;

  return (
    <div className={`lc-pdf-reader${fitPage ? " is-fit" : ""}`} ref={readerRef}>
      <CatalogPdfToolbar
        zoom={shownZoom}
        onZoomOut={() => setZoom((current) => stepZoom(current, -1))}
        onZoomIn={() => {
          if (openOnZoom) {
            onExpand?.();
            return;
          }
          setZoom((current) => stepZoom(current, 1));
        }}
        onFit={() => setZoom(1)}
        onExpand={onExpand}
      />
      <div
        className={`lc-pdf-viewport${shownZoom > 1 ? " is-zoomed" : ""}`}
        ref={viewportRef}
      >
        <div className="lc-pdf-sizer" style={{ width: `${Math.round(Math.max(fitWidth, 1) * shownZoom)}px` }}>
          {fitWidth > 0 ? <CatalogPdfCanvas bytes={bytes} label={label} zoom={shownZoom} fitWidth={fitWidth} onText={onText} /> : null}
        </div>
      </div>
    </div>
  );
}

export function CatalogPdfFullscreen({
  title,
  bytes,
  onClose,
}: {
  title: string;
  bytes: Uint8Array;
  onClose: () => void;
}) {
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="lc-pdf-full gx-layer"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lc-pdf-full-title"
      data-theme={shellTheme()}
    >
      <header className="lc-pdf-full-head">
        <h2 id="lc-pdf-full-title">{title}</h2>
        <button type="button" className="sl-close lc-pdf-full-close" onClick={onClose}>
          Close
        </button>
      </header>
      <div className="lc-pdf-full-body">
        <CatalogPdfReader bytes={bytes} label={title} />
      </div>
    </div>,
    document.body,
  );
}
