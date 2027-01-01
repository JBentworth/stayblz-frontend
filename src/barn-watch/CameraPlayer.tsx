import { useCallback, useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import { API_BASE } from "../api";
import { requestCameraToken } from "./api";
import {
  BARN_WATCH_STARTUP_BUFFER_S,
  BARN_WATCH_STARTUP_WAIT_MS,
  bufferedAheadSeconds,
  BARN_WATCH_STALL_MS,
  hlsAuthConfig,
  hlsFatalNetworkRecovery,
  hlsLivePlaybackConfig,
  hlsSessionRestart,
} from "./hlsLoader";
import { cameraBadge } from "./parse";
import {
  OFFLINE_MESSAGE,
  attachPlaybackToken,
  hlsPlaybackMode,
  hlsPlaylistPath,
  reconnectDelayMs,
  tokenNeedsRefresh,
  tokenRefreshDelayMs,
} from "./playback";
import type { BarnCamera, StreamQuality } from "./types";

type Phase = "connecting" | "playing" | "reconnecting" | "offline" | "error";

export default function CameraPlayer({
  barnId,
  camera,
  quality = "sub",
  active = true,
  compact = false,
  hideTitle = false,
}: {
  barnId: string;
  camera: BarnCamera;
  quality?: StreamQuality;
  active?: boolean;
  compact?: boolean;
  hideTitle?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const tokenRef = useRef("");
  const expiresAtRef = useRef("");
  const reconnectsRef = useRef(0);
  const [phase, setPhase] = useState<Phase>(camera.status === "offline" ? "offline" : "connecting");
  const [muted, setMuted] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [pageVisible, setPageVisible] = useState(() => typeof document === "undefined" || document.visibilityState !== "hidden");
  const badge = cameraBadge(camera);

  useEffect(() => {
    const onVisibility = () => setPageVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const retry = useCallback(() => {
    reconnectsRef.current = 0;
    setPhase("connecting");
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (camera.status === "offline") {
      setPhase("offline");
      return;
    }
    if (!active || !pageVisible) {
      setPhase("connecting");
      return;
    }
    const element = video.current;
    if (!element) return;

    const controller = new AbortController();
    let hls: Hls | null = null;
    let refreshTimer = 0;
    let reconnectTimer = 0;
    let stableTimer = 0;
    let startupTimer = 0;
    let watchdogTimer = 0;
    let maybeStart: (() => void) | null = null;
    let lastMediaTime = 0;
    let lastAdvanceAt = Date.now();
    let playingNow = false;
    let mediaRecoveries = 0;
    let networkRecoveries = 0;
    let stopped = false;
    let mode: "hls" | "native" | "unsupported" | "" = "";
    if (!tokenRef.current) expiresAtRef.current = "";

    const playlistUrl = (token: string, tokenPath = "") => {
      const given = quality === "main" ? camera.mainPlaybackPath : camera.playbackPath || tokenPath;
      const path = hlsPlaylistPath(barnId, camera.id, given, quality === "main" && camera.hasMain ? "main" : "sub");
      return new URL(attachPlaybackToken(`${API_BASE}${path}`, token, window.location.origin), window.location.origin).toString();
    };
    let currentPlaylist = "";

    const scheduleReconnect = () => {
      if (stopped) return;
      reconnectsRef.current += 1;
      setPhase("reconnecting");
      reconnectTimer = window.setTimeout(() => {
        if (!stopped) setAttempt((n) => n + 1);
      }, reconnectDelayMs(reconnectsRef.current));
    };

    const armRefresh = (expiresAt: string) => {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        void refreshToken();
      }, tokenRefreshDelayMs(expiresAt));
    };

    const refreshToken = async () => {
      try {
        const next = await requestCameraToken(barnId, camera.id, controller.signal);
        if (stopped) return;
        tokenRef.current = next.token;
        expiresAtRef.current = next.expiresAt;
        armRefresh(next.expiresAt);
        const url = playlistUrl(next.token, next.playbackPath);
        currentPlaylist = url;
        // hls.js reads the fresh token from tokenRef on the next request. Reloading
        // the source would start a new upstream session and drop the picture.
        if (mode === "native") {
          element.src = url;
          void element.play().catch(() => undefined);
        }
      } catch {
        if (!stopped && !controller.signal.aborted) scheduleReconnect();
      }
    };

    const onPlaying = () => {
      playingNow = true;
      lastMediaTime = element.currentTime;
      lastAdvanceAt = Date.now();
      setPhase("playing");
      window.clearTimeout(stableTimer);
      stableTimer = window.setTimeout(() => {
        reconnectsRef.current = 0;
        mediaRecoveries = 0;
        networkRecoveries = 0;
      }, 8000);
    };
    const restartFromMaster = () => {
      playingNow = false;
      setPhase("reconnecting");
      hls?.destroy();
      hls = null;
      scheduleReconnect();
    };
    const onNativeError = () => scheduleReconnect();
    element.addEventListener("playing", onPlaying);

    (async () => {
      if (reconnectsRef.current === 0) setPhase("connecting");
      else setPhase("reconnecting");
      let issued;
      if (tokenRef.current && !tokenNeedsRefresh(expiresAtRef.current)) {
        issued = { token: tokenRef.current, expiresAt: expiresAtRef.current, playbackPath: "" };
      } else {
        try {
          issued = await requestCameraToken(barnId, camera.id, controller.signal);
        } catch {
          if (!controller.signal.aborted) scheduleReconnect();
          return;
        }
      }
      if (stopped) return;
      tokenRef.current = issued.token;
      expiresAtRef.current = issued.expiresAt;
      armRefresh(issued.expiresAt);
      const url = playlistUrl(issued.token, issued.playbackPath);
      currentPlaylist = url;

      const { default: HlsPlayer } = await import("hls.js/light");
      if (stopped) return;
      mode = hlsPlaybackMode(HlsPlayer.isSupported(), element.canPlayType("application/vnd.apple.mpegurl"));
      if (mode === "native") {
        element.addEventListener("error", onNativeError);
        element.src = url;
        void element.play().catch(() => undefined);
        return;
      }
      if (mode !== "hls") {
        setPhase("error");
        return;
      }
      const retryPolicy = {
        default: {
          maxTimeToFirstByteMs: 8000,
          maxLoadTimeMs: 10000,
          timeoutRetry: { maxNumRetry: 4, retryDelayMs: 250, maxRetryDelayMs: 1000 },
          errorRetry: { maxNumRetry: 8, retryDelayMs: 250, maxRetryDelayMs: 1000 },
        },
      };
      hls = new HlsPlayer({
        ...hlsLivePlaybackConfig(),
        manifestLoadPolicy: retryPolicy,
        playlistLoadPolicy: retryPolicy,
        fragLoadPolicy: retryPolicy,
        keyLoadPolicy: retryPolicy,
        ...hlsAuthConfig(() => tokenRef.current, window.location.origin, () => currentPlaylist),
      });
      hls.on(HlsPlayer.Events.ERROR, (_event, data) => {
        if (stopped) return;
        console.warn("[barn-watch]", data.details, data);
        const status = data.response?.code;
        if ((status === 401 || status === 403) && tokenNeedsRefresh(expiresAtRef.current)) {
          void refreshToken();
          return;
        }
        const details = String(data.details ?? "");
        if (data.fatal && hlsSessionRestart(details, status)) {
          restartFromMaster();
          return;
        }
        const gateway = status === 502 || status === 503 || status === 504;
        if (data.fatal && data.type === HlsPlayer.ErrorTypes.NETWORK_ERROR && hls && !gateway) {
          networkRecoveries += 1;
          if (networkRecoveries <= 3) {
            if (hlsFatalNetworkRecovery(details, Boolean(data.response)) === "reload-source" && currentPlaylist) {
              setPhase("reconnecting");
              hls.loadSource(currentPlaylist);
              return;
            }
            hls.startLoad();
            return;
          }
        }
        if (data.fatal && data.type === HlsPlayer.ErrorTypes.MEDIA_ERROR && hls && mediaRecoveries < 2) {
          mediaRecoveries += 1;
          hls.recoverMediaError();
          return;
        }
        if (!data.fatal && !gateway) return;
        restartFromMaster();
      });
      hls.loadSource(url);
      hls.attachMedia(element);
      let playStarted = false;
      const startPlayback = () => {
        if (stopped || playStarted) return;
        playStarted = true;
        void element.play().catch(() => undefined);
      };
      maybeStart = () => {
        if (bufferedAheadSeconds(element.buffered, element.currentTime) >= BARN_WATCH_STARTUP_BUFFER_S) startPlayback();
      };
      hls.on(HlsPlayer.Events.FRAG_BUFFERED, maybeStart);
      element.addEventListener("progress", maybeStart);
      startupTimer = window.setTimeout(startPlayback, BARN_WATCH_STARTUP_WAIT_MS);
      watchdogTimer = window.setInterval(() => {
        if (stopped || !playingNow) return;
        if (element.currentTime > lastMediaTime + 0.05) {
          lastMediaTime = element.currentTime;
          lastAdvanceAt = Date.now();
          return;
        }
        if (Date.now() - lastAdvanceAt >= BARN_WATCH_STALL_MS) restartFromMaster();
      }, 1000);
    })().catch((error) => {
      console.warn("[barn-watch] start failed", error);
      if (!stopped) scheduleReconnect();
    });

    return () => {
      stopped = true;
      controller.abort();
      window.clearTimeout(refreshTimer);
      window.clearTimeout(reconnectTimer);
      window.clearTimeout(stableTimer);
      window.clearTimeout(startupTimer);
      window.clearInterval(watchdogTimer);
      element.removeEventListener("playing", onPlaying);
      element.removeEventListener("error", onNativeError);
      if (maybeStart) element.removeEventListener("progress", maybeStart);
      hls?.destroy();
      element.removeAttribute("src");
      element.load();
    };
  }, [active, attempt, barnId, camera.hasMain, camera.id, camera.mainPlaybackPath, camera.playbackPath, camera.status, pageVisible, quality]);

  const unmute = () => {
    const element = video.current;
    if (!element) return;
    element.muted = false;
    setMuted(false);
    void element.play().catch(() => undefined);
  };

  const goFullscreen = () => {
    const node = stage.current;
    const media = video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (node?.requestFullscreen) void node.requestFullscreen().catch(() => undefined);
    else media?.webkitEnterFullscreen?.();
  };

  return (
    <div className={`bw-watch${compact ? " is-compact" : ""}`}>
      {!compact && (
        <div className="bw-toolbar">
          {hideTitle ? null : <h2>{camera.name}</h2>}
          <span className={`bw-badge ${badge === "LIVE" ? "is-live" : badge === "TEST FEED" ? "is-test" : "is-offline"}`}>{badge}</span>
          <div className="bw-actions">
            <button type="button" className="bw-btn-quiet" onClick={goFullscreen}>
              Fullscreen
            </button>
          </div>
        </div>
      )}
      <div className="bw-stage" ref={stage}>
        <video
          ref={video}
          className="bw-video"
          data-testid={compact ? "barn-watch-tile-player" : "barn-watch-player"}
          muted
          playsInline
          controls={!compact && phase === "playing"}
          aria-label={`${camera.name} live view`}
          onClick={() => {
            if (muted) unmute();
          }}
          onVolumeChange={(event) => setMuted(event.currentTarget.muted)}
        />
        {(phase === "connecting" || phase === "reconnecting") && (
          <div className="bw-overlay" role="status">
            {phase === "reconnecting" ? "Reconnecting…" : "Connecting to the camera…"}
          </div>
        )}
        {phase === "offline" && (
          <div className="bw-overlay" role="alert">
            <p>{OFFLINE_MESSAGE}</p>
            <button type="button" className="bw-btn" onClick={retry}>
              Try again
            </button>
          </div>
        )}
        {phase === "error" && (
          <div className="bw-overlay" role="alert">
            <p>This browser can't play live video. Try an up-to-date Chrome, Edge, Firefox or Safari.</p>
          </div>
        )}
        {phase === "playing" && muted && !compact && (
          <button type="button" className="bw-btn-quiet bw-unmute" onClick={unmute}>
            Tap for sound
          </button>
        )}
      </div>
    </div>
  );
}
