import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ApiError } from "../api";
import ActiveAlertBanner from "../barn-watch/ActiveAlertBanner";
import AlertHistory from "../barn-watch/AlertHistory";
import AllBarnsWatch from "../barn-watch/AllBarnsWatch";
import BarnManageSheet from "../barn-watch/BarnManageSheet";
import CameraGrid from "../barn-watch/CameraGrid";
import CameraSettings from "../barn-watch/CameraSettings";
import DevicePill from "../barn-watch/DevicePill";
import FullscreenWatch from "../barn-watch/FullscreenWatch";
import PairTvPanel from "../barn-watch/PairTvPanel";
import SettingsCog from "../barn-watch/SettingsCog";
import SetupBarnWatch from "../barn-watch/SetupBarnWatch";
import WatchAlertsPanel from "../barn-watch/WatchAlertsPanel";
import WhoCanWatch from "../barn-watch/WhoCanWatch";
import { barnWatchAlertControlsAvailable, getCameraCapacity, getCameraMonitoring, listBarnCameras, listWatchableBarns } from "../barn-watch/api";
import { alarmCameraIds, camerasForGrid } from "../barn-watch/grid";
import type { BarnCamera, CameraModeState, WatchableBarn, WatchEvent } from "../barn-watch/types";
import { StayblzLoading } from "../components/StartupLoader";
import { useFeatureGate } from "../features/flags";
import { useWorkspace } from "../workspace";
import "../barn-watch/barn-watch.css";
import "../components/stable-glass.css";

type WatchTab = "cameras" | "alerts" | "people";

