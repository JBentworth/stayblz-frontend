import { useEffect, useRef, useState, type PointerEvent } from "react";
import { exportDrawnSignaturePng } from "./signatureExport";
import {
  ESIGN_CONSENT_TEXT,
  methodLabel,
  signatureDraftError,
  type ChallengeSignatureDraft,
  type SignatureMethod,
} from "./signatureUi";
import type { ChallengeSignature } from "./types";

function paintTypedSignature(name: string): string | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 180;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#0b1324";
  ctx.font = "64px 'Segoe Script', 'Apple Chancery', 'Snell Roundhand', 'Brush Script MT', cursive";
  ctx.textBaseline = "middle";
  ctx.fillText(name, 28, canvas.height / 2, canvas.width - 56);
  return exportDrawnSignaturePng(canvas);
}

export default function ChallengeSignaturePad({
  documentLabel,
  documentVersion,
  receipt,
  busy = false,
  onSign,
}: {
  documentLabel: string;
  documentVersion: string;
  receipt: ChallengeSignature | null;
  busy?: boolean;
  onSign: (draft: ChallengeSignatureDraft & { signaturePng: string | null }) => Promise<void> | void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const ink = useRef(false);
  const [method, setMethod] = useState<SignatureMethod>("drawn");
  const [signerLegalName, setSignerLegalName] = useState("");
  const [typedName, setTypedName] = useState("");
  const [signaturePng, setSignaturePng] = useState<string | null>(null);
  const [esignConsent, setEsignConsent] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || method !== "drawn") return;
    const rect = canvas.getBoundingClientRect();
    const scale = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(rect.width * scale));
    canvas.height = Math.max(1, Math.floor(rect.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = getComputedStyle(canvas).color || "#0b1324";
    ink.current = false;
    setSignaturePng(null);
  }, [method]);

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function down(event: PointerEvent<HTMLCanvasElement>) {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const next = point(event);
    ctx.beginPath();
    ctx.moveTo(next.x, next.y);
    drawing.current = true;
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const next = point(event);
    ctx.lineTo(next.x, next.y);
    ctx.stroke();
    ink.current = true;
  }

  function up() {
    drawing.current = false;
    const canvas = canvasRef.current;
    if (!canvas || !ink.current) return;
    setSignaturePng(exportDrawnSignaturePng(canvas));
  }

  function clear() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    ink.current = false;
    setSignaturePng(null);
  }

  const submit = async () => {
    const typedPng = method === "typed" ? paintTypedSignature(typedName.trim() || signerLegalName.trim()) : signaturePng;
    const draft: ChallengeSignatureDraft = {
      signerLegalName,
      method,
      signaturePng: method === "drawn" ? signaturePng : typedPng,
      typedName: method === "typed" ? typedName || signerLegalName : "",
      esignConsent,
    };
    const nextError = signatureDraftError(draft);
    if (nextError) {
      setError(nextError);
      return;
    }
    setError("");
    await onSign(draft);
  };

  if (receipt) {
    return (
      <section className="sq-sign-receipt" aria-label="Signed confirmation receipt">
        <p className="sq-pool-label">Signed confirmation</p>
        <p>
          <strong>{receipt.signerLegalName}</strong> signed {documentLabel}.
        </p>
        <p className="sq-pool-sub">Signed {new Date(receipt.signedAt).toLocaleString()}</p>
        <p className="sq-pool-sub">Method: {methodLabel(receipt.method)}</p>
        <p className="sq-pool-sub">Document version {receipt.documentVersion}</p>
        {receipt.documentHash ? <p className="sq-pool-sub">Document hash {receipt.documentHash}</p> : null}
      </section>
    );
  }

  return (
    <section className="sq-sign-pad" aria-label="Stayblz electronic signature">
      <p className="sq-pool-sub">
        Sign {documentLabel} ({documentVersion}) with a Stayblz in-app signature.
      </p>
      <label>
        Signer legal name
        <input
          value={signerLegalName}
          onChange={(event) => {
            setSignerLegalName(event.target.value);
            if (method === "typed" && !typedName) setTypedName(event.target.value);
          }}
          autoComplete="name"
        />
      </label>
      <div className="sq-choice-row" role="tablist" aria-label="Signature method">
        <button type="button" className={`sq-choice${method === "drawn" ? " is-on" : ""}`} onClick={() => setMethod("drawn")}>
          Draw signature
        </button>
        <button
          type="button"
          className={`sq-choice${method === "typed" ? " is-on" : ""}`}
          onClick={() => {
            setMethod("typed");
            if (!typedName) setTypedName(signerLegalName);
          }}
        >
          Type signature
        </button>
      </div>
      {method === "drawn" ? (
        <div className="sq-sign-draw">
          <canvas
            ref={canvasRef}
            className="sq-sign-canvas"
            aria-label="Draw your signature"
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          />
          <button type="button" className="sq-choice" onClick={clear}>
            Clear
          </button>
        </div>
      ) : (
        <div className="sq-sign-type">
          <label>
            Type legal name
            <input value={typedName} onChange={(event) => setTypedName(event.target.value)} autoComplete="name" />
          </label>
          <p className="sq-sign-script" aria-label="Typed signature preview">
            {typedName.trim() || "Your signature"}
          </p>
        </div>
      )}
      <label className="sq-check">
        <input type="checkbox" checked={esignConsent} onChange={(event) => setEsignConsent(event.target.checked)} />
        {ESIGN_CONSENT_TEXT}
      </label>
      {error ? <p className="sq-error">{error}</p> : null}
      <button type="button" className="sq-primary" disabled={busy} onClick={() => void submit()}>
        {busy ? "Saving signature…" : "Sign document"}
      </button>
    </section>
  );
}
