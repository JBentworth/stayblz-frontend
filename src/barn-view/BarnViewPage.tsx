import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { api } from "../api";
import { useFeatures } from "../features/flags";
import { useWorkspace } from "../workspace";
import AddCameraWizard from "./AddCameraWizard";
import CameraDetail from "./CameraDetail";
import CameraPlayer from "./CameraPlayer";
import CompatibleCameras from "./CompatibleCameras";
import SparePhoneCam from "./SparePhoneCam";
import { barnViewError, useBarnViewApi } from "./api";
import { COMPATIBLE_CAMERAS } from "./catalog";
import { barnViewPath, cameraDetailPath, statusLabel, statusTone, watchModeLabel } from "./copy";
import type { BarnCamera, BarnHorseOption, CompatibleCamera } from "./types";
import "./barn-view.css";

type InventoryItem = { id?: string; horseName?: string; name?: string };

export default function BarnViewPage({ spare = false }: { spare?: boolean }) {
  const flags = useFeatures();
  const { active } = useWorkspace();
  const { cameraId = "" } = useParams();
  const location = useLocation();
  const workspace = location.pathname.startsWith("/workspace/barn-view");
  const apiView = useBarnViewApi(active?.id);
  const [cameras, setCameras] = useState<BarnCamera[] | null>(null);
  const [horses, setHorses] = useState<BarnHorseOption[]>([]);
  const [guide, setGuide] = useState<CompatibleCamera[]>(COMPATIBLE_CAMERAS);
  const [tab, setTab] = useState<"cameras" | "guide">("cameras");
  const [wizard, setWizard] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!flags.barnView) return;
    try {
      const [nextCameras, nextGuide] = await Promise.all([apiView.cameras({ stableId: active?.id }), apiView.compatibleCameras()]);
      setCameras(nextCameras);
      setGuide(nextGuide.cameras);
      setError("");
    } catch (reason) {
      setCameras([]);
      setError(barnViewError(reason));
    }
  }, [active?.id, apiView, flags.barnView]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!active?.id) return;
    api
      .get<{ items?: InventoryItem[] }>("/api/inventory", { headers: { "X-Stayblz-Stable": active.id } })
      .then((body) => {
        setHorses(
          (body.items ?? [])
            .map((item) => ({ id: String(item.id ?? ""), name: String(item.horseName || item.name || "Horse") }))
            .filter((item) => item.id),
        );
      })
      .catch(() => setHorses([]));
  }, [active?.id]);

  const selected = useMemo(() => cameras?.find((camera) => camera.id === cameraId) ?? null, [cameraId, cameras]);

  if (!flags.barnView) {
    return (
      <section className="bv-page">
        <h1>Barn View</h1>
        <p>Barn View is not turned on for this barn yet.</p>
        <Link className="bv-btn" to="/workspace">
          Workspace overview
        </Link>
      </section>
    );
  }

  if (spare) {
    if (!selected && cameras === null) return <p role="status">Opening the stall camera…</p>;
    if (!selected) {
      return (
        <section className="bv-page">
          <h1>Spare phone camera</h1>
          <p>This stall camera link is not ready. Ask the barn owner to add the spare phone again.</p>
          <Link className="bv-btn" to={barnViewPath(false)}>
            Open Barn View
          </Link>
        </section>
      );
    }
    return <SparePhoneCam camera={selected} stableId={active?.id} />;
  }

  if (cameraId) {
    if (!selected && cameras === null) return <p role="status">Loading this stall camera…</p>;
    if (!selected) {
      return (
        <section className="bv-page">
          <h1>Stall camera</h1>
          <p>That camera is not in this barn.</p>
          <Link className="bv-btn" to={barnViewPath(workspace)}>
            Back to Barn View
          </Link>
        </section>
      );
    }
    return (
      <div className="bv-page">
        <CameraDetail camera={selected} horses={horses} stableId={active?.id} workspace={workspace} onChanged={() => void load()} />
      </div>
    );
  }

  return (
    <div className="bv-page">
      <header className="bv-head gx-glass">
        <div>
          <p className="bv-kicker">{active?.name ?? "Your barn"}</p>
          <h1>Barn View</h1>
          <p>Watch every stall, paddock, and foaling camera in one place.</p>
        </div>
        <div className="bv-actions">
          <button type="button" className={`bv-btn${tab === "cameras" ? " is-primary" : ""}`} onClick={() => setTab("cameras")}>
            Cameras
          </button>
          <button type="button" className={`bv-btn${tab === "guide" ? " is-primary" : ""}`} onClick={() => setTab("guide")}>
            Compatible Cameras
          </button>
          <button type="button" className="bv-btn is-primary" onClick={() => setWizard(true)}>
            Add camera
          </button>
        </div>
      </header>

      {error ? <p role="alert">{error}</p> : null}

      {tab === "guide" ? <CompatibleCameras cameras={guide} onAdd={() => setWizard(true)} /> : null}

      {tab === "cameras" && cameras === null ? <p role="status">Loading barn cameras…</p> : null}

      {tab === "cameras" && cameras && !cameras.length ? (
        <section className="bv-empty gx-glass">
          <h2>No stall cameras yet</h2>
          <p>Start with a spare phone, or pick a camera that works with Stayblz.</p>
          <div className="bv-actions">
            <button type="button" className="bv-btn is-primary" onClick={() => setWizard(true)}>
              Add camera
            </button>
            <button type="button" className="bv-btn" onClick={() => setTab("guide")}>
              See compatible cameras
            </button>
          </div>
          <CompatibleCameras cameras={guide} onAdd={() => setWizard(true)} />
        </section>
      ) : null}

      {tab === "cameras" && cameras && cameras.length ? (
        <ul className="bv-grid">
          {cameras.map((camera) => (
            <li key={camera.id}>
              <Link className="bv-card gx-glass" to={cameraDetailPath(camera.id, workspace)}>
                <CameraPlayer camera={camera} stableId={active?.id} />
                <div className="bv-card-body">
                  <div className="bv-card-top">
                    <strong>{camera.stallLabel || camera.name}</strong>
                    <span className={`bv-pill is-${statusTone(camera.snapshotOnly ? "snapshot" : camera.status, camera.live)}`}>{statusLabel(camera.status, camera.live, camera.snapshotOnly)}</span>
                  </div>
                  <p>{camera.horses.map((horse) => horse.name).join(", ") || "No horse linked"}</p>
                  <div className="bv-badges">
                    <span className="bv-badge">{watchModeLabel(camera.watchMode)}</span>
                    {camera.unackedCount ? <span className="bv-badge is-alert">{camera.unackedCount} alert{camera.unackedCount === 1 ? "" : "s"}</span> : null}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      {wizard ? (
        <AddCameraWizard
          stableId={active?.id}
          horses={horses}
          onClose={() => setWizard(false)}
          onAdded={() => {
            void load();
          }}
        />
      ) : null}
    </div>
  );
}
