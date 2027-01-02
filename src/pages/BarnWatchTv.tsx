import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { ApiError } from "../api";
import CameraPlayer from "../barn-watch/CameraPlayer";
import {
  TV_ACK_COPY,
  TV_SOUND_UNLOCK_COPY,
  alertTypeLabel,
  criticalAlarms,
  formatAlarmTime,
  readMutedPreference,
  shouldPlayAlarmSound,
  warningAlarms,
  writeMutedPreference,
} from "../barn-watch/tv/alarms";
import { claimTvPairing, createTvPairing, fetchTvSnapshot, requestTvCameraToken, TV_POLL_MS, TV_RETRY_MS } from "../barn-watch/tv/api";
import { dueCountdownLabel, formatDueDate, healthChip, modeLabel, tvClockParts } from "../barn-watch/tv/clock";
import { activateTvControl, moveTvFocus } from "../barn-watch/tv/focus";
import { emptyPairingState, PAIRING_INSTRUCTION, reducePairing, shouldPollClaim } from "../barn-watch/tv/pairing";
import { barnIdFromPlaybackPath, marePanelHidden } from "../barn-watch/tv/parse";
import { alarmAudioUnlocked, playAlarmBurst, unlockAlarmAudio } from "../barn-watch/tv/sound";
import {
  clearStoredPairing,
  clearStoredSession,
  readStoredSession,
  writeStoredSession,
} from "../barn-watch/tv/storage";
import type { TvCamera, TvSnapshot } from "../barn-watch/tv/types";
import { requestScreenWakeLock, wakeLockIsHeld } from "../barn-watch/tv/wakeLock";
import type { BarnCamera } from "../barn-watch/types";
import "../barn-watch/tv/barn-watch-tv.css";

function asBarnCamera(camera: TvCamera, barnId: string): BarnCamera {
  return {
    id: camera.id,
    name: camera.name,
    hasMain: camera.hasMain,
    hasSnapshot: camera.hasSnapshot,
    status: camera.status,
    isTest: camera.isTest,
    playbackPath: barnId ? `/api/barns/${encodeURIComponent(barnId)}/cameras/${encodeURIComponent(camera.id)}/hls/index.m3u8` : "",
    mainPlaybackPath: barnId ? `/api/barns/${encodeURIComponent(barnId)}/cameras/${encodeURIComponent(camera.id)}/hls/main/index.m3u8` : "",
    snapshotPath: "",
    pausedUntil: null,
    pausedBy: null,
  };
}

