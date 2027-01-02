import { useCallback, useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import { API_BASE } from "../api";
import {
  BARN_WATCH_STARTUP_BUFFER_S,
  BARN_WATCH_STARTUP_WAIT_MS,
  bufferedAheadSeconds,
  hlsAuthConfig,
  hlsCellularLoadPolicy,
  hlsLivePlaybackConfig,
} from "./hlsLoader";
import {
  OFFLINE_MESSAGE,
  attachPlaybackToken,
  hlsPlaybackMode,
  hlsPlaylistPath,
  nativeTokenRefreshAction,
  reconnectDelayMs,
  shouldMintPlaybackToken,
  shouldResetBackoff,
} from "./playback";
import { nextRefreshDelayMs, runScheduledTokenRefresh } from "./tokenRefresh";
import {
  badgeClass,
  feedInterrupted,
  framesAreFrozen,
  hlsErrorNeedsRecovery,
  liveEdgeSeekTarget,
  nextRecoveryAction,
  playbackBadge,
  playbackHasStalled,
  playerStatusChip,
  retryAfterSecondsFromHls,
  shouldRestartAfterResume,
  showBufferingDot,
  stallDisplayHealth,
  type PlaybackHealth,
} from "./recover";
import { fetchCameraTokenGated, noteTokenRateLimit, tokenGateCooldownRemainingMs } from "./tokenGate";
import type { BarnCamera, CameraToken, StreamQuality } from "./types";

type TokenFetcher = (barnId: string, cameraId: string, signal?: AbortSignal) => Promise<CameraToken>;

type Phase = "connecting" | "playing" | "buffering" | "reconnecting" | "interrupted" | "offline" | "error";

export default function CameraPlayer({
  barnId,
  camera,
  quality = "sub",
  active = true,
  compact = false,
  hideTitle = false,
  tvMode = false,
  tokenFetcher,
  onHealth,
}: {
  barnId: string;
  camera: BarnCamera;
  quality?: StreamQuality;
  active?: boolean;
  compact?: boolean;
  hideTitle?: boolean;
  tvMode?: boolean;
  tokenFetcher?: TokenFetcher;
  onHealth?: (health: PlaybackHealth) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const tokenRef = useRef("");
  const expiresAtRef = useRef("");
  const reconnectsRef = useRef(0);
  const downSinceRef = useRef(0);
  const lastAdvanceAtRef = useRef(Date.now());
  const keepFrameRef = useRef(false);
  const onHealthRef = useRef(onHealth);
  onHealthRef.current = onHealth;
  const [phase, setPhase] = useState<Phase>(camera.status === "offline" ? "offline" : "connecting");
  const [health, setHealth] = useState<PlaybackHealth>("idle");
  const [hasFrame, setHasFrame] = useState(false);
  const [rebuilding, setRebuilding] = useState(false);
  const [frozenMs, setFrozenMs] = useState(0);
  const [muted, setMuted] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const pageHiddenRef = useRef(typeof document !== "undefined" && document.visibilityState === "hidden");
  const displayHealth = stallDisplayHealth({
    frozenMs,
    rebuilding,
    interrupted: phase === "interrupted",
    live: health === "live" || hasFrame,
  });
  const badge = playbackBadge(
    camera,
    displayHealth === "idle" && health !== "idle" ? health : displayHealth,
  );
  const chip = playerStatusChip({
    health: displayHealth,
    rebuilding,
    frozenMs,
    interrupted: phase === "interrupted",
    connecting: phase === "connecting" && !hasFrame,
  });
  const bufferDot = showBufferingDot(frozenMs) && !rebuilding && phase !== "interrupted";

  const reportHealth = useCallback((next: PlaybackHealth) => {
    setHealth(next);
    onHealthRef.current?.(next);
  }, []);

  const resumeFromBackground = useCallback(() => {
    pageHiddenRef.current = false;
    const element = video.current;
    const now = Date.now();
    lastAdvanceAtRef.current = now;
    downSinceRef.current = 0;
    keepFrameRef.current = true;
    setFrozenMs(0);
    setRebuilding(false);
    if (element && element.readyState >= 2) {
      setHasFrame(true);
      setPhase("playing");
      reportHealth("live");
      void element.play().catch(() => undefined);
    }
  }, [reportHealth]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        pageHiddenRef.current = true;
        return;
      }
      resumeFromBackground();
    };
    const onPageShow = () => resumeFromBackground();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [resumeFromBackground]);

  const retry = useCallback(() => {
    downSinceRef.current = Date.now();
    keepFrameRef.current = true;
    setRebuilding(true);
    setPhase("reconnecting");
    reportHealth("reconnecting");
    setAttempt((n) => n + 1);
  }, [reportHealth]);

  const resumeIfStalled = useCallback(() => {
    const element = video.current;
    const now = Date.now();
    const advancing = Boolean(element && element.currentTime > 0 && now - lastAdvanceAtRef.current < 1_500);
    if (element && element.readyState >= 2 && !element.error) {
      void element.play().catch(() => undefined);
    }
    if (
      !shouldRestartAfterResume({
        lastAdvanceAt: lastAdvanceAtRef.current,
        now,
        advancing,
        stalled: Boolean(element?.error),
      })
    ) {
      return;
    }
    retry();
  }, [retry]);

  useEffect(() => {
    const onOnline = () => resumeIfStalled();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [resumeIfStalled]);

  useEffect(() => {
    if (camera.status === "offline") {
      setPhase("offline");
      reportHealth("idle");
      return;
    }
    if (!active) {
      setPhase("connecting");
      reportHealth("reconnecting");
      return;
    }
    const element = video.current;
    if (!element) return;
    if (element.readyState >= 2) setHasFrame(true);

    const controller = new AbortController();
    let hls: Hls | null = null;
    let refreshTimer = 0;
    let reconnectTimer = 0;
    let startupTimer = 0;
    let watchdogTimer = 0;
    let maybeStart: (() => void) | null = null;
    let lastMediaTime = 0;
    let lastAdvanceAt = Date.now();
    let advancingSince = 0;
    let playingNow = false;
    let stallCount = 0;
    let recovering = false;
    let softRecoverTried = false;
    let softRecoverAt = 0;
    let stopped = false;
    let nativeAuthReload = false;
    let mode: "hls" | "native" | "unsupported" | "" = "";
    let lastHttpStatus = 0;
    lastAdvanceAtRef.current = lastAdvanceAt;
    if (!downSinceRef.current) downSinceRef.current = Date.now();

    const noteAdvance = () => {
      if (stopped) return false;
      if (element.currentTime > lastMediaTime + 0.01) {
        const now = Date.now();
        lastMediaTime = element.currentTime;
        lastAdvanceAt = now;
        lastAdvanceAtRef.current = now;
        if (!advancingSince) advancingSince = now;
        stallCount = 0;
        downSinceRef.current = 0;
        softRecoverTried = false;
        recovering = false;
        keepFrameRef.current = false;
        if (shouldResetBackoff(advancingSince, now)) reconnectsRef.current = 0;
        playingNow = true;
        setHasFrame(true);
        setFrozenMs(0);
        setRebuilding(false);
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

    const showFrozen = (now: number) => {
      const frozen = Math.max(0, now - lastAdvanceAt);
      setFrozenMs(frozen);
      if (!downSinceRef.current) downSinceRef.current = lastAdvanceAt;
      const interrupted = feedInterrupted(downSinceRef.current, now);
      if (interrupted) {
        setPhase("interrupted");
        reportHealth("interrupted");
        return;
      }
      if (playbackHasStalled(lastAdvanceAt, now)) {
        playingNow = false;
        setPhase("reconnecting");
        reportHealth("reconnecting");
        return;
      }
      if (framesAreFrozen(lastAdvanceAt, now)) {
        playingNow = false;
        setPhase("buffering");
        reportHealth("buffering");
        return;
      }
      if (element.readyState >= 2) {
        setPhase("playing");
        reportHealth("live");
      }
    };

    const scheduleReconnect = () => {
      if (stopped) return;
      reconnectsRef.current += 1;
      keepFrameRef.current = true;
      setRebuilding(true);
      const interrupted = feedInterrupted(downSinceRef.current, Date.now());
      setPhase(interrupted ? "interrupted" : "reconnecting");
      reportHealth(interrupted ? "interrupted" : "reconnecting");
      window.clearTimeout(reconnectTimer);
      const firstRetry = reconnectsRef.current <= 1;
      const delay = firstRetry
        ? 0
        : Math.max(
            reconnectDelayMs(reconnectsRef.current),
            tokenGateCooldownRemainingMs(Date.now(), barnId, camera.id),
          );
      reconnectTimer = window.setTimeout(() => {
        if (!stopped) setAttempt((n) => n + 1);
      }, delay);
    };

    const trySoftRecover = () => {
      if (!hls) return false;
      try {
        hls.recoverMediaError();
      } catch {
        /* Soft recovery is best-effort before a rebuild. */
      }
      const edge = liveEdgeSeekTarget(hls.liveSyncPosition);
      if (edge != null) {
        try {
          element.currentTime = edge;
        } catch {
          /* Seeking can fail if the media element is not ready. */
        }
      }
      try {
        hls.startLoad();
      } catch {
        /* startLoad is optional after recoverMediaError. */
      }
      return true;
    };

    const recover = (status = lastHttpStatus) => {
      if (stopped || recovering) return;
      if (!softRecoverTried && trySoftRecover()) {
        softRecoverTried = true;
        softRecoverAt = Date.now();
        showFrozen(Date.now());
        return;
      }
      recovering = true;
      playingNow = false;
      advancingSince = 0;
      if (shouldMintPlaybackToken({ token: tokenRef.current, expiresAt: expiresAtRef.current, status })) {
        tokenRef.current = "";
        expiresAtRef.current = "";
      }
      if (!downSinceRef.current) downSinceRef.current = Date.now();
      hls?.destroy();
      hls = null;
      scheduleReconnect();
    };

    const armRefresh = (expiresAt: string) => {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        void refreshToken();
      }, nextRefreshDelayMs(expiresAt));
    };

    const refreshToken = async () => {
      const result = await runScheduledTokenRefresh({
        barnId,
        cameraId: camera.id,
        expiresAt: expiresAtRef.current,
        signal: controller.signal,
        fetcher: tokenFetcher,
      });
      if (stopped) return;
      if (result.action === "refreshed") {
        tokenRef.current = result.token.token;
        expiresAtRef.current = result.token.expiresAt;
        armRefresh(result.token.expiresAt);
        const url = playlistUrl(result.token.token, result.token.playbackPath);
        currentPlaylist = url;
        // Healthy refresh keeps the current session. Native src reloads only after the old token fails.
        if (mode === "native" && nativeTokenRefreshAction({ authFailed: false }) === "reload-src") {
          element.src = url;
          void element.play().catch(() => undefined);
        }
        return;
      }
      if (result.action === "retry") {
        window.clearTimeout(refreshTimer);
        refreshTimer = window.setTimeout(() => {
          void refreshToken();
        }, result.delayMs);
        return;
      }
      recover();
    };

    const onPlaying = () => {
      playingNow = true;
      noteAdvance();
    };
    const onTimeUpdate = () => {
      noteAdvance();
    };
    const onFrame = () => {
      if (element.readyState >= 2) setHasFrame(true);
    };
    const onNativeError = () => {
      if (nativeTokenRefreshAction({ authFailed: true }) === "reload-src" && currentPlaylist && !nativeAuthReload) {
        nativeAuthReload = true;
        element.src = currentPlaylist;
        void element.play().catch(() => undefined);
        return;
      }
      recover();
    };
    const onNativeWait = () => {
      if (stopped) return;
      showFrozen(Date.now());
    };
    element.addEventListener("playing", onPlaying);
    element.addEventListener("timeupdate", onTimeUpdate);
    element.addEventListener("loadeddata", onFrame);
    element.addEventListener("waiting", onNativeWait);
    element.addEventListener("stalled", onNativeWait);

    watchdogTimer = window.setInterval(() => {
      if (stopped) return;
      if (!tvMode && (pageHiddenRef.current || document.visibilityState === "hidden")) return;
      const now = Date.now();
      if (noteAdvance()) return;
      advancingSince = 0;
      if (playingNow || downSinceRef.current || element.readyState >= 2) showFrozen(now);
      const action = nextRecoveryAction({
        stalledMs: now - lastAdvanceAt,
        softRecoverTried,
        rebuilding: recovering,
      });
      if (action === "soft-recover") recover();
      else if (action === "rebuild" && now - softRecoverAt >= 5_000) recover();
    }, 1000);

    (async () => {
      if (element.readyState < 2) {
        setPhase(reconnectsRef.current === 0 && attempt === 0 ? "connecting" : "reconnecting");
        reportHealth(reconnectsRef.current === 0 && attempt === 0 ? "idle" : "reconnecting");
        if (reconnectsRef.current > 0 || attempt > 0) setRebuilding(true);
      }
      let issued;
      if (!shouldMintPlaybackToken({ token: tokenRef.current, expiresAt: expiresAtRef.current })) {
        issued = { token: tokenRef.current, expiresAt: expiresAtRef.current, playbackPath: "" };
      } else {
        try {
          issued = tokenFetcher
            ? await fetchCameraTokenGated(barnId, camera.id, controller.signal, tokenFetcher)
            : await fetchCameraTokenGated(barnId, camera.id, controller.signal);
        } catch (error) {
          if (!controller.signal.aborted) {
            const status = error && typeof error === "object" && "status" in error ? Number((error as { status: number }).status) : 0;
            if (status === 429) {
              noteTokenRateLimit(
                error && typeof error === "object" && "retryAfterSeconds" in error
                  ? Number((error as { retryAfterSeconds: number }).retryAfterSeconds)
                  : 0,
                Date.now(),
                barnId,
                camera.id,
              );
              if (!downSinceRef.current) downSinceRef.current = Date.now();
              scheduleReconnect();
              return;
            }
            recover(status);
          }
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
      const managedMediaSource = typeof (globalThis as { ManagedMediaSource?: unknown }).ManagedMediaSource !== "undefined";
      mode = hlsPlaybackMode(
        HlsPlayer.isSupported(),
        element.canPlayType("application/vnd.apple.mpegurl"),
        managedMediaSource,
      );
      if (mode === "native") {
        element.addEventListener("error", onNativeError);
        element.src = url;
        void element.play().catch(() => undefined);
      } else if (mode !== "hls") {
        setPhase("error");
        reportHealth("interrupted");
        return;
      } else {
        const retryPolicy = hlsCellularLoadPolicy();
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
          const details = String(data.details ?? "");
          const status = data.response?.code;
          if (details === "bufferStalledError") {
            stallCount += 1;
            showFrozen(Date.now());
            return;
          }
          if (status) lastHttpStatus = status;
          if (status === 429) {
            noteTokenRateLimit(retryAfterSecondsFromHls(data), Date.now(), barnId, camera.id);
            if (!downSinceRef.current) downSinceRef.current = Date.now();
            scheduleReconnect();
            return;
          }
          if (
            hlsErrorNeedsRecovery({
              fatal: Boolean(data.fatal),
              details,
              status,
              stallCount,
            })
          ) {
            recover(status);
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
      element.removeEventListener("loadeddata", onFrame);
      element.removeEventListener("waiting", onNativeWait);
      element.removeEventListener("stalled", onNativeWait);
      element.removeEventListener("error", onNativeError);
      if (maybeStart) element.removeEventListener("progress", maybeStart);
      hls?.destroy();
      if (!keepFrameRef.current) {
        element.removeAttribute("src");
        element.load();
      }
    };
  }, [active, attempt, barnId, camera.hasMain, camera.id, camera.mainPlaybackPath, camera.playbackPath, camera.status, quality, reportHealth, tokenFetcher, tvMode]);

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
          controls={!compact && !tvMode && phase === "playing"}
          aria-label={`${camera.name} live view`}
          onClick={() => {
            if (!tvMode && muted) unmute();
          }}
          onVolumeChange={(event) => {
            if (tvMode) {
              event.currentTarget.muted = true;
              setMuted(true);
              return;
            }
            setMuted(event.currentTarget.muted);
          }}
        />
        {bufferDot && (
          <span className="bw-buffer-dot" data-testid="barn-watch-buffer-dot" aria-hidden="true" />
        )}
        {chip && phase !== "interrupted" && phase !== "offline" && phase !== "error" && (
          <div className="bw-status-chip" role="status">
            {chip}
          </div>
        )}
        {phase === "interrupted" && (
          <div className={`bw-overlay${hasFrame ? " is-quiet" : ""}`} role="alert">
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
        {phase === "playing" && muted && !compact && !tvMode && (
          <button type="button" className="bw-btn-quiet bw-unmute" onClick={unmute}>
            Tap for sound
          </button>
        )}
      </div>
    </div>
  );
}
