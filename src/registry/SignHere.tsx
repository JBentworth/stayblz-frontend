import { useEffect, useRef, useState } from "react";
import { ApiError } from "../api";
import { inkNote, signatureMode } from "./aqhaSignature";
import { bytesFromDataUrl } from "./dataUrlBytes";
import { documentCenterApi, type SavedSignature } from "./documentCenterApi";
import { loadPdfJs, PDF_RENDER_TIMEOUT_MS, withTimeout } from "./pdfWorker";
import { cardholderStampRect, drawSignatures, isPrintedSignatureLabel, isSignatureField, printedSignatureRect, roleLabel, signerOf, spotsOverlap, type PdfRect } from "./signSpots";
import type { RegistryForm } from "./documentCenterApi";

type Spot = {
  id: string;
  name: string;
  who: string;
  owner: boolean;
  page: number;
  left: number;
  top: number;
  width: number;
  height: number;
  pageWidth: number;
  pageHeight: number;
  rect: PdfRect;
};

const MEMORY_KEY = "stayblz.signature";
const NO_LISTED_SPOTS: NonNullable<RegistryForm["signatureSpots"]> = [];

/**
 * Highlights every signature box on the owner's PDF copy.
 * A drawn or typed signature stays in memory unless they opt in to this device.
 * It is written only onto that PDF in the browser.
 */