export default function BarnWatch() {
  const { cameraId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { active, stables, select } = useWorkspace();
  const features = useFeatureGate();
  const barnWatchOn = features.flags.barnWatch;
  const barnWatchTvOn = features.flags.barnWatchTv;
  const invitedBarn = params.get("barn") ?? "";
  const barnId = invitedBarn || active?.id || "";
  const barn = stables.find((row) => row.id === barnId) ?? active;
  const [cameras, setCameras] = useState<BarnCamera[] | null>(null);
  const [error, setError] = useState("");
  const [unavailable, setUnavailable] = useState(false);
  const [reload, setReload] = useState(0);
  const [events, setEvents] = useState<WatchEvent[]>([]);
  const owner = barn?.role === "owner";
  const canManage = barn?.role === "owner" || barn?.role === "manager";
  const onEvents = useCallback((rows: WatchEvent[]) => setEvents(rows), []);
  const [modeStates, setModeStates] = useState<Record<string, CameraModeState>>({});
  const [modeReload, setModeReload] = useState(0);
  const [settingsId, setSettingsId] = useState("");
  const [historyId, setHistoryId] = useState("");
  const [setupOpen, setSetupOpen] = useState(false);
  const [pairTvOpen, setPairTvOpen] = useState(false);
  const [setupOffered, setSetupOffered] = useState(false);
  const [tab, setTab] = useState<WatchTab>("cameras");
  const [alertControls, setAlertControls] = useState(false);
  const [watchBarns, setWatchBarns] = useState<WatchableBarn[] | null | undefined>(undefined);
  const [barnsError, setBarnsError] = useState("");
  const [manageBarnId, setManageBarnId] = useState("");
  const [selfServe, setSelfServe] = useState(false);
  const [selfServeBarns, setSelfServeBarns] = useState<Set<string>>(new Set());
  const onCameraPause = useCallback((cameraId: string, pausedUntil: string | null, pausedBy: string | null) => {
    setCameras((rows) => (rows ? rows.map((camera) => (camera.id === cameraId ? { ...camera, pausedUntil, pausedBy } : camera)) : rows));
  }, []);

  useEffect(() => {
    const previous = document.title;
    document.title = "Barn Watch · Stayblz";
    return () => {
      document.title = previous;
    };
  }, []);

  useEffect(() => {
    if (invitedBarn && stables.some((row) => row.id === invitedBarn) && active?.id !== invitedBarn) select(invitedBarn);
  }, [invitedBarn, stables, active?.id, select]);

  useEffect(() => {
    if (!features.ready || !barnWatchOn) return;
    const controller = new AbortController();
    setBarnsError("");
    setWatchBarns(undefined);
    void listWatchableBarns(controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setWatchBarns(rows);
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        setWatchBarns(null);
        setBarnsError(caught instanceof Error ? caught.message : "The barns could not be loaded.");
      });
    return () => controller.abort();
  }, [barnWatchOn, features.ready, reload]);

  const multiBarn = Array.isArray(watchBarns) && watchBarns.length > 1;
  const showAllBarns = multiBarn && !invitedBarn && !cameraId;
  const ownedBarnIds = useMemo(() => new Set(stables.filter((row) => row.role === "owner").map((row) => row.id)), [stables]);

  useEffect(() => {
    if (!barnId || !features.ready || !barnWatchOn || showAllBarns || watchBarns === undefined) return;
    const controller = new AbortController();
    setError("");
    setUnavailable(false);
    setCameras(null);
    void listBarnCameras(barnId, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setCameras(rows);
      })
      .catch((caught) => {
        if (controller.signal.aborted) return;
        if (caught instanceof ApiError && (caught.status === 404 || caught.status === 403)) {
          setUnavailable(true);
          return;
        }
        setError(caught instanceof Error ? caught.message : "The cameras could not be loaded.");
      });
    return () => controller.abort();
  }, [barnId, barnWatchOn, features.ready, reload, showAllBarns, watchBarns]);

  useEffect(() => {
    if (!owner || !barnId || showAllBarns) {
      setSelfServe(false);
      return;
    }
    const controller = new AbortController();
    void getCameraCapacity(barnId, controller.signal)
      .then((capacity) => {
        if (!controller.signal.aborted) setSelfServe(!!capacity);
      })
      .catch(() => {
        if (!controller.signal.aborted) setSelfServe(false);
      });
    return () => controller.abort();
  }, [barnId, owner, showAllBarns, reload]);

  useEffect(() => {
    if (!showAllBarns || !watchBarns) {
      setSelfServeBarns(new Set());
      return;
    }
    const owned = watchBarns.filter((barn) => ownedBarnIds.has(barn.id));
    if (!owned.length) {
      setSelfServeBarns(new Set());
      return;
    }
    const controller = new AbortController();
    void Promise.all(owned.map((barn) => getCameraCapacity(barn.id, controller.signal).then((capacity) => (capacity ? barn.id : ""))))
      .then((ids) => {
        if (!controller.signal.aborted) setSelfServeBarns(new Set(ids.filter(Boolean)));
      })
      .catch(() => {
        if (!controller.signal.aborted) setSelfServeBarns(new Set());
      });
    return () => controller.abort();
  }, [ownedBarnIds, showAllBarns, watchBarns, reload]);

  useEffect(() => {
    const probeId = cameras?.[0]?.id;
    if (!barnId || !probeId) {
      setAlertControls(false);
      return;
    }
    const controller = new AbortController();
    void barnWatchAlertControlsAvailable(barnId, probeId, controller.signal)
      .then((ok) => {
        if (!controller.signal.aborted) setAlertControls(ok);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAlertControls(false);
      });
    return () => controller.abort();
  }, [barnId, cameras?.[0]?.id]);

  useEffect(() => {
    if (!barnId || !cameras?.length) {
      setModeStates({});
      return;
    }
    const controller = new AbortController();
    setModeStates(Object.fromEntries(cameras.map((camera) => [camera.id, { status: "loading" } satisfies CameraModeState])));
    void Promise.all(
      cameras.map((camera) =>
        getCameraMonitoring(barnId, camera.id, controller.signal)
          .then((monitoring) => [camera.id, { status: "ready", mode: monitoring.mode } satisfies CameraModeState] as const)
          .catch((caught) => {
            const message = caught instanceof ApiError ? caught.message : "Camera settings could not be loaded.";
            return [camera.id, { status: "error", message } satisfies CameraModeState] as const;
          }),
      ),
    ).then((rows) => {
      if (!controller.signal.aborted) setModeStates(Object.fromEntries(rows));
    });
    return () => controller.abort();
  }, [barnId, cameras, modeReload]);

  useEffect(() => {
    if (setupOffered || !canManage || !cameras || cameras.length > 0) return;
    setSetupOpen(true);
    setSetupOffered(true);
  }, [cameras, canManage, setupOffered]);

  const camera = cameras?.find((row) => row.id === cameraId) ?? null;
  const settingsCamera = cameras?.find((row) => row.id === settingsId) ?? null;
  const historyCamera = cameras?.find((row) => row.id === historyId) ?? null;
  const barnName = useMemo(() => barn?.name ?? "this barn", [barn?.name]);
  const alarmIds = useMemo(() => alarmCameraIds(events, cameras ?? []), [cameras, events]);
  const ordered = useMemo(() => camerasForGrid(cameras ?? [], alarmIds), [alarmIds, cameras]);
  const barnQuery = invitedBarn ? `?barn=${encodeURIComponent(invitedBarn)}` : "";

  if (features.ready && !barnWatchOn) {
    return (
      <div className="overview sg-page bw-page">
        <header className="bw-head">
          <p className="bw-kicker">My Barn</p>
          <h1>Barn Watch</h1>
        </header>
        <section className="gx-glass bw-empty">
          <p>Barn Watch isn't available for this barn.</p>
          <Link className="bw-btn-quiet" to="/workspace">
            Back to workspace
          </Link>
        </section>
      </div>
    );
  }

  if (!features.ready || (barnWatchOn && watchBarns === undefined && !barnsError)) {
    return (
      <div className="overview sg-page bw-page">
        <StayblzLoading label="Loading cameras…" />
      </div>
    );
  }

  if (barnsError && watchBarns === null && !barnId) {
    return (
      <div className="overview sg-page bw-page">
        <header className="bw-head">
          <p className="bw-kicker">My Barn</p>
          <h1>Barn Watch</h1>
        </header>
        <section className="gx-glass bw-error" role="alert">
          <p>{barnsError}</p>
          <button type="button" className="bw-btn" onClick={() => setReload((n) => n + 1)}>
            Try again
          </button>
        </section>
      </div>
    );
  }

  if (showAllBarns && watchBarns) {
    const manageBarn = watchBarns.find((row) => row.id === manageBarnId) ?? null;
    return (
      <div className="overview sg-page bw-page">
        <header className="bw-head">
          <p className="bw-kicker">My Barn</p>
          <h1>Barn Watch</h1>
          <p className="bw-lead">Live cameras for every barn you can watch.</p>
        </header>
        <AllBarnsWatch
          barns={watchBarns}
          ownedBarnIds={selfServeBarns}
          onOpenBarn={(id) => {
            if (stables.some((row) => row.id === id)) select(id);
            navigate(`/workspace/barn-watch?barn=${encodeURIComponent(id)}`);
          }}
          onOpenCamera={(id, nextCamera) => {
            if (stables.some((row) => row.id === id)) select(id);
            navigate(`/workspace/barn-watch/${encodeURIComponent(nextCamera)}?barn=${encodeURIComponent(id)}`);
          }}
          onManage={setManageBarnId}
        />
        {manageBarn && selfServeBarns.has(manageBarn.id) ? (
          <BarnManageSheet
            barnId={manageBarn.id}
            barnName={manageBarn.name}
            onClose={() => setManageBarnId("")}
            onChanged={() => setReload((n) => n + 1)}
          />
        ) : null}
      </div>
    );
  }

  if (!barnId) {
    return (
      <div className="overview sg-page bw-page">
        <header className="bw-head">
          <p className="bw-kicker">My Barn</p>
          <h1>Barn Watch</h1>
        </header>
        <section className="gx-glass bw-empty">
          <p>Open a barn, or use a Barn Watch invite, to see the cameras.</p>
        </section>
      </div>
    );
  }

  return (
    <div className="overview sg-page bw-page">
      <header className="bw-head">
        <p className="bw-kicker">My Barn</p>
        <h1>Barn Watch</h1>
        <p className="bw-lead">Live cameras for {barnName}.</p>
        {!unavailable && barnId ? <DevicePill barnId={barnId} /> : null}
        {multiBarn ? (
          <Link className="bw-btn-quiet" to="/workspace/barn-watch">
            All barns
          </Link>
        ) : null}
        {canManage ? (
          <button type="button" className="bw-btn-quiet" onClick={() => setSetupOpen(true)}>
            Add cameras
          </button>
        ) : null}
        {owner && barnWatchTvOn ? (
          <button type="button" className="bw-btn-quiet bw-pair-tv-entry" onClick={() => setPairTvOpen(true)} data-testid="barn-watch-pair-tv-entry">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <rect x="3" y="5" width="18" height="12" rx="2" />
              <path d="M8 21h8M12 17v4" />
            </svg>
            Pair a TV
          </button>
        ) : null}
        {owner && selfServe ? (
          <button
            type="button"
            className="bw-settings-icon"
            aria-label={`Settings for ${barnName}`}
            title="Settings"
            onClick={() => setManageBarnId(barnId)}
          >
            <SettingsCog />
          </button>
        ) : null}
      </header>

      {!unavailable && barnId ? (
        <ActiveAlertBanner barnId={barnId} alertControls={alertControls} onEvents={onEvents} onCameraPause={onCameraPause} />
      ) : null}

      {pairTvOpen && owner && barnWatchTvOn && barnId ? <PairTvPanel barnId={barnId} onClose={() => setPairTvOpen(false)} /> : null}

      {unavailable && (
        <section className="gx-glass bw-empty">
          <p>Barn Watch isn't available for this barn.</p>
          <Link className="bw-btn-quiet" to="/workspace">
            Back to workspace
          </Link>
        </section>
      )}

      {!unavailable && error && (
        <section className="gx-glass bw-error" role="alert">
          <p>{error}</p>
          <button type="button" className="bw-btn" onClick={() => setReload((n) => n + 1)}>
            Try again
          </button>
        </section>
      )}

      {!unavailable && !error && cameras === null && <StayblzLoading label="Loading cameras…" />}

      {!unavailable && !error && cameras ? (
        <div className="bw-tabs" role="tablist" aria-label="Barn Watch">
          {(
            [
              ["cameras", "Cameras"],
              ["alerts", "Alerts"],
              ...(owner ? ([["people", "People"]] as const) : []),
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`bw-tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`bw-panel-${id}`}
              className={`bw-tab${tab === id ? " is-on" : ""}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {!unavailable && !error && cameras && tab === "cameras" && cameras.length === 0 && !setupOpen && (
        <section className="gx-glass bw-empty">
          <p>No cameras are set up for this barn yet.</p>
          {canManage ? (
            <button type="button" className="bw-btn" onClick={() => setSetupOpen(true)}>
              Set up Barn Watch
            </button>
          ) : null}
        </section>
      )}

      {!unavailable && !error && cameras && tab === "cameras" && cameras.length > 0 && (
        <div role="tabpanel" id="bw-panel-cameras" aria-labelledby="bw-tab-cameras">
          <CameraGrid
            key={barnId}
            barnId={barnId}
            cameras={cameras}
            alarmIds={alarmIds}
            modeStates={modeStates}
            canManage={!!canManage}
            alertControls={alertControls}
            paused={!!cameraId}
            onCameraPause={onCameraPause}
            onOpen={(id) => navigate(`/workspace/barn-watch/${encodeURIComponent(id)}${barnQuery}`)}
            onSettings={setSettingsId}
            onHistory={setHistoryId}
            onRetryMode={() => setModeReload((n) => n + 1)}
          />
        </div>
      )}

      {!unavailable && !error && cameras && tab === "alerts" && (
        <div role="tabpanel" id="bw-panel-alerts" aria-labelledby="bw-tab-alerts">
          <WatchAlertsPanel barnId={barnId} />
        </div>
      )}

      {!unavailable && !error && cameras && tab === "people" && owner ? (
        <div role="tabpanel" id="bw-panel-people" aria-labelledby="bw-tab-people">
          <WhoCanWatch barnId={barnId} />
        </div>
      ) : null}

      {!unavailable && !error && cameras && cameraId && !camera && (
        <section className="gx-glass bw-empty">
          <p>That camera isn't on this barn.</p>
          <Link className="bw-btn-quiet bw-back" to={`/workspace/barn-watch${barnQuery}`}>
            All cameras
          </Link>
        </section>
      )}

      {!unavailable && !error && setupOpen && canManage ? (
        <SetupBarnWatch
          barnId={barnId}
          onClose={() => setSetupOpen(false)}
          onDone={() => {
            setSetupOpen(false);
            setReload((n) => n + 1);
          }}
        />
      ) : null}

      {!unavailable && !error && camera && barnId && cameras && (
        <FullscreenWatch
          barnId={barnId}
          cameras={ordered}
          cameraId={camera.id}
          onClose={() => navigate(`/workspace/barn-watch${barnQuery}`)}
          onChange={(id) => navigate(`/workspace/barn-watch/${encodeURIComponent(id)}${barnQuery}`)}
          canManage={!!canManage}
          onSettings={() => setSettingsId(camera.id)}
        />
      )}

      {!unavailable && !error && historyCamera && barnId ? (
        <AlertHistory
          barnId={barnId}
          camera={historyCamera}
          canTrain={!!canManage}
          isOwner={!!owner}
          alertControls={alertControls}
          onClose={() => setHistoryId("")}
          onCameraPause={onCameraPause}
        />
      ) : null}

      {settingsCamera && canManage ? (
        <CameraSettings
          barnId={barnId}
          camera={settingsCamera}
          onClose={() => setSettingsId("")}
          onSaved={(next) =>
            setModeStates((current) => ({ ...current, [settingsCamera.id]: { status: "ready", mode: next.mode } }))
          }
        />
      ) : null}

      {manageBarnId && owner && selfServe ? (
        <BarnManageSheet
          barnId={barnId}
          barnName={barnName}
          onClose={() => setManageBarnId("")}
          onChanged={() => setReload((n) => n + 1)}
        />
      ) : null}
    </div>
  );
}
