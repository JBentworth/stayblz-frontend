import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { GlassDate } from "./DocumentCenter";
import {
  applyFieldEdits,
  groupFields,
  stayblzCopy,
  valuesOf,
  type FieldValues,
  type FormField,
} from "./pdfForm";

type Spot = { name: string; page: number; left: number; top: number; width: number; height: number; pageWidth: number; pageHeight: number };

/** Full-screen preview of a prefilled registry PDF, with the fillable boxes beside it. */
export default function PdfPreview({
  title,
  bytes,
  onClose,
  onDownload,
}: {
  title: string;
  bytes: Uint8Array;
  onClose: () => void;
  onDownload: (bytes: Uint8Array) => Promise<void>;
}) {
  const [fields, setFields] = useState<FormField[]>([]);
  const [baseline, setBaseline] = useState<FieldValues>({});
  const [baseBytes, setBaseBytes] = useState<Uint8Array | null>(null);
  const [values, setValues] = useState<FieldValues>({});
  const [preview, setPreview] = useState<Uint8Array | null>(null);
  const [active, setActive] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [fieldsOpen, setFieldsOpen] = useState(false);
  const [more, setMore] = useState(false);
  const phone = usePhone();
  const rootRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    let live = true;
    stayblzCopy(bytes)
      .then((ready) => {
        if (!live) return;
        const next = valuesOf(ready.fields);
        setFields(ready.fields);
        setBaseline(next);
        setBaseBytes(ready.bytes);
        setValues(next);
        setPreview(ready.bytes);
      })
      .catch(() => live && setError("This form couldn't be opened."));
    return () => {
      live = false;
    };
  }, [bytes]);

  useEffect(() => {
    if (!baseBytes) return;
    let live = true;
    const timer = window.setTimeout(() => {
      void applyFieldEdits(baseBytes, fields, values)
        .then((next) => live && setPreview(next))
        .catch(() => live && setError("The preview couldn't be updated."));
    }, 300);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [baseBytes, fields, values]);

  const groups = groupFields(fields);

  return createPortal(
    <div className={`pdf-preview gx-layer${phone && fieldsOpen ? " is-fields" : ""}`} data-theme={document.querySelector(".gx-shell")?.getAttribute("data-theme") === "dark" ? "dark" : "light"} role="dialog" aria-modal="true" aria-labelledby="pdf-preview-title" ref={rootRef}>
      <header className="pdf-preview-bar">
        <h2 id="pdf-preview-title">{title}</h2>
        <button type="button" className="pdf-icon" aria-label="Close" onClick={onClose}>
          <span aria-hidden="true">×</span>
        </button>
      </header>
      <div className="pdf-preview-body">
        <div className="pdf-pages gx-glass pdf-zoom" aria-label="Form preview">
          {preview ? <Pinch><PdfCanvas bytes={preview} active={active} /></Pinch> : <div className="jc-skel" role="status">Preparing the form…</div>}
        </div>
        <aside className="pdf-fields gx-glass" hidden={phone && !fieldsOpen}>
          {!phone && <p className="care-note">Your edits are on this copy only. Check every value before you sign.</p>}
          {error && <p className="cm-error" role="alert">{error}</p>}
          <div className="pdf-field-list">
            {groups.map((group) => (
              <section key={group.name} aria-label={group.name}>
                <h3>{group.name}</h3>
                {group.fields.map((field) => {
                  const current = values[field.name] ?? { value: field.value, checked: field.checked };
                  return (
                    <div key={field.name} className={`pdf-field${active === field.name ? " is-on" : ""}`}>
                      <button type="button" className="pdf-jump" onClick={() => setActive(field.name)}>{field.label}</button>
                      {field.locked ? (
                        <p>{field.kind === "hand" ? "Sign/fill by hand" : current.value || "Left as Stayblz prepared it"}</p>
                      ) : field.input === "check" ? (
                        <div className="dc-chips" role="group" aria-label={field.label}>
                          <button
                            type="button"
                            aria-pressed={current.checked}
                            onClick={() => {
                              setActive(field.name);
                              setValues((prev) => ({ ...prev, [field.name]: { ...current, checked: !current.checked } }));
                            }}
                          >
                            {current.checked ? "Selected" : "Not selected"}
                          </button>
                        </div>
                      ) : field.input === "options" ? (
                        <div className="dc-chips" role="group" aria-label={field.label}>
                          {field.options.map((option) => (
                            <button
                              key={option}
                              type="button"
                              aria-pressed={current.value === option}
                              onClick={() => {
                                setActive(field.name);
                                setValues((prev) => ({ ...prev, [field.name]: { ...current, value: current.value === option ? "" : option } }));
                              }}
                            >
                              {option}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <label className="dc-field">
                          <span className="pdf-sr">{field.label}</span>
                          {field.kind === "date" ? (
                            <GlassDate label={field.label} value={current.value} onChange={(value) => { setActive(field.name); setValues((prev) => ({ ...prev, [field.name]: { ...current, value } })); }} />
                          ) : (
                          <input
                            value={current.value}
                            type={/email/i.test(field.name) ? "email" : "text"}
                            inputMode={/email/i.test(field.name) ? "email" : /phone|zip|member|microchip|id/i.test(field.name) ? "numeric" : "text"}
                            autoComplete={/email/i.test(field.name) ? "email" : /phone/i.test(field.name) ? "tel" : "off"}
                            placeholder="You fill this in"
                            onFocus={() => setActive(field.name)}
                            onChange={(event) => setValues((prev) => ({ ...prev, [field.name]: { ...current, value: event.target.value } }))}
                          />
                          )}
                          {!current.value && <small>You fill this in</small>}
                        </label>
                      )}
                    </div>
                  );
                })}
              </section>
            ))}
            {!fields.length && !error && <p role="status">Preparing the fields…</p>}
          </div>
        </aside>
      </div>
      {phone && <p className="pdf-preview-note">Your edits are on this copy only. Check every value before you sign.</p>}
      <footer className="pdf-preview-bar pdf-preview-actions">
        <button
          type="button"
          className="cm-btn cm-btn-primary"
          disabled={!preview || busy === "download"}
          onClick={() => {
            if (!preview) return;
            setBusy("download");
            void onDownload(preview).finally(() => setBusy(""));
          }}
        >
          {busy === "download" ? "Saving…" : "Download PDF"}
        </button>
        {phone && (
          <button type="button" className="cm-btn pdf-fields-toggle" onClick={() => setFieldsOpen((open) => !open)}>
            {fieldsOpen ? "Hide fields" : "Edit fields"}
          </button>
        )}
        {phone ? (
          <div className="pdf-more">
            <button type="button" className="pdf-icon" aria-label="More actions" aria-expanded={more} onClick={() => setMore((open) => !open)}>•••</button>
            {more && (
              <div className="pdf-menu gx-glass" role="menu">
                <button type="button" className="cm-btn" role="menuitem" onClick={() => { setMore(false); window.print(); }}>Print</button>
                <button type="button" className="cm-btn" role="menuitem" onClick={() => { setValues(baseline); setActive(""); setMore(false); }}>Reset to Stayblz values</button>
              </div>
            )}
          </div>
        ) : (
          <>
            <button type="button" className="cm-btn" onClick={() => window.print()}>Print</button>
            <button type="button" className="cm-btn" onClick={() => { setValues(baseline); setActive(""); }}>Reset to Stayblz values</button>
          </>
        )}
      </footer>
    </div>,
    document.body,
  );
}

function usePhone() {
  const [phone, setPhone] = useState(() => window.matchMedia("(max-width: 800px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 800px)");
    const sync = () => setPhone(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return phone;
}

function PdfCanvas({ bytes, active }: { bytes: Uint8Array; active: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const spots = useRef<Spot[]>([]);
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancel = false;
    const token = bytes;
    void (async () => {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
      const task = pdfjs.getDocument({ data: token.slice() });
      const doc = await task.promise;
      if (cancel || !hostRef.current) {
        await task.destroy();
        return;
      }
      hostRef.current.replaceChildren();
      const found: Spot[] = [];
      const width = Math.max(280, hostRef.current.clientWidth - 16);
      for (let number = 1; number <= doc.numPages; number += 1) {
        const page = await doc.getPage(number);
        const unscaled = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(1.5, width / unscaled.width) });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = "100%";
        canvas.style.height = "auto";
        const holder = document.createElement("div");
        holder.className = "pdf-page";
        holder.dataset.page = String(number);
        holder.appendChild(canvas);
        hostRef.current.appendChild(holder);
        await page.render({ canvas, viewport }).promise;
        const notes = await page.getAnnotations();
        for (const note of notes) {
          const name = typeof note.fieldName === "string" ? note.fieldName : "";
          if (!name || !Array.isArray(note.rect)) continue;
          const [x1, y1] = viewport.convertToViewportPoint(note.rect[0], note.rect[1]);
          const [x2, y2] = viewport.convertToViewportPoint(note.rect[2], note.rect[3]);
          found.push({
            name,
            page: number,
            left: Math.min(x1, x2),
            top: Math.min(y1, y2),
            width: Math.abs(x2 - x1),
            height: Math.abs(y2 - y1),
            pageWidth: viewport.width,
            pageHeight: viewport.height,
          });
        }
      }
      spots.current = found;
      if (!cancel && hostRef.current) mark(hostRef.current, found, activeRef.current);
      await task.destroy();
    })().catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [bytes]);

  useEffect(() => {
    if (hostRef.current) mark(hostRef.current, spots.current, active);
  }, [active]);

  return <div className="pdf-canvas" ref={hostRef} data-preview={previewStamp(bytes)} />;
}

function mark(host: HTMLDivElement, spots: Spot[], active: string) {
  host.querySelectorAll(".pdf-hot").forEach((node) => node.remove());
  const spot = spots.find((item) => item.name === active);
  if (!spot) return;
  const page = host.querySelector<HTMLElement>(`[data-page="${spot.page}"]`);
  if (!page) return;
  const hot = document.createElement("div");
  hot.className = "pdf-hot";
  hot.style.left = `${(spot.left / spot.pageWidth) * 100}%`;
  hot.style.top = `${(spot.top / spot.pageHeight) * 100}%`;
  hot.style.width = `${(spot.width / spot.pageWidth) * 100}%`;
  hot.style.height = `${(spot.height / spot.pageHeight) * 100}%`;
  page.appendChild(hot);
  page.scrollIntoView({ block: "nearest" });
}

function Pinch({ children }: { children: ReactNode }) {
  const [scale, setScale] = useState(1);
  const start = useRef<{ dist: number; scale: number } | null>(null);
  function distance(event: React.TouchEvent) {
    const [a, b] = [event.touches[0], event.touches[1]];
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  }
  return (
    <div
      className="pdf-pinch"
      onTouchStart={(event) => {
        if (event.touches.length === 2) start.current = { dist: distance(event), scale };
      }}
      onTouchMove={(event) => {
        if (event.touches.length === 2 && start.current) {
          const next = start.current.scale * (distance(event) / start.current.dist);
          setScale(Math.min(3, Math.max(1, next)));
        }
      }}
      onTouchEnd={() => { start.current = null; }}
    >
      <div style={{ transform: `scale(${scale})`, transformOrigin: "top center" }}>{children}</div>
    </div>
  );
}

function previewStamp(bytes: Uint8Array) {
  let hash = 0;
  const step = Math.max(1, Math.floor(bytes.length / 64));
  for (let index = 0; index < bytes.length; index += step) hash = (hash + bytes[index]) % 100000;
  return `${bytes.length}-${hash}`;
}