export default function BarnWatchTv() {
  const [pairing, dispatch] = useReducer(reducePairing, undefined, emptyPairingState);
  const [snapshot, setSnapshot] = useState<TvSnapshot | null>(null);
  const [connectionLost, setConnectionLost] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [muted, setMuted] = useState(() => readMutedPreference());
  const [unlocked, setUnlocked] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const snapshotRef = useRef<TvSnapshot | null>(null);
  const barnIdRef = useRef(readStoredSession()?.barnId ?? "");
  const connectionLostRef = useRef(false);
  const pollTimer = useRef(0);
  const claimTimer = useRef(0);
  const wakeLock = useRef<WakeLockSentinel | null>(null);
  const soundTimer = useRef(0);

  useEffect(() => {
    const previous = document.title;
    document.title = "Barn Watch TV · Stayblz";
    let robots = document.querySelector('meta[name="robots"]');
    const created = !robots;
    if (!robots) {
      robots = document.createElement("meta");
      robots.setAttribute("name", "robots");
      document.head.appendChild(robots);
    }
    const previousRobots = robots.getAttribute("content");
    robots.setAttribute("content", "noindex, nofollow");
    document.documentElement.classList.add("bw-tv-root");
    return () => {
      document.title = previous;
      if (created) robots?.remove();
      else if (previousRobots) robots?.setAttribute("content", previousRobots);
      document.documentElement.classList.remove("bw-tv-root");
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        event.preventDefault();
        moveTvFocus(event.key === "ArrowRight" ? "right" : "down");
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        event.preventDefault();
        moveTvFocus(event.key === "ArrowLeft" ? "left" : "up");
      } else if (event.key === "Enter") {
        if (document.activeElement instanceof HTMLElement && document.activeElement.matches("[data-tv-control]")) {
          event.preventDefault();
          activateTvControl();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  const wakeLockWanted = useRef(true);
  const holdWakeLock = useCallback(async () => {
    if (!wakeLockWanted.current || wakeLockIsHeld(wakeLock.current)) return;
    const sentinel = await requestScreenWakeLock();
    if (!wakeLockWanted.current) {
      void sentinel?.release().catch(() => undefined);
      return;
    }
    wakeLock.current = sentinel;
    sentinel?.addEventListener("release", () => {
      if (wakeLock.current === sentinel) wakeLock.current = null;
      if (wakeLockWanted.current && document.visibilityState === "visible") void holdWakeLock();
    });
  }, []);

  useEffect(() => {
    wakeLockWanted.current = true;
    void holdWakeLock();
    const onVisible = () => {
      if (document.visibilityState === "visible") void holdWakeLock();
    };
    const keepAwake = window.setInterval(() => {
      if (document.visibilityState === "visible") void holdWakeLock();
    }, 15_000);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      wakeLockWanted.current = false;
      window.clearInterval(keepAwake);
      document.removeEventListener("visibilitychange", onVisible);
      void wakeLock.current?.release().catch(() => undefined);
    };
  }, [holdWakeLock]);

  const beginPairing = useCallback(async () => {
    dispatch({ type: "request" });
    clearStoredPairing();
    try {
      const created = await createTvPairing();
      dispatch({ type: "created", pairing: created });
    } catch (caught) {
      if (caught instanceof ApiError && (caught.status === 404 || caught.code === "route_not_found")) {
        dispatch({ type: "unavailable", message: "Barn Watch TV is not available right now." });
        return;
      }
      dispatch({ type: "fail", message: caught instanceof Error ? caught.message : "A pairing code could not be created." });
    }
  }, []);

  const loadSnapshot = useCallback(async () => {
    try {
      const next = await fetchTvSnapshot();
      snapshotRef.current = next;
      setSnapshot(next);
      connectionLostRef.current = false;
      setConnectionLost(false);
      if (!barnIdRef.current && next.cameras[0]) {
        try {
          const token = await requestTvCameraToken("", next.cameras[0].id);
          const barnId = barnIdFromPlaybackPath(token.playbackPath);
          if (barnId) {
            barnIdRef.current = barnId;
            writeStoredSession({
              paired: true,
              barnId,
              displayName: next.display.name,
              expiresAt: next.display.expiresAt,
            });
          }
        } catch {
          /* playback can wait for the next poll */
        }
      }
      return true;
    } catch (caught) {
      if (caught instanceof ApiError && (caught.status === 401 || caught.code === "tv_session_invalid")) {
        clearStoredSession();
        snapshotRef.current = null;
        setSnapshot(null);
        dispatch({ type: "session_invalid" });
        return false;
      }
      connectionLostRef.current = true;
      setConnectionLost(true);
      return false;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const boot = async () => {
      dispatch({ type: "boot" });
      const stored = readStoredSession();
      if (stored) {
        dispatch({
          type: "resume_session",
          barnId: stored.barnId,
          displayName: stored.displayName,
          expiresAt: stored.expiresAt,
        });
        barnIdRef.current = stored.barnId;
        const ok = await loadSnapshot();
        if (cancelled) return;
        if (ok) return;
        if (snapshotRef.current) return;
      }
      clearStoredPairing();
      await beginPairing();
    };
    void boot();
    return () => {
      cancelled = true;
    };
  }, [beginPairing, loadSnapshot]);

  useEffect(() => {
    dispatch({ type: "tick", now });
  }, [now]);

  useEffect(() => {
    if (!shouldPollClaim(pairing, now)) return;
    let stopped = false;
    const poll = async () => {
      try {
        const claimed = await claimTvPairing(pairing.pairingId, pairing.claimSecret);
        if (stopped) return;
        if (claimed.status === "pending") {
          dispatch({ type: "pending" });
          return;
        }
        writeStoredSession({
          paired: true,
          barnId: claimed.barnId,
          displayName: claimed.display.name,
          expiresAt: claimed.display.expiresAt,
        });
        clearStoredPairing();
        barnIdRef.current = claimed.barnId;
        dispatch({
          type: "approved",
          barnId: claimed.barnId,
          displayName: claimed.display.name,
          expiresAt: claimed.display.expiresAt,
        });
        await loadSnapshot();
      } catch (caught) {
        if (stopped) return;
        if (caught instanceof ApiError && (caught.status === 410 || caught.code === "barn_watch_tv_pairing_gone")) {
          dispatch({ type: "gone" });
          clearStoredPairing();
          return;
        }
      }
    };
    void poll();
    claimTimer.current = window.setInterval(() => void poll(), Math.max(3, pairing.interval) * 1000);
    return () => {
      stopped = true;
      window.clearInterval(claimTimer.current);
    };
  }, [loadSnapshot, pairing.claimSecret, pairing.interval, pairing.pairingId, pairing.phase]);

  useEffect(() => {
    if (pairing.phase === "requesting" && pairing.message === "This TV needs to be paired again.") {
      void beginPairing();
    }
  }, [beginPairing, pairing.message, pairing.phase]);

  useEffect(() => {
    if (pairing.phase !== "approved") return;
    let stopped = false;
    const tick = async () => {
      if (stopped) return;
      await loadSnapshot();
      if (!stopped) pollTimer.current = window.setTimeout(() => void tick(), connectionLostRef.current ? TV_RETRY_MS : TV_POLL_MS);
    };
    pollTimer.current = window.setTimeout(() => void tick(), TV_POLL_MS);
    const onOnline = () => void loadSnapshot();
    const onVisible = () => {
      if (document.visibilityState === "visible") void loadSnapshot();
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearTimeout(pollTimer.current);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadSnapshot, pairing.phase]);

  const alarms = snapshot ? criticalAlarms(snapshot.alerts) : [];
  const warnings = snapshot ? warningAlarms(snapshot.alerts) : [];
  const playSound = snapshot ? shouldPlayAlarmSound({ alerts: snapshot.alerts, muted, unlocked }) : false;

  useEffect(() => {
    window.clearInterval(soundTimer.current);
    if (!playSound) return;
    playAlarmBurst();
    soundTimer.current = window.setInterval(() => playAlarmBurst(), 4000);
    return () => window.clearInterval(soundTimer.current);
  }, [playSound]);

  const unlock = async () => {
    const ok = await unlockAlarmAudio();
    setUnlocked(ok || alarmAudioUnlocked());
    void holdWakeLock();
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    } catch {
      /* some TV browsers block fullscreen until a later press */
    }
  };

  const toggleMute = () => {
    setMuted((current) => {
      const next = !current;
      writeMutedPreference(next);
      return next;
    });
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      /* keep the button available */
    }
  };

  const clock = tvClockParts(now);
  const barnId = pairing.barnId || barnIdRef.current;
  const foaling = snapshot?.cameras.filter((camera) => camera.mode === "foaling") ?? [];
  const others = snapshot?.cameras.filter((camera) => camera.mode !== "foaling") ?? [];
  const primary = foaling[0] ?? null;
  const extraFoaling = foaling.slice(1);
  const hideMare = marePanelHidden(snapshot?.partial);
  const mare = hideMare ? null : (primary?.mare ?? snapshot?.mare ?? null);

  if (pairing.phase !== "approved") {
    return (
      <div className="bw-tv bw-tv-pair" data-testid="barn-watch-tv-pair">
        <p className="bw-tv-kicker">Stayblz · Barn Watch</p>
        <h1>Pair this TV</h1>
        {pairing.phase === "waiting" || pairing.phase === "expired" ? (
          <p className="bw-tv-code" data-testid="barn-watch-tv-code">
            {pairing.displayCode}
          </p>
        ) : (
          <p className="bw-tv-code is-wait">{pairing.phase === "unavailable" || pairing.phase === "error" ? "—" : "······"}</p>
        )}
        <p className="bw-tv-instruction">{PAIRING_INSTRUCTION}</p>
        {pairing.phase === "waiting" ? <p className="bw-tv-wait">Waiting for approval…</p> : null}
        {pairing.message ? (
          <p className="bw-tv-message" role="alert">
            {pairing.message}
          </p>
        ) : null}
        {pairing.phase === "expired" || pairing.phase === "error" || pairing.phase === "unavailable" ? (
          <button type="button" className="bw-tv-btn" data-tv-control data-testid="barn-watch-tv-new-code" onClick={() => void beginPairing()}>
            New code
          </button>
        ) : null}
        {!unlocked ? (
          <button type="button" className="bw-tv-btn" data-tv-control data-testid="barn-watch-tv-unlock" onClick={() => void unlock()}>
            {TV_SOUND_UNLOCK_COPY}
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className={`bw-tv${alarms.length ? " is-alarm" : ""}`} data-testid="barn-watch-tv-dashboard">
      {connectionLost ? (
        <div className="bw-tv-offline" role="status" data-testid="barn-watch-tv-offline">
          Connection lost, retrying
        </div>
      ) : null}
      {alarms[0] ? (
        <div className="bw-tv-alarm" role="alert" data-testid="barn-watch-tv-alarm">
          <strong>
            {alarms[0].cameraName} · {alertTypeLabel(alarms[0].type)}
          </strong>
          <span>{formatAlarmTime(alarms[0].at)} MT</span>
          <span>{TV_ACK_COPY}</span>
        </div>
      ) : null}
      <header className="bw-tv-head">
        <div>
          <p className="bw-tv-kicker">Stayblz · {snapshot?.barn.name ?? pairing.displayName}</p>
          <p className="bw-tv-status">{connectionLost ? "Reconnecting" : "Connected"}</p>
        </div>
        <div className="bw-tv-clock" data-testid="barn-watch-tv-clock">
          <p className="bw-tv-clock-time">{clock.time}</p>
          <p className="bw-tv-clock-date">
            {clock.date} · {clock.zone}
          </p>
        </div>
      </header>

      <main className="bw-tv-main">
        <section className="bw-tv-stage">
          {primary ? (
            <article className="bw-tv-hero">
              <div className="bw-tv-hero-meta">
                <h2>
                  {primary.name} · {modeLabel(primary.mode)}
                </h2>
                <span className={`bw-tv-chip${healthChip(primary) === "Live" ? " is-live" : ""}`}>{healthChip(primary)}</span>
              </div>
              {barnId ? (
                <CameraPlayer
                  barnId={barnId}
                  camera={asBarnCamera(primary, barnId)}
                  quality={primary.hasMain && foaling.length === 1 ? "main" : "sub"}
                  compact
                  hideTitle
                  tvMode
                  tokenFetcher={requestTvCameraToken}
                />
              ) : (
                <p className="bw-tv-wait">Opening the stall camera…</p>
              )}
            </article>
          ) : (
            <p className="bw-tv-empty">No stalls are on Foaling</p>
          )}
          {extraFoaling.map((camera) => (
            <article key={camera.id} className="bw-tv-hero is-extra">
              <div className="bw-tv-hero-meta">
                <h2>
                  {camera.name} · {modeLabel(camera.mode)}
                </h2>
                <span className="bw-tv-chip">{healthChip(camera)}</span>
              </div>
              {barnId ? (
                <CameraPlayer barnId={barnId} camera={asBarnCamera(camera, barnId)} quality="sub" compact hideTitle tvMode tokenFetcher={requestTvCameraToken} />
              ) : null}
            </article>
          ))}
        </section>
        <aside className="bw-tv-rail">
          {hideMare ? null : mare ? (
            <section className="bw-tv-mare" data-testid="barn-watch-tv-mare">
              <h2>{mare.name}</h2>
              <p className="bw-tv-due">{dueCountdownLabel(mare.daysUntilDue, mare.dueDate)}</p>
              <p>Due {formatDueDate(mare.dueDate)}</p>
              {mare.postureLabel ? <p>{mare.postureLabel}</p> : null}
            </section>
          ) : primary ? (
            <section className="bw-tv-mare" data-testid="barn-watch-tv-mare">
              <h2>{primary.name}</h2>
              <p>Mare details unavailable</p>
            </section>
          ) : null}
          {warnings.length ? (
            <ul className="bw-tv-warnings" data-testid="barn-watch-tv-warnings">
              {warnings.map((alert) => (
                <li key={alert.id}>
                  {alert.cameraName} · {alertTypeLabel(alert.type)} · {formatAlarmTime(alert.at)} MT
                </li>
              ))}
            </ul>
          ) : null}
          <section className="bw-tv-others">
            <h3>Other cameras</h3>
            {others.length === 0 ? <p className="bw-tv-wait">No other cameras</p> : null}
            {others.slice(0, 4).map((camera) => (
              <article key={camera.id} className="bw-tv-small">
                <div className="bw-tv-hero-meta">
                  <h4>
                    {camera.name} · {modeLabel(camera.mode)}
                  </h4>
                  <span className="bw-tv-chip">{healthChip(camera)}</span>
                </div>
                {barnId ? (
                  <CameraPlayer barnId={barnId} camera={asBarnCamera(camera, barnId)} quality="sub" compact hideTitle tvMode tokenFetcher={requestTvCameraToken} />
                ) : null}
              </article>
            ))}
          </section>
        </aside>
      </main>

      <footer className="bw-tv-foot">
        <div className="bw-tv-controls">
          {!unlocked ? (
            <button type="button" className="bw-tv-btn" data-tv-control data-testid="barn-watch-tv-unlock" onClick={() => void unlock()}>
              {TV_SOUND_UNLOCK_COPY}
            </button>
          ) : null}
          <button type="button" className="bw-tv-btn" data-tv-control data-testid="barn-watch-tv-mute" aria-pressed={muted} onClick={toggleMute}>
            {muted ? "Unmute alarm" : "Mute alarm"}
          </button>
          <button type="button" className="bw-tv-btn" data-tv-control data-testid="barn-watch-tv-fullscreen" onClick={() => void toggleFullscreen()}>
            {fullscreen ? "Exit full screen" : "Full screen"}
          </button>
        </div>
        <p className="bw-tv-cast">Cast this tab from Chrome or Edge, or open this page in the TV browser. Keep the screen awake if this TV has no wake lock.</p>
      </footer>
    </div>
  );
}