export default function SignHere({
  formKey,
  bytes,
  prepError = "",
  onRetryPrep,
  signaturesRequired = 1,
  signatureSpots = NO_LISTED_SPOTS,
  pdfFinal = false,
  onInk,
  onUploaded,
  onStamped,
  onRoster,
  onContinue,
  onApplySaved,
}: {
  formKey: string;
  bytes: Uint8Array | null;
  prepError?: string;
  onRetryPrep?: () => void;
  signaturesRequired?: number;
  signatureSpots?: RegistryForm["signatureSpots"];
  pdfFinal?: boolean;
  onInk: () => void;
  onUploaded: () => void;
  onStamped: (bytes: Uint8Array) => void;
  onRoster?: (rows: { who: string; signed: boolean }[]) => void;
  onContinue: () => void;
  onApplySaved?: () => Promise<Uint8Array | null>;
}) {
  const mode = signatureMode(formKey, "AQHA");
  const [spots, setSpots] = useState<Spot[]>([]);
  const [placed, setPlaced] = useState<string[]>([]);
  const [shown, setShown] = useState<Uint8Array | null>(bytes);
  const [png, setPng] = useState("");
  const [typedName, setTypedName] = useState("");
  const [busy, setBusy] = useState(false);
  const [focusId, setFocusId] = useState("");
  const [whole, setWhole] = useState(true);
  const [saved, setSaved] = useState<SavedSignature | null>(null);
  const [schemaPending, setSchemaPending] = useState(false);
  const [signNote, setSignNote] = useState("");
  const [renderError, setRenderError] = useState("");
  useEffect(() => { setShown(bytes); setRenderError(""); }, [bytes]);
  useEffect(() => {
    const dock = document.querySelector(".fw-sign > .fw-dock") as HTMLElement | null;
    const sign = dock?.closest(".fw-sign") as HTMLElement | null;
    if (!dock || !sign) return;
    const apply = () => sign.style.setProperty("--fw-dock-h", `${dock.offsetHeight}px`);
    apply();
    const watch = new ResizeObserver(apply);
    watch.observe(dock);
    return () => watch.disconnect();
  }, [mode]);

  const ownerSpots = spots.filter((spot) => spot.owner);
  const spotKey = (spot: Spot) => `${spot.page}|${spot.who}|${Math.round(spot.rect.x)}|${Math.round(spot.rect.y)}`;
  const isPlaced = (spot: Spot) => placed.includes(spot.id) || placed.includes(spotKey(spot));
  useEffect(() => {
    onRoster?.(spots.map((spot) => ({ who: spot.who, signed: isPlaced(spot) })));
  }, [spots, placed, onRoster]);
  useEffect(() => {
    let live = true;
    documentCenterApi.getSignature().then((row) => {
      if (!live) return;
      setSchemaPending(row.pending);
      setSaved(row.signature);
      if (row.signature?.method === "drawn" && row.signature.pngBase64) {
        const raw = row.signature.pngBase64;
        setPng(raw.startsWith("data:") ? raw : `data:image/png;base64,${raw}`);
      }
      if (row.signature?.method === "typed" && row.signature.typedName) setTypedName(row.signature.typedName);
    }).catch((error) => {
      if (!live) return;
      if (error instanceof ApiError && error.code === "schema_pending") setSchemaPending(true);
      else setSignNote(error instanceof ApiError ? error.message : "The saved signature could not be loaded. Try again.");
    });
    return () => {
      live = false;
    };
  }, []);
  const others = [...new Set(spots.filter((spot) => !spot.owner).map((spot) => spot.who))];
  const need = Math.max(1, signaturesRequired);
  const ownerSigned = ownerSpots.filter((spot) => isPlaced(spot)).length;
  const signed = spots.filter((spot) => isPlaced(spot)).length;
  const ready = (ownerSpots.length > 0 && ownerSigned === ownerSpots.length) || (ownerSpots.length === 0 && signed >= need);
  const markSigned = (rows: Spot[]) => rows.flatMap((spot) => [spot.id, spotKey(spot)]);
  const stampRects = (rows: Spot[]) => rows.map((spot) => (/cardholder/i.test(spot.who) || /cardholder/i.test(spot.name) ? cardholderStampRect(spot.rect) : spot.rect));

  function zoomToggle() {
    if (whole) {
      const mine = spots.find((spot) => spot.owner) ?? spots[0];
      if (!mine) return;
      setWhole(false);
      setFocusId(mine.id);
      return;
    }
    setWhole(true);
    setFocusId("");
  }

  async function placeAll() {
    if (!png || !shown || busy) return;
    setBusy(true);
    setSignNote("");
    try {
      if (pdfFinal) {
        const next = onApplySaved ? await onApplySaved() : shown;
        if (!next) {
          setSignNote("The signed form could not be prepared. Try again.");
          return;
        }
        setShown(next);
        setPlaced(markSigned(ownerSpots));
        onStamped(next);
        return;
      }
      const raw = bytesFromDataUrl(png);
      const next = await drawSignatures(shown, stampRects(ownerSpots), raw);
      setShown(next);
      setPlaced(markSigned(ownerSpots));
      onStamped(next);
    } catch {
      setSignNote("The signature could not be placed on this form. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function applySaved() {
    if (busy) return;
    setBusy(true);
    setSignNote("");
    try {
      if (onApplySaved) {
        const next = await onApplySaved();
        if (next) {
          setShown(next);
          setPlaced(markSigned(ownerSpots));
          onStamped(next);
          return;
        }
      }
      if (pdfFinal) {
        setSignNote("The signed form could not be prepared. Try again.");
        return;
      }
      const drawn = saved?.method === "drawn" && saved.pngBase64
        ? (saved.pngBase64.startsWith("data:") ? saved.pngBase64 : `data:image/png;base64,${saved.pngBase64}`)
        : png || (saved?.typedName ? typedSignaturePng(saved.typedName) : "");
      if (drawn && shown && ownerSpots.length) {
        const raw = bytesFromDataUrl(drawn);
        const next = await drawSignatures(shown, stampRects(ownerSpots), raw);
        setShown(next);
        setPlaced(markSigned(ownerSpots));
        onStamped(next);
        if (onApplySaved) void onApplySaved();
      } else {
        setSignNote("The saved signature is still loading. Try again in a moment.");
      }
    } catch (error) {
      setSignNote(error instanceof ApiError ? error.message : "The saved signature could not be applied.");
    } finally {
      setBusy(false);
    }
  }

  async function saveCurrent() {
    setSignNote("");
    try {
      const row = png
        ? await documentCenterApi.saveSignature({ method: "drawn", pngBase64: png })
        : typedName.trim()
          ? await documentCenterApi.saveSignature({ method: "typed", typedName: typedName.trim() })
          : null;
      if (!row) return;
      setSchemaPending(row.pending);
      setSaved(row.signature);
      if (row.signature) setSignNote("Signature saved. You can tap Sign with saved signature on the next form.");
    } catch (error) {
      if (error instanceof ApiError && error.code === "schema_pending") {
        setSchemaPending(true);
        return;
      }
      setSignNote(error instanceof ApiError ? error.message : "The signature could not be saved.");
    }
  }

  async function clearSaved() {
    setSignNote("");
    try {
      const row = await documentCenterApi.clearSignature();
      setSchemaPending(row.pending);
      setSaved(null);
    } catch (error) {
      if (error instanceof ApiError && error.code === "schema_pending") {
        setSchemaPending(true);
        setSaved(null);
        return;
      }
      setSignNote(error instanceof ApiError ? error.message : "The signature could not be cleared.");
    }
  }

  const dock = mode === "digital" ? (
    <div className="fw-dock">
      {saved && !ready ? (
        <button type="button" className="cm-btn cm-btn-primary fw-primary" disabled={busy || ownerSpots.length === 0} onClick={() => void applySaved()}>Sign with saved signature</button>
      ) : null}
      {!ready ? (
        <button type="button" className="cm-btn cm-btn-primary fw-primary" disabled={!png || busy || ownerSpots.length === 0} onClick={() => void placeAll()}>Sign all my spots</button>
      ) : (
        <button type="button" className="cm-btn cm-btn-primary fw-primary" onClick={onContinue}>Continue</button>
      )}
    </div>
  ) : (
    <div className="fw-dock">
      <label className="cm-btn cm-btn-primary">
        Snap or upload the signed form
        <input className="dc-file" type="file" accept="image/*,application/pdf" capture="environment" aria-label="Signed form" onChange={(event) => { if (event.target.files?.[0]) onUploaded(); }} />
      </label>
      <button type="button" className="cm-btn" onClick={onInk}>Print and sign in ink</button>
    </div>
  );

  return (
    <div className={`fw-screen fw-sign${mode === "digital" ? " is-pad" : ""}`}>
      <div className="fw-sign-scroll">
      <div className="fw-sign-main">
        <div className="fw-photo-head">
          <h3>Sign here</h3>
        </div>
        <p className="care-note">{mode === "digital" ? "One signature is enough. Tap Sign with saved signature or Sign all my spots. Other people's spots stay blank." : inkNote(formKey)}</p>
        {schemaPending && <p className="care-note">Saved signatures will be available after the next Stayblz update. You can still sign this form now.</p>}
        {signNote && (
          <div className="fw-send-fail" role="alert">
            <p>{signNote}</p>
            {/try again/i.test(signNote) && onRetryPrep ? <button type="button" className="cm-btn cm-btn-primary" onClick={onRetryPrep}>Try again</button> : null}
          </div>
        )}
        {(prepError || renderError) && (
          <div className="fw-send-fail" role="alert">
            <p>{prepError || renderError}</p>
            {onRetryPrep && <button type="button" className="cm-btn cm-btn-primary" onClick={onRetryPrep}>Try again</button>}
          </div>
        )}
        <p className="fw-zoom-hint">Tap a name to zoom to that signature line.</p>
        {shown ? (
          <div className="fw-sign-frame">
            <p className="fw-sign-caption">Each line below is a signature. The highlight sits on that line.</p>
            <SignSheet bytes={shown} formKey={formKey} signatureSpots={signatureSpots} placed={placed} focusId={whole ? "" : focusId} onSpots={setSpots} onError={setRenderError} />
          </div>
        ) : prepError ? (
          <div className="fw-sign-frame" role="status">The form preview will appear after Try again.</div>
        ) : <div className="jc-skel fw-sign-frame" role="status">Preparing the form…</div>}
      </div>
      <div className="fw-sign-side">
      <span className="fw-count" role="status">{signed} of {Math.max(spots.length, signed)} signed</span>
      {!!spots.length && (
        <div className="fw-sign-labels" role="group" aria-label="Signature spots">
          {spots.map((spot) => (
            <button key={spot.id} type="button" className="fw-card" aria-pressed={!whole && focusId === spot.id} onClick={() => { setWhole(false); setFocusId(spot.id); }}>
              <strong>{spot.who}</strong>
              <small>{spot.owner ? "Your spot" : "Someone else signs"}</small>
            </button>
          ))}
        </div>
      )}
      <button type="button" className="cm-btn fw-zoom-toggle" aria-pressed={whole} onClick={() => zoomToggle()}>{whole ? "Zoom to my line" : "Show whole form"}</button>
      {!!others.length && <p className="care-note">{others.join(" and ")} {others.length === 1 ? "signs" : "sign"} their own spots. Those stay blank.</p>}
      {mode === "digital" ? (
        <>
          <div className="fw-sign-list" role="list" aria-label="Your signature spots">
            {ownerSpots.map((spot) => <span key={spot.id} className="fw-role-chip" role="listitem">{spot.who}</span>)}
          </div>
          {saved && (
            <p className="care-note">Saved signature: {saved.method === "typed" ? saved.typedName : "Drawn signature"}.</p>
          )}
          <SignaturePad initialTyped={typedName} onChange={setPng} onTyped={setTypedName} />
          <div className="fw-pad-actions">
            <button type="button" className="cm-btn" disabled={!png && !typedName.trim()} onClick={() => void saveCurrent()}>Save signature</button>
            <button type="button" className="cm-btn" disabled={!saved} onClick={() => void clearSaved()}>Clear saved signature</button>
          </div>
          <button type="button" className="cm-btn" onClick={onInk}>Print and sign in ink</button>
        </>
      ) : null}
      </div>
      </div>
      {dock}
    </div>
  );
}

function SignSheet({ bytes, formKey, signatureSpots = NO_LISTED_SPOTS, placed, focusId, onSpots, onError }: { bytes: Uint8Array; formKey: string; signatureSpots?: RegistryForm["signatureSpots"]; placed: string[]; focusId: string; onSpots: (spots: Spot[]) => void; onError: (message: string) => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const spotsRef = useRef<Spot[]>([]);
  const onSpotsRef = useRef(onSpots);
  const onErrorRef = useRef(onError);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const sizeRef = useRef({ w: 0, h: 0 });
  onSpotsRef.current = onSpots;
  onErrorRef.current = onError;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const frame = (host.closest(".fw-sign-frame") ?? host) as HTMLElement;
    const watchTarget = (frame.closest(".fw-sign") ?? frame) as HTMLElement;
    const watch = new ResizeObserver(() => {
      const next = cardInner(frame);
      const prev = sizeRef.current;
      if (Math.abs(next.w - prev.w) < 2 && Math.abs(next.h - prev.h) < 2) return;
      sizeRef.current = next;
      setBox(next);
    });
    watch.observe(watchTarget);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancel = false;
    void (async () => {
      const pdfjs = await loadPdfJs();
      const task = pdfjs.getDocument({ data: bytes.slice(), disableFontFace: true });
      const doc = await withTimeout(task.promise, PDF_RENDER_TIMEOUT_MS, "The form preview timed out.");
      if (cancel || !hostRef.current) {
        await task.destroy();
        return;
      }
      const frame = (host.closest(".fw-sign-frame") ?? host) as HTMLElement;
      const inner = cardInner(frame);
      const cssWidth = Math.max(240, inner.w || frame.clientWidth);
      host.replaceChildren();
      const found: Spot[] = [];
      const pixelRatio = window.devicePixelRatio || 1;
      host.classList.toggle("is-zoomed", !!focusId);
      const frameBox = frame.clientHeight;
      const captionH = (frame.querySelector(".fw-sign-caption") as HTMLElement | null)?.offsetHeight ?? 0;
      host.style.overflow = focusId ? "auto" : "";
      host.style.maxHeight = focusId ? `${Math.max(220, frameBox - captionH - 12)}px` : "";
      let displayWidth = cssWidth;
      for (let number = 1; number <= doc.numPages; number += 1) {
        const page = await doc.getPage(number);
        const unscaled = page.getViewport({ scale: 1 });
        displayWidth = cssWidth;
        if (focusId) displayWidth = cssWidth * 1.8;
        else if (window.innerWidth >= 1024 && inner.h > 80) {
          const scale = Math.min(cssWidth / unscaled.width, inner.h / unscaled.height);
          displayWidth = scale * unscaled.width;
        }
        const zoom = displayWidth / cssWidth;
        const fit = displayWidth / unscaled.width;
        const cssViewport = page.getViewport({ scale: fit });
        const viewport = page.getViewport({ scale: fit * pixelRatio });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = "100%";
        canvas.style.height = "auto";
        const sheet = document.createElement("div");
        sheet.className = "pdf-sheet";
        sheet.style.width = "100%";
        sheet.style.height = "auto";
        sheet.appendChild(canvas);
        const holder = document.createElement("div");
        holder.className = "pdf-page";
        holder.dataset.page = String(number);
        holder.style.width = focusId || window.innerWidth < 1024 ? (focusId ? `${zoom * 100}%` : "100%") : `${displayWidth}px`;
        holder.style.marginLeft = "auto";
        holder.style.marginRight = "auto";
        holder.appendChild(sheet);
        host.appendChild(holder);
        await page.render({ canvas, viewport }).promise;
        const notes = await page.getAnnotations();
        notes.forEach((note, index) => {
          const name = typeof note.fieldName === "string" ? note.fieldName : "";
          const fieldType = typeof note.fieldType === "string" ? note.fieldType : "";
          const rect = note.rect;
          if (!isSignatureField(name, fieldType) || !rect || rect.length < 4) return;
          const [x1, y1, x2, y2] = rect as number[];
          const [vx1, vy1] = cssViewport.convertToViewportPoint(x1, y1);
          const [vx2, vy2] = cssViewport.convertToViewportPoint(x2, y2);
          const signer = signerOf(name, formKey);
          const listed = (signatureSpots ?? []).find((spot) => spot.field === name || (spot.page === number && Math.abs((spot.x ?? 0) - Math.min(x1, x2)) < 24));
          found.push({
            id: `${number}-${name}-${index}`,
            name,
            who: roleLabel(listed?.who, name, formKey),
            owner: listed?.owner ?? signer.owner,
            page: number,
            left: Math.min(vx1, vx2),
            top: Math.min(vy1, vy2),
            width: Math.abs(vx2 - vx1),
            height: Math.abs(vy2 - vy1),
            pageWidth: cssViewport.width,
            pageHeight: cssViewport.height,
            rect: { page: number, x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) },
          });
        });
        const text = await page.getTextContent();
        text.items.forEach((item, index) => {
          if (!("str" in item) || !isPrintedSignatureLabel(item.str)) return;
          const pdfRect = printedSignatureRect({
            label: item.str,
            page: number,
            x: item.transform[4],
            y: item.transform[5],
            width: item.width || 180,
            height: item.height || 10,
          });
          const signer = signerOf(item.str, formKey);
          const listed = (signatureSpots ?? []).find((spot) => (spot.page ?? 1) === number && Math.abs((spot.x ?? 0) - pdfRect.x) < 40);
          const who = roleLabel(listed?.who, item.str, formKey);
          const owner = listed?.owner ?? signer.owner;
          const existing = found.find((spot) => spotsOverlap(spot.rect, pdfRect));
          if (existing) {
            existing.who = who;
            existing.owner = owner;
            existing.name = item.str;
            return;
          }
          const [vx1, vy1] = cssViewport.convertToViewportPoint(pdfRect.x, pdfRect.y);
          const [vx2, vy2] = cssViewport.convertToViewportPoint(pdfRect.x + pdfRect.width, pdfRect.y + pdfRect.height);
          found.push({
            id: `${number}-printed-${index}`,
            name: item.str,
            who,
            owner,
            page: number,
            left: Math.min(vx1, vx2),
            top: Math.min(vy1, vy2),
            width: Math.abs(vx2 - vx1),
            height: Math.abs(vy2 - vy1),
            pageWidth: cssViewport.width,
            pageHeight: cssViewport.height,
            rect: pdfRect,
          });
        });
        for (const listed of signatureSpots ?? []) {
          if ((listed.page ?? 1) !== number) continue;
          if (listed.x == null || listed.y == null || listed.width == null || listed.height == null) continue;
          const pdfRect = { page: number, x: listed.x, y: listed.y, width: listed.width, height: listed.height };
          if (found.some((spot) => spotsOverlap(spot.rect, pdfRect))) continue;
          const name = listed.field || listed.who || listed.id || "Signature";
          const signer = signerOf(name, formKey);
          const [vx1, vy1] = cssViewport.convertToViewportPoint(pdfRect.x, pdfRect.y);
          const [vx2, vy2] = cssViewport.convertToViewportPoint(pdfRect.x + pdfRect.width, pdfRect.y + pdfRect.height);
          found.push({
            id: `${number}-listed-${listed.id || name}`,
            name,
            who: roleLabel(listed.who, name, formKey),
            owner: listed.owner ?? signer.owner,
            page: number,
            left: Math.min(vx1, vx2),
            top: Math.min(vy1, vy2),
            width: Math.abs(vx2 - vx1),
            height: Math.abs(vy2 - vy1),
            pageWidth: cssViewport.width,
            pageHeight: cssViewport.height,
            rect: pdfRect,
          });
        }
      }
      if (!cancel) {
        const listed = signatureSpots ?? [];
        if (listed.length) {
          found.forEach((spot, index) => {
            const row = listed[index];
            if (!row) return;
            spot.who = roleLabel(row.who, spot.name, formKey);
            if (typeof row.owner === "boolean") spot.owner = row.owner;
          });
        }
        if (found.length || spotsRef.current.length === 0) {
          spotsRef.current = found;
          onSpotsRef.current(found);
        }
        paintSpots(host, spotsRef.current, placed, focusId);
        zoomSpot(host, spotsRef.current, focusId);
      }
      await task.destroy();
      if (!cancel) onErrorRef.current("");
    })().catch(() => {
      if (!cancel) onErrorRef.current("The form preview could not be drawn. Try again, or print and sign in ink.");
    });
    return () => { cancel = true; };
  }, [bytes, formKey, placed, focusId, box, signatureSpots]);

  return <div className="pdf-pages gx-glass fw-sign-pages" ref={hostRef} aria-label="Signature spots" />;
}

