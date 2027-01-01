import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ApiError } from "../api";
import ActiveAlertBanner from "../barn-watch/ActiveAlertBanner";
import AlertHistory from "../barn-watch/AlertHistory";
import CameraGrid from "../barn-watch/CameraGrid";
import CameraSettings from "../barn-watch/CameraSettings";
import DevicePill from "../barn-watch/DevicePill";
import FullscreenWatch from "../barn-watch/FullscreenWatch";
import SetupBarnWatch from "../barn-watch/SetupBarnWatch";
import WatchAlertsPanel from "../barn-watch/WatchAlertsPanel";
import WhoCanWatch from "../barn-watch/WhoCanWatch";
import AssignMareSheet from "../barn-watch/AssignMareSheet";
import FoalWatchList from "../barn-watch/FoalWatchList";
import LogSignSheet from "../barn-watch/LogSignSheet";
import MarkFoaledSheet from "../barn-watch/MarkFoaledSheet";
import { getCameraMonitoring, getWatchFoaling, listBarnCameras, listFoalingPicker } from "../barn-watch/api";
import { alarmCameraIds, camerasForGrid } from "../barn-watch/grid";
import type { BarnCamera, MareWatch, MonitorMode, WatchEvent } from "../barn-watch/types";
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
  const [modes, setModes] = useState<Record<string, MonitorMode>>({});
  const [settingsId, setSettingsId] = useState("");
  const [historyId, setHistoryId] = useState("");
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupOffered, setSetupOffered] = useState(false);
  const [tab, setTab] = useState<WatchTab>("cameras");
  const [mares, setMares] = useState<Record<string, MareWatch | null>>({});
  const [foalWatch, setFoalWatch] = useState<MareWatch[]>([]);
  const [foalingListEmpty, setFoalingListEmpty] = useState(false);
  const [assignId, setAssignId] = useState("");
  const [signId, setSignId] = useState("");
  const [foaledId, setFoaledId] = useState("");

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
    if (!barnId || !features.ready || !barnWatchOn) return;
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
  }, [barnId, barnWatchOn, features.ready, reload]);

  useEffect(() => {
    if (!barnId || !cameras?.length) return;
    const controller = new AbortController();
    void Promise.all(
      cameras.map((camera) =>
        getCameraMonitoring(barnId, camera.id, controller.signal)
          .then((monitoring) => [camera.id, monitoring.mode] as const)
          .catch(() => [camera.id, "watch"] as const),
      ),
    ).then((rows) => {
      if (!controller.signal.aborted) setModes(Object.fromEntries(rows));
    });
    return () => controller.abort();
  }, [barnId, cameras]);

  useEffect(() => {
    if (!barnId || !cameras?.length) return;
    const controller = new AbortController();
    void Promise.all([
      getWatchFoaling(barnId, controller.signal).catch(() => ({ mares: [] as MareWatch[], cameras: [] })),
      canManage ? listFoalingPicker(barnId, controller.signal).catch(() => []) : Promise.resolve([]),
    ]).then(([watch, picker]) => {
      if (controller.signal.aborted) return;
      const next: Record<string, MareWatch | null> = {};
      for (const row of watch.cameras) next[row.id] = row.mare;
      setMares(next);
      setFoalWatch(watch.mares);
      setFoalingListEmpty(!picker.some((row) => row.source === "foaling_list"));
      setModes((current) => {
        const merged = { ...current };
        for (const row of watch.cameras) {
          if (row.mode === "foaling" || row.mode === "watch" || row.mode === "security" || row.mode === "vet_alert") merged[row.id] = row.mode;
        }
        return merged;
      });
    });
    return () => controller.abort();
  }, [barnId, cameras, canManage, reload]);

  useEffect(() => {
    if (setupOffered || !canManage || !cameras || cameras.length > 0) return;
    setSetupOpen(true);
    setSetupOffered(true);
  }, [cameras, canManage, setupOffered]);

  const camera = cameras?.find((row) => row.id === cameraId) ?? null;
  const settingsCamera = cameras?.find((row) => row.id === settingsId) ?? null;
  const historyCamera = cameras?.find((row) => row.id === historyId) ?? null;
  const assignCamera = cameras?.find((row) => row.id === assignId) ?? null;
  const signCamera = cameras?.find((row) => row.id === signId) ?? null;
  const foaledCamera = cameras?.find((row) => row.id === foaledId) ?? null;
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

  if (!features.ready) {
    return (
      <div className="overview sg-page bw-page">
        <StayblzLoading label="Loading cameras…" />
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
        {canManage ? (
          <button type="button" className="bw-btn-quiet" onClick={() => setSetupOpen(true)}>
            Add cameras
          </button>
        ) : null}
      </header>

      {!unavailable && barnId ? <ActiveAlertBanner barnId={barnId} onEvents={onEvents} /> : null}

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
          <FoalWatchList mares={foalWatch} onOpen={(id) => navigate(`/workspace/barn-watch/${encodeURIComponent(id)}${barnQuery}`)} />
          <CameraGrid
            barnId={barnId}
            cameras={cameras}
            alarmIds={alarmIds}
            modes={modes}
            canManage={!!canManage}
            paused={!!cameraId}
            mares={mares}
            foalingListEmpty={foalingListEmpty}
            onOpen={(id) => navigate(`/workspace/barn-watch/${encodeURIComponent(id)}${barnQuery}`)}
            onSettings={setSettingsId}
            onHistory={setHistoryId}
            onAssign={canManage ? setAssignId : undefined}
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
          mare={mares[camera.id] ?? null}
          mode={modes[camera.id] ?? camera.mode ?? "watch"}
          foalingListEmpty={foalingListEmpty}
          onAssign={canManage ? () => setAssignId(camera.id) : undefined}
          onLogSign={canManage ? () => setSignId(camera.id) : undefined}
          onMarkFoaled={canManage ? () => setFoaledId(camera.id) : undefined}
        />
      )}

      {!unavailable && !error && historyCamera && barnId ? (
        <AlertHistory
          barnId={barnId}
          camera={historyCamera}
          canTrain={!!canManage}
          onClose={() => setHistoryId("")}
          mare={mares[historyCamera.id] ?? null}
          mode={modes[historyCamera.id] ?? historyCamera.mode ?? "watch"}
          foalingListEmpty={foalingListEmpty}
          onAssign={canManage ? () => setAssignId(historyCamera.id) : undefined}
          onLogSign={canManage ? () => setSignId(historyCamera.id) : undefined}
          onMarkFoaled={canManage ? () => setFoaledId(historyCamera.id) : undefined}
        />
      ) : null}

      {assignCamera && canManage ? (
        <AssignMareSheet barnId={barnId} camera={assignCamera} onClose={() => setAssignId("")} onSaved={() => setReload((n) => n + 1)} />
      ) : null}
      {signCamera && canManage ? (
        <LogSignSheet barnId={barnId} camera={signCamera} onClose={() => setSignId("")} onSaved={() => setReload((n) => n + 1)} />
      ) : null}
      {foaledCamera && canManage ? (
        <MarkFoaledSheet barnId={barnId} camera={foaledCamera} onClose={() => setFoaledId("")} onSaved={() => setReload((n) => n + 1)} />
      ) : null}

      {settingsCamera && canManage ? (
        <CameraSettings
          barnId={barnId}
          camera={settingsCamera}
          onClose={() => setSettingsId("")}
          onSaved={(next) => setModes((current) => ({ ...current, [settingsCamera.id]: next.mode }))}
        />
      ) : null}
    </div>
  );
}
