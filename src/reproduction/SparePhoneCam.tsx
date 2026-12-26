import { useEffect, useRef, useState } from "react";
import { cameraErrorMessage, startCamera, stopCamera } from "../ai/assistantCamera";
import { useReproApi } from "./api";
import { bytesToBase64, cameraError, clampPollSeconds } from "./cameras";
import type { FoalingCamera } from "./cameraTypes";

type WakeLockSentinel = { release: () => Promise<void> };

export default function SparePhoneCam({
  stableId,
  camera,
  onClose,
  onUploaded,
}: {
  stableId: string;
  camera: FoalingCamera;
  onClose: () => void;
  onUploaded: () => void;
}) {
  const api = useReproApi(stableId);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const wakeRef = useRef<WakeLockSentinel | null>(null);
  const uploadedRef = useRef(onUploaded);
  uploadedRef.current = onUploaded;
  const [error, setError] = useState("");
  const [status, setStatus] = useState("Starting the stall camera…");
  const [awake, setAwake] = useState(false);
  const [lastSent, setLastSent] = useState("");
  const interval = clampPollSeconds(camera.pollIntervalSeconds || 45);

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
        setStatus("Sending a stall frame to Foaling Watch…");
        const result = await api.analyzeCameraFrame(camera.id, { imageBase64: bytesToBase64(bytes), mimeType: "image/jpeg" });
        if (gone) return;
        const reading = result.vision?.summary || "Frame saved.";
        setLastSent(reading);
        setStatus(`Watching · next photo in ${interval} seconds`);
        uploadedRef.current();
      } catch (reason) {
        if (!gone) {
          setError(cameraError(reason, "This stall frame could not be sent."));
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
        if (!gone) setError(cameraErrorMessage(reason));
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
  }, [api, camera.id, interval]);

  return (
    <div className="rp-spare" role="dialog" aria-label="Spare phone stall cam">
      <header className="rp-spare-bar">
        <div>
          <strong>{camera.mareName || camera.name}</strong>
          <p>{camera.stallLabel || "Stall cam"} · photo every {interval} seconds</p>
        </div>
        <button type="button" className="rp-btn" onClick={onClose}>Stop stall cam</button>
      </header>
      <div className="rp-spare-stage">
        <video ref={videoRef} playsInline muted autoPlay />
      </div>
      <footer className="rp-spare-foot">
        <p className={`rp-spare-awake${awake ? " is-on" : ""}`}>
          {awake ? "Screen stays on — leave this phone mounted on the stall." : "Keep this screen open. Turn off auto-lock if the phone dims."}
        </p>
        <p role="status">{status}</p>
        {lastSent ? <p className="rp-muted">{lastSent}</p> : null}
        {error ? <p role="alert">{error}</p> : null}
      </footer>
    </div>
  );
}
