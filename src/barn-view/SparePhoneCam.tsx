import { useEffect, useRef, useState } from "react";
import { cameraErrorMessage, startCamera, stopCamera } from "../ai/assistantCamera";
import { barnViewError, bytesToBase64, useBarnViewApi } from "./api";
import type { BarnCamera } from "./types";

type WakeLockSentinel = { release: () => Promise<void> };

export default function SparePhoneCam({
  camera,
  stableId,
  uploadToken,
  onClose,
}: {
  camera: BarnCamera;
  stableId?: string;
  uploadToken?: string | null;
  onClose?: () => void;
}) {
  const api = useBarnViewApi(stableId);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const wakeRef = useRef<WakeLockSentinel | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("Starting the stall camera…");
  const [awake, setAwake] = useState(false);
  const interval = camera.sampleIntervalSec || 45;
  const token = uploadToken || camera.uploadToken || undefined;

  useEffect(() => {
    let gone = false;
    const video = videoRef.current;

    const keepAwake = async () => {
      try {
        const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinel> } };
        if (nav.wakeLock && document.visibilityState === "visible") {
          wakeRef.current = await nav.wakeLock.request("screen");
          if (!gone) setAwake(true);
        }
      } catch {
        if (!gone) setAwake(false);
      }
    };

    const snap = async () => {
      const node = videoRef.current;
      if (!node || node.readyState < 2) return;
      const canvas = document.createElement("canvas");
      canvas.width = node.videoWidth || 1280;
      canvas.height = node.videoHeight || 720;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(node, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
      if (!blob || gone) return;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      try {
        setStatus("Sending a stall photo to Barn View…");
        await api.uploadFrame(camera.id, { imageBase64: bytesToBase64(bytes), mimeType: "image/jpeg", uploadToken: token });
        if (!gone) setStatus(`Watching · next photo in ${interval} seconds`);
      } catch (reason) {
        if (!gone) {
          setError(barnViewError(reason, "This stall photo could not be sent."));
          setStatus("Waiting to try the next stall photo");
        }
      }
    };

    startCamera("environment")
      .then(async (stream) => {
        if (gone) {
          stopCamera(stream);
          return;
        }
        streamRef.current = stream;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
        await keepAwake();
        setStatus(`Watching · next photo in ${interval} seconds`);
        await snap();
      })
      .catch((reason) => {
        if (!gone) setError(cameraErrorMessage(reason).replace("Live Camera", "the stall camera"));
      });

    const timer = window.setInterval(() => {
      void snap();
    }, interval * 1000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void keepAwake();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      gone = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      stopCamera(streamRef.current);
      streamRef.current = null;
      void wakeRef.current?.release().catch(() => undefined);
      wakeRef.current = null;
    };
  }, [api, camera.id, interval, token]);

  return (
    <div className="bv-spare" role="dialog" aria-label="Spare phone stall camera">
      <header className="bv-spare-bar">
        <div>
          <strong>{camera.horses[0]?.name || camera.name}</strong>
          <p>{camera.stallLabel || "Stall camera"} · photo every {interval} seconds</p>
        </div>
        {onClose ? (
          <button type="button" className="bv-btn" onClick={onClose}>
            Stop stall camera
          </button>
        ) : null}
      </header>
      <div className="bv-spare-stage">
        <video ref={videoRef} playsInline muted autoPlay />
      </div>
      <footer className="bv-spare-foot">
        <p className={awake ? "is-on" : undefined}>
          {awake ? "Screen stays on. Leave this phone mounted on the stall." : "Keep this screen open. Turn off auto-lock if the phone dims."}
        </p>
        <p role="status">{status}</p>
        {error ? <p role="alert">{error}</p> : null}
      </footer>
    </div>
  );
}