function cardInner(frame: HTMLElement) {
  const style = getComputedStyle(frame);
  const width = frame.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  const main = frame.closest(".fw-sign-main") as HTMLElement | null;
  const caption = frame.querySelector(".fw-sign-caption") as HTMLElement | null;
  const captionH = caption ? caption.offsetHeight + 8 : 0;
  const column = main?.clientHeight ?? frame.clientHeight;
  const columnTop = main?.getBoundingClientRect().top ?? frame.getBoundingClientRect().top;
  const used = Math.max(0, frame.getBoundingClientRect().top - columnTop);
  const height = column - used - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - captionH;
  return { w: Math.max(0, Math.round(width)), h: Math.max(0, Math.round(height)) };
}

function zoomSpot(host: HTMLDivElement, spots: Spot[], focusId: string) {
  host.querySelectorAll<HTMLElement>(".pdf-page").forEach((page) => page.classList.remove("is-zoomed"));
  if (!focusId) return;
  const spot = spots.find((item) => item.id === focusId);
  const page = spot ? host.querySelector<HTMLElement>(`[data-page="${spot.page}"]`) : null;
  const mark = host.querySelector<HTMLElement>(".fw-sign-spot.is-focus");
  if (!spot || !page || !mark) return;
  page.classList.add("is-zoomed");
  const center = () => {
    const dialog = host.closest(".fw") as HTMLElement | null;
    const limit = dialog?.getBoundingClientRect().bottom ?? window.innerHeight;
    host.style.overflowY = "scroll";
    host.style.justifyContent = "flex-start";
    host.style.alignItems = "flex-start";
    host.style.maxHeight = `${Math.max(220, limit - host.getBoundingClientRect().top - 8)}px`;
    void host.offsetHeight;
    const markRect = mark.getBoundingClientRect();
    const boxRect = host.getBoundingClientRect();
    const delta = markRect.top - boxRect.top - host.clientHeight / 2 + markRect.height / 2;
    if (Math.abs(delta) > 20) host.scrollTop = Math.max(0, host.scrollTop + delta);
  };
  let tries = 0;
  const tick = () => {
    center();
    tries += 1;
    if (tries < 8) window.setTimeout(tick, 40);
  };
  tick();
}

