import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { speakReply, speechSupported, startListening, stopSpeaking, unlockSpeech, type ListenHandle } from "../ai/assistantSpeech";
import { useReproApi } from "./api";
import { reproError } from "./errors";
import { fileToBase64 } from "./format";
import type { WalkthroughFindings } from "./types";

export default function Walkthrough({
  stableId,
  horseId,
  horseName,
  onClose,
  onSave,
}: {
  stableId: string;
  horseId?: string;
  horseName?: string;
  onClose: () => void;
  onSave: (findings: WalkthroughFindings) => void;
}) {
  const api = useReproApi(stableId);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const listenRef = useRef<ListenHandle | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [cameraError, setCameraError] = useState("");
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState<{ role: string; text: string }[]>([]);
  const [reply, setReply] = useState("");
  const [findings, setFindings] = useState<WalkthroughFindings | null>(null);
  const [muted, setMuted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [listening, setListening] = useState(false);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  };

  const closeWalkthrough = () => {
    stopCamera();
    listenRef.current?.stop();
    stopSpeaking();
    closeRef.current();
  };

  useEffect(() => {
    let gone = false;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "environment" } })
      .then((stream) => {
        if (gone) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
      })
      .catch(() => setCameraError("Camera permission was not granted. Use the photo button instead."));
    return () => {
      gone = true;
      stopCamera();
      listenRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeWalkthrough();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const captureFrame = async (): Promise<{ imageBase64: string; mimeType: string } | null> => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return null;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    return blob ? fileToBase64(blob) : null;
  };

  const send = async (text: string, fallbackFile?: File) => {
    const said = text.trim() || "What am I looking at?";
    setBusy(true);
    setError("");
    try {
      const frame = fallbackFile ? await fileToBase64(fallbackFile) : await captureFrame();
      const body = await api.walkthrough({
        imageBase64: frame?.imageBase64,
        mimeType: frame?.mimeType,
        message: said,
        history,
        mareHorseId: horseId,
        mareContext: horseName ? { mareName: horseName } : undefined,
      });
      setReply(body.spokenReply);
      setFindings(body.extractedFindings);
      setHistory((current) => [...current, { role: "user", text: said }, { role: "assistant", text: body.spokenReply }]);
      setMessage("");
      if (!muted) {
        unlockSpeech();
        speakReply(body.spokenReply);
      }
    } catch (reason) {
      setError(reproError(reason, "The walkthrough couldn't answer just now."));
    } finally {
      setBusy(false);
    }
  };

  const toggleListen = () => {
    if (listening) {
      listenRef.current?.stop();
      setListening(false);
      return;
    }
    const handle = startListening(
      (said) => setMessage(said),
      () => setListening(false),
      {
        onFinal: (said) => {
          setListening(false);
          void send(said);
        },
      },
    );
    if (!handle) {
      setError("Voice questions aren't supported in this browser. Type the question instead.");
      return;
    }
    listenRef.current = handle;
    setListening(true);
  };

  return createPortal(
    <div className="rp-walk" role="dialog" aria-modal="true" aria-label="Live ultrasound walkthrough">
      <div className="rp-walk-bar">
        <strong>Live palp walkthrough{horseName ? ` · ${horseName}` : ""}</strong>
        <div className="rp-walk-bar-actions">
          <button type="button" className="rp-btn" onClick={() => setMuted((value) => !value)}>{muted ? "Unmute" : "Mute"}</button>
          <button type="button" className="rp-btn rp-walk-close" aria-label="Close" onClick={closeWalkthrough}>× Close</button>
        </div>
      </div>
      <div className="rp-walk-stage">
        {cameraError ? (
          <div className="rp-walk-fallback">
            <p>{cameraError}</p>
            <label className="rp-btn">
              Capture photo
              <input
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void send(message, file);
                }}
              />
            </label>
          </div>
        ) : (
          <video ref={videoRef} playsInline autoPlay muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        )}
      </div>
      <div className="rp-walk-foot">
        {error ? <p role="alert">{error}</p> : null}
        {reply ? <p>{reply}</p> : <p>Point the phone at the ultrasound monitor, then ask a question.</p>}
        {findings ? (
          <div className="rp-findings">
            <strong>Extracted findings</strong>
            <span>Left follicle: {findings.left_follicle_mm ?? "—"} mm</span>
            <span>Right follicle: {findings.right_follicle_mm ?? "—"} mm</span>
            <span>Edema: {findings.uterine_edema_grade ?? "—"}</span>
            <span>Pregnancy: {findings.pregnancy_status ?? "—"}</span>
            {findings.recommended_action ? <span>{findings.recommended_action}</span> : null}
            <button type="button" className="rp-btn is-primary" onClick={() => onSave(findings)}>Save Findings to Mare Check</button>
          </div>
        ) : null}
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Ask what you are seeing" />
        <div className="rp-actions">
          {speechSupported() ? (
            <button type="button" className="rp-btn" onClick={toggleListen}>{listening ? "Stop listening" : "Speak"}</button>
          ) : null}
          <button type="button" className="rp-btn is-primary" disabled={busy} onClick={() => void send(message)}>
            {busy ? "Asking…" : "Ask"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
