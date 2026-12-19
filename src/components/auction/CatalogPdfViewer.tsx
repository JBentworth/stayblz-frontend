import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

/** Draws one catalog PDF page onto a canvas. Never uses an iframe. */
export function CatalogPdfCanvas({ bytes, label }: { bytes: Uint8Array; label: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancel = false;
    setFailed(false);
    void (async () => {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
      const task = pdfjs.getDocument({ data: bytes.slice() });
      const doc = await task.promise;
      if (cancel || !hostRef.current) {
        await task.destroy();
        return;
      }
      hostRef.current.replaceChildren();
      const page = await doc.getPage(1);
      const unscaled = page.getViewport({ scale: 1 });
      let width = hostRef.current.clientWidth;
      for (let tries = 0; width < 40 && tries < 8; tries += 1) {
        await new Promise((resolve) => window.requestAnimationFrame(() => resolve(undefined)));
        width = hostRef.current?.clientWidth ?? 0;
      }
      width = Math.max(240, width);
      const scale = width / unscaled.width;
      const viewport = page.getViewport({ scale });
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width * ratio);
      canvas.height = Math.floor(viewport.height * ratio);
      canvas.style.width = "100%";
      canvas.style.height = "auto";
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", label);
      hostRef.current.appendChild(canvas);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas unavailable");
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      await page.render({ canvas, viewport }).promise;
      await task.destroy();
    })().catch(() => {
      if (!cancel) setFailed(true);
    });
    return () => {
      cancel = true;
    };
  }, [bytes, label]);

  if (failed) return <p className="lc-house">This catalog page could not be drawn. Open the original PDF to read it.</p>;
  return <div className="lc-pdf-canvas" ref={hostRef} />;
}

export function CatalogPdfPinch({ children }: { children: ReactNode }) {
  const [scale, setScale] = useState(1);
  const start = useRef<{ dist: number; scale: number } | null>(null);
  function distance(event: React.TouchEvent) {
    const [a, b] = [event.touches[0], event.touches[1]];
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  }
  return (
    <div
      className="lc-pdf-pinch"
      onTouchStart={(event) => {
        if (event.touches.length === 2) start.current = { dist: distance(event), scale };
      }}
      onTouchMove={(event) => {
        if (event.touches.length === 2 && start.current) {
          const next = start.current.scale * (distance(event) / start.current.dist);
          setScale(Math.min(3, Math.max(1, next)));
        }
      }}
      onTouchEnd={() => {
        start.current = null;
      }}
    >
      <div style={{ transform: `scale(${scale})`, transformOrigin: "top center" }}>{children}</div>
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
      data-theme={document.querySelector(".gx-shell")?.getAttribute("data-theme") === "dark" ? "dark" : "light"}
    >
      <header className="lc-pdf-full-head">
        <h2 id="lc-pdf-full-title">{title}</h2>
        <button type="button" className="sl-close" onClick={onClose}>
          Close
        </button>
      </header>
      <div className="lc-pdf-full-body">
        <CatalogPdfPinch>
          <CatalogPdfCanvas bytes={bytes} label={title} />
        </CatalogPdfPinch>
      </div>
    </div>,
    document.body,
  );
}