function paintSpots(host: HTMLDivElement, spots: Spot[], placed: string[], focusId: string) {
  host.querySelectorAll(".fw-sign-spot").forEach((node) => node.remove());
  for (const spot of spots) {
    const page = host.querySelector<HTMLElement>(`[data-page="${spot.page}"]`);
    const sheet = page?.querySelector<HTMLElement>(".pdf-sheet");
    const canvas = sheet?.querySelector("canvas");
    if (!page || !sheet || !canvas) continue;
    maskFormLine(canvas, spot);
    const mark = document.createElement("div");
    const signedSpot = placed.includes(spot.id) || placed.includes(`${spot.page}|${spot.who}|${Math.round(spot.rect.x)}|${Math.round(spot.rect.y)}`);
    mark.className = `fw-sign-spot${spot.owner ? "" : " is-other"}${signedSpot ? " is-signed" : ""}${focusId === spot.id ? " is-focus" : ""}`;
    mark.style.left = `${(spot.left / spot.pageWidth) * 100}%`;
    mark.style.top = `${(spot.top / spot.pageHeight) * 100}%`;
    mark.style.width = `${(spot.width / spot.pageWidth) * 100}%`;
    mark.style.height = `${(spot.height / spot.pageHeight) * 100}%`;
    const boxH = (spot.height / spot.pageHeight) * (sheet.clientHeight || 1);
    mark.style.fontSize = `${Math.max(8, Math.min(12, boxH * 0.7))}px`;
    const caption = document.createElement("span");
    caption.textContent = signedSpot ? `${spot.who} · signed` : spot.who;
    mark.appendChild(caption);
    sheet.appendChild(mark);
  }
}

