import { useEffect, useRef, useState } from "react";
import { loadPdfJs } from "../../registry/pdfWorker";
import type { GeneratedCatalogPage } from "../../horses/generatedCatalog";

/** The printed sale-book page beside a recreation. Example fixtures stay labeled. */
export default function PrintedCatalogPage({ page, example = false }: { page: GeneratedCatalogPage; example?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const url = page.officialUrl;
    if (!url) return;
    let live = true;
    const canvas = canvasRef.current;
    void (async () => {
      try {
        const response = await fetch(url);
        if (!response.ok) return;
        const bytes = new Uint8Array(await response.arrayBuffer());
        const pdfjs = await loadPdfJs();
        const doc = await pdfjs.getDocument({ data: bytes }).promise;
        const pdfPage = await doc.getPage(1);
        const viewport = pdfPage.getViewport({ scale: 1.15 });
        if (!live || !canvas) return;
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const context = canvas.getContext("2d");
        if (!context) return;
        await pdfPage.render({ canvas, canvasContext: context, viewport }).promise;
        if (live) setDrawn(true);
      } catch {
        if (live) setDrawn(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [page.officialUrl]);

  return (
    <section className="sc-printed-page gx-glass" aria-labelledby="sc-printed-title">
      <h2 id="sc-printed-title">Printed sale catalog</h2>
      {example ? <p className="sc-example-note" role="note">Example data</p> : null}
      <canvas ref={canvasRef} className="sc-printed-canvas" hidden={!drawn} />
      {!drawn && page.printedText ? <pre className="sc-printed-text">{page.printedText}</pre> : null}
      {!drawn && !page.printedText ? <p>The printed page is the official catalog PDF.</p> : null}
    </section>
  );
}
