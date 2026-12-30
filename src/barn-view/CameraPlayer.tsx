import { useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import { useBarnViewApi } from "./api";
import type { BarnCamera } from "./types";

const RENEW_BEFORE_MS = 60_000;

function renewDelay(expiresAt: string) {
  const expires = Date.parse(expiresAt);
  if (!Number.isFinite(expires)) return 14 * 60_000;
  return Math.max(15_000, expires - Date.now() - RENEW_BEFORE_MS);
}

export default function CameraPlayer({
  camera,
  stableId,
  autoPlay = true,
  controls = false,
  className,
}: {
  camera: BarnCamera;
  stableId?: string;
  autoPlay?: boolean;
  controls?: boolean;
  className?: string;
}) {
  const api = useBarnViewApi(stableId);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [mode, setMode] = useState<"live" | "photo" | "empty">(camera.snapshotOnly || !camera.live ? "photo" : "live");
  const [photo, setPhoto] = useState("");
  const [note, setNote] = useState(camera.live ? "Connecting live view…" : "Showing the latest stall photo");

  useEffect(() => {
    let gone = false;
    let hls: Hls | null = null;
    let objectUrl = "";
    let photoTimer = 0;
    let renewTimer = 0;
    const video = videoRef.current;

    const showPhoto = async (url?: string) => {
      try {
        const blob = await api.snapshotBlob(camera, url);
        if (gone) return;
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        objectUrl = URL.createObjectURL(blob);
        setPhoto(objectUrl);
        setMode("photo");
        setNote("Latest stall photo · refreshes on its own");
      } catch {
        if (!gone) {
          setMode("empty");
          setNote(camera.status === "offline" ? "This camera is offline." : "No stall photo yet.");
        }
      }
    };

    const startPhotos = (url?: string) => {
      void showPhoto(url);
      photoTimer = window.setInterval(() => void showPhoto(url), Math.max(15, camera.sampleIntervalSec || 45) * 1000);
    };

    const attachLive = async (hlsUrl: string, snapshotUrl: string) => {
      const node = videoRef.current;
      if (!node) {
        startPhotos(snapshotUrl);
        return;
      }
      hls?.destroy();
      hls = null;
      const native = node.canPlayType("application/vnd.apple.mpegurl");
      if (native) {
        node.src = hlsUrl;
        if (autoPlay) await node.play().catch(() => undefined);
        setMode("live");
        setNote("Live");
        return;
      }
      const { default: HlsPlayer } = await import("hls.js/light");
      if (!HlsPlayer.isSupported()) {
        startPhotos(snapshotUrl);
        return;
      }
      hls = new HlsPlayer({ enableWorker: false, lowLatencyMode: true });
      hls.loadSource(hlsUrl);
      hls.attachMedia(node);
      hls.on(HlsPlayer.Events.MANIFEST_PARSED, () => {
        if (autoPlay) void node.play().catch(() => undefined);
        if (!gone) {
          setMode("live");
          setNote("Live");
        }
      });
      hls.on(HlsPlayer.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          hls?.destroy();
          hls = null;
          startPhotos(snapshotUrl);
        }
      });
    };

    const startLive = async () => {
      if (camera.snapshotOnly || camera.status === "offline") {
        startPhotos(camera.lastFrameUrl ?? undefined);
        return;
      }
      try {
        const token = await api.playbackToken(camera.id);
        if (gone) return;
        if (!token.hlsUrl) {
          startPhotos(token.snapshotUrl || camera.lastFrameUrl || undefined);
          return;
        }
        await attachLive(token.hlsUrl, token.snapshotUrl);
        const scheduleRenew = (expiresAt: string) => {
          window.clearTimeout(renewTimer);
          renewTimer = window.setTimeout(() => {
            void api
              .playbackToken(camera.id)
              .then((next) => {
                if (gone || !next.hlsUrl) return;
                return attachLive(next.hlsUrl, next.snapshotUrl).then(() => scheduleRenew(next.expiresAt));
              })
              .catch(() => undefined);
          }, renewDelay(expiresAt));
        };
        scheduleRenew(token.expiresAt);
      } catch {
        startPhotos(camera.lastFrameUrl ?? undefined);
      }
    };

    void startLive();
    return () => {
      gone = true;
      window.clearInterval(photoTimer);
      window.clearTimeout(renewTimer);
      hls?.destroy();
      if (video) {
        video.removeAttribute("src");
        video.load();
      }
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [api, autoPlay, camera]);

  return (
    <div className={`bv-player ${className ?? ""}`}>
      {mode === "live" ? (
        <video ref={videoRef} playsInline muted={!controls} autoPlay={autoPlay} controls={controls} />
      ) : photo ? (
        <img src={photo} alt={`${camera.stallLabel || camera.name} stall view`} />
      ) : (
        <div className="bv-player-empty">{note}</div>
      )}
      {mode !== "empty" ? <span className="bv-player-note">{note}</span> : null}
    </div>
  );
}