/** Cover the form's own rule under the highlight so only one line shows. */
function maskFormLine(canvas: HTMLCanvasElement, spot: Spot) {
  const ctx = canvas.getContext("2d");
  if (!ctx || spot.pageWidth <= 0 || spot.pageHeight <= 0) return;
  const scaleX = canvas.width / spot.pageWidth;
  const scaleY = canvas.height / spot.pageHeight;
  const band = Math.max(2, 2.5 * scaleY);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(spot.left * scaleX, (spot.top + spot.height) * scaleY - band / 2, spot.width * scaleX, band);
}

function SignaturePad({ initialTyped, onChange, onTyped }: { initialTyped?: string; onChange: (png: string) => void; onTyped?: (name: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const history = useRef<ImageData[]>([]);
  const drawing = useRef(false);
  const [remember, setRemember] = useState(false);
  const [typed, setTyped] = useState(initialTyped ?? "");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    fit(canvas);
    if (initialTyped?.trim()) {
      typeName(initialTyped);
      return;
    }
    const saved = localStorage.getItem(MEMORY_KEY);
    if (!saved) return;
    setRemember(true);
    const image = new Image();
    image.onload = () => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      onChange(saved);
    };
    image.src = saved;
  }, [initialTyped, onChange]);

  function emit() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = cropInk(canvas);
    onChange(url);
    if (remember) localStorage.setItem(MEMORY_KEY, url);
  }

  function pointer(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * canvas.width, y: ((event.clientY - rect.top) / rect.height) * canvas.height };
  }

  function down(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const point = pointer(event);
    if (!canvas || !ctx || !point) return;
    history.current.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    if (history.current.length > 20) history.current.shift();
    drawing.current = true;
    canvas.setPointerCapture(event.pointerId);
    ctx.strokeStyle = inkColor(canvas);
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(point.x, point.y);
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    const point = pointer(event);
    if (!ctx || !point) return;
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
  }

  function up() {
    if (!drawing.current) return;
    drawing.current = false;
    emit();
  }

  function clear() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    history.current = [];
    setTyped("");
    onChange("");
    if (remember) localStorage.removeItem(MEMORY_KEY);
  }

  function undo() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const previous = history.current.pop();
    if (!canvas || !ctx || !previous) return;
    ctx.putImageData(previous, 0, 0);
    emit();
  }

  function typeName(value: string) {
    setTyped(value);
    onTyped?.(value);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!value.trim()) {
      onChange("");
      return;
    }
    ctx.fillStyle = inkColor(canvas);
    ctx.save();
    ctx.translate(28, canvas.height / 2 + 18);
    ctx.transform(1, -0.04, -0.22, 1, 0, 0);
    ctx.font = "italic 72px \"Liberation Serif\", \"DejaVu Serif\", serif";
    ctx.fillText(value, 0, 0);
    ctx.restore();
    emit();
  }

  function toggleRemember() {
    const next = !remember;
    setRemember(next);
    if (!next) {
      localStorage.removeItem(MEMORY_KEY);
      return;
    }
    const canvas = canvasRef.current;
    if (canvas && pngHasInk(canvas)) localStorage.setItem(MEMORY_KEY, canvas.toDataURL("image/png"));
  }

  return (
    <div className="fw-pad">
      <canvas
        ref={canvasRef}
        aria-label="Signature"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
      <div className="fw-pad-actions">
        <button type="button" className="cm-btn" onClick={clear}>Clear</button>
        <button type="button" className="cm-btn" onClick={undo}>Undo</button>
      </div>
      <label className="dc-field">
        <span>Type my name</span>
        <input value={typed} autoComplete="name" onChange={(event) => typeName(event.target.value)} />
      </label>
      <button type="button" className="fw-card" aria-pressed={remember} onClick={toggleRemember}>
        <strong>Remember on this device</strong>
        <small>Off unless you turn this on. It never leaves this phone.</small>
      </button>
    </div>
  );
}

