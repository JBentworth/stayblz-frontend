import { useCallback, useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import { API_BASE } from "../api";
import { requestCameraToken } from "./api";
import {
  BARN_WATCH_STARTUP_BUFFER_S,
  BARN_WATCH_STARTUP_WAIT_MS,
  bufferedAheadSeconds,
  hlsAuthConfig,
  hlsLivePlaybackConfig,
} from "./hlsLoader";
import {
  OFFLINE_MESSAGE,
  attachPlaybackToken,
  hlsPlaybackMode,
  hlsPlaylistPath,
  reconnectDelayMs,
  tokenRefreshDelayMs,
} from "./playback";
import {
  badgeClass,
  feedInterrupted,
  hlsErrorNeedsRecovery,
  playbackBadge,
  playbackHasStalled,
  type PlaybackHealth,
} from "./recover";
import type { BarnCamera, StreamQuality } from "./types";

type Phase = "connecting" | "playing" | "reconnecting" | "interrupted" | "offline" | "error";

export default function CameraPlayer({
  barnId,
  camera,
  quality = "sub",
  active = true,
  compact = false,
  hideTitle = false,
  onHealth,
}: {
  barnId: string;
  camera: BarnCamera;
  quality?: StreamQuality;
  active?: boolean;
  compact?: boolean;
  hideTitle?: boolean;
  onHealth?: (health: PlaybackHealth) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const tokenRef = useRef("");
  const expiresAtRef = useRef("");
  const reconnectsRef = useRef(0);
  const downSinceRef = useRef(0);
  const onHealthRef = useRef(onHealth);
  onHealthRef.current = onHealth;
  const [phase, setPhase] = useState<Phase>(camera.status === "offline" ? "offline" : "connecting");
  const [health, setHealth] = useState<PlaybackHealth>(camera.status === "offline" ? "idle" : "reconnecting");
  const [muted, setMuted] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [pageVisible, setPageVisible] = useState(() => typeof document === "undefined" || document.visibilityState !== "hidden");
  const badge = playbackBadge(camera, health);

  const reportHealth = useCallback((next: PlaybackHealth) => {
    setHealth(next);
    onHealthRef.current?.(next);
  }, []);

  useEffect(() => {
    const onVisibility = () => setPageVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const retry = useCallback(() => {
    reconnectsRef.current = 0;
    downSinceRef.current = Date.now();
    tokenRef.current = "";
    expiresAtRef.current = "";
    setPhase("reconnecting");
    reportHealth("reconnecting");
    setAttempt((n) => n + 1);
  }, [reportHealth]);

  useEffect(() => {
    const onOnline = () => retry();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [retry]);

  const wasVisible = useRef(pageVisible);
  useEffect(() => {
    if (pageVisible && !wasVisible.current && camera.status !== "offline") retry();
    wasVisible.current = pageVisible;
  }, [camera.status, pageVisible, retry]);

  useEffect(() => {
    if (camera.status === "offline") {
      setPhase("offline");
      reportHealth("idle");
      return;
    }
    if (!active || !pageVisible) {
      setPhase("connecting");
      reportHealth("reconnecting");
      return;
    }
    const element = video.current;
    if (!element) return;

    const controller = new AbortController();
    let hls: Hls | null = null;
    let refreshTimer = 0;
    let reconnectTimer = 0;
    let startupTimer = 0;
    let watchdogTimer = 0;
    let maybeStart: (() => void) | null = null;
    let lastMediaTime = 0;
    let lastAdvanceAt = Date.now();
    let playingNow = false;
    let stallCount = 0;
    let recovering = false;
    let stopped = false;
    let mode: "hls" | "native" | "unsupported" | "" = "";
    if (!downSinceRef.current) downSinceRef.current = Date.now();

    const noteAdvance = () => {
      if (stopped) return false;
      if (element.currentTime > lastMediaTime + 0.01) {
        lastMediaTime = element.currentTime;
        lastAdvanceAt = Date.now();
        stallCount = 0;
        downSinceRef.current = 0;
        reconnectsRef.current = 0;
        playingNow = true;
        setPhase("playing");
        reportHealth("live");
        return true;
      }
      return false;
    };

    const playlistUrl = (token: string, tokenPath = "") => {
      const given = quality === "main" ? camera.mainPlaybackPath : camera.playbackPath || tokenPath;
      const path = hlsPlaylistPath(barnId, camera.id, given, quality === "main" && camera.hasMain ? "main" : "sub");
      return new URL(attachPlaybackToken(`${API_BASE}${path}`, token, window.location.origin), window.location.origin).toString();
    };
    let currentPlaylist = "";

    const markDown = () => {
      playingNow = false;
      if (!downSinceRef.current) downSinceRef.current = Date.now();
      const interrupted = feedInterrupted(downSinceRef.current, Date.now());
      setPhase(interrupted ? "interrupted" : reconnectsRef.current === 0 && attempt === 0 ? "connecting" : "reconnecting");
      reportHealth(interrupted ? "interrupted" : "reconnecting");
    };

    const scheduleReconnect = () => {
      if (stopped) return;
      reconnectsRef.current += 1;
      const interrupted = feedInterrupted(downSinceRef.current, Date.now());
      setPhase(interrupted ? "interrupted" : "reconnecting");
      reportHealth(interrupted ? "interrupted" : "reconnecting");
      window.clearTimeout(reconnectTimer);
      reconnectTimer = window.setTimeout(() => {
        if (!stopped) setAttempt((n) => n + 1);
      }, reconnectDelayMs(reconnectsRef.current));
    };

    const recover = () => {
      if (stopped || recovering) return;
      recovering = true;
      playingNow = false;
      tokenRef.current = "";
      expiresAtRef.current = "";
      if (!downSinceRef.current) downSinceRef.current = Date.now();
      hls?.destroy();
      hls = null;
      scheduleReconnect();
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
        // Healthy refresh keeps the current HLS session. Recovery remints and reloads.
        if (mode === "native") {
          element.src = url;
          void element.play().catch(() => undefined);
        }
      } catch {
        if (!stopped && !controller.signal.aborted) recover();
      }
    };

    const onPlaying = () => {
      playingNow = true;
      noteAdvance();
    };
    const onTimeUpdate = () => {
      noteAdvance();
    };
    const onNativeError = () => recover();
    element.addEventListener("playing", onPlaying);
    element.addEventListener("timeupdate", onTimeUpdate);

    watchdogTimer = window.setInterval(() => {
      if (stopped) return;
      const now = Date.now();
      if (noteAdvance()) return;
      if (playingNow || downSinceRef.current) {
        const interrupted = feedInterrupted(downSinceRef.current || lastAdvanceAt, now);
        if (!downSinceRef.current) downSinceRef.current = lastAdvanceAt;
        if (interrupted) {
          setPhase("interrupted");
          reportHealth("interrupted");
        } else if (playingNow) {
          setPhase("reconnecting");
          reportHealth("reconnecting");
        }
      }
      if (!recovering && playbackHasStalled(lastAdvanceAt, now)) recover();
    }, 1000);

    (async () => {
      markDown();
      let issued;
      try {
        issued = await requestCameraToken(barnId, camera.id, controller.signal);
      } catch {
        if (!controller.signal.aborted) recover();
        return;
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
      } else if (mode !== "hls") {
        setPhase("error");
        reportHealth("interrupted");
        return;
      } else {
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
          const details = String(data.details ?? "");
          if (details === "bufferStalledError") stallCount += 1;
          if (
            hlsErrorNeedsRecovery({
              fatal: Boolean(data.fatal),
              details,
              status: data.response?.code,
              stallCount,
            })
          ) {
            recover();
          }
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
        hls.on(HlsPlayer.Events.FRAG_BUFFERED, () => {
          stallCount = 0;
          maybeStart?.();
        });
        element.addEventListener("progress", maybeStart);
        startupTimer = window.setTimeout(startPlayback, BARN_WATCH_STARTUP_WAIT_MS);
      }

    })().catch((error) => {
      console.warn("[barn-watch] start failed", error);
      if (!stopped) recover();
    });

    return () => {
      stopped = true;
      controller.abort();
      window.clearTimeout(refreshTimer);
      window.clearTimeout(reconnectTimer);
      window.clearTimeout(startupTimer);
      window.clearInterval(watchdogTimer);
      element.removeEventListener("playing", onPlaying);
      element.removeEventListener("timeupdate", onTimeUpdate);
      element.removeEventListener("error", onNativeError);
      if (maybeStart) element.removeEventListener("progress", maybeStart);
      hls?.destroy();
      element.removeAttribute("src");
      element.load();
    };
  }, [active, attempt, barnId, camera.hasMain, camera.id, camera.mainPlaybackPath, camera.playbackPath, camera.status, pageVisible, quality, reportHealth]);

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
          <span className={`bw-badge ${badgeClass(badge)}`} data-testid="barn-watch-player-badge">
            {badge}
          </span>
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
        {phase === "interrupted" && (
          <div className="bw-overlay" role="alert">
            <p>Feed interrupted</p>
            <button
              type="button"
              className="bw-btn"
              onClick={(event) => {
                event.stopPropagation();
                retry();
              }}
            >
              Retry
            </button>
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