function fit(canvas: HTMLCanvasElement) {
  canvas.width = 800;
  canvas.height = 280;
}

function inkColor(node: HTMLElement) {
  const tone = getComputedStyle(node).getPropertyValue("--gx-text").trim();
  return tone || "#14332c";
}

function cropInk(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas.toDataURL("image/png");
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] <= 8) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX <= minX || maxY <= minY) return "";
  const pad = 2;
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const sw = Math.min(width - sx, maxX - minX + pad * 2);
  const sh = Math.min(height - sy, maxY - minY + pad * 2);
  const out = document.createElement("canvas");
  out.width = sw;
  out.height = sh;
  out.getContext("2d")?.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return out.toDataURL("image/png");
}

function typedSignaturePng(name: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 800;
  canvas.height = 280;
  const ctx = canvas.getContext("2d");
  if (!ctx || !name.trim()) return "";
  ctx.fillStyle = "#14332c";
  ctx.save();
  ctx.translate(28, canvas.height / 2 + 18);
  ctx.transform(1, -0.04, -0.22, 1, 0, 0);
  ctx.font = "italic 72px \"Liberation Serif\", \"DejaVu Serif\", serif";
  ctx.fillText(name, 0, 0);
  ctx.restore();
  return cropInk(canvas);
}

function pngHasInk(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let index = 3; index < data.length; index += 16) if (data[index] > 8) return true;
  return false;
}
