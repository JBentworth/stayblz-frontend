import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useFeatures } from "../features/flags";
import { useWorkspace } from "../workspace";
import CameraPlayer from "./CameraPlayer";
import { useBarnViewApi } from "./api";
import { cameraDetailPath, watchModeLabel } from "./copy";
import { cameraMatchesHorse } from "./parse";
import type { BarnCamera } from "./types";
import "./barn-view.css";

export function useHorseCameras(horseId: string, horseName?: string, altIds: string[] = []) {
  const flags = useFeatures();
  const { active } = useWorkspace();
  const api = useBarnViewApi(active?.id);
  const [cameras, setCameras] = useState<BarnCamera[]>([]);

  useEffect(() => {
    if (!flags.barnView || !horseId) {
      setCameras([]);
      return;
    }
    let gone = false;
    api
      .cameras({ horseId, stableId: active?.id })
      .then(async (rows) => {
        const matched = rows.filter((camera) => cameraMatchesHorse(camera, horseId, horseName, altIds) || camera.horses.length === 0);
        if (matched.length) {
          if (!gone) setCameras(matched);
          return;
        }
        const all = await api.cameras({ stableId: active?.id });
        if (!gone) setCameras(all.filter((camera) => cameraMatchesHorse(camera, horseId, horseName, altIds)));
      })
      .catch(() => {
        if (!gone) setCameras([]);
      });
    return () => {
      gone = true;
    };
  }, [active?.id, altIds.join("|"), api, flags.barnView, horseId, horseName]);

  return flags.barnView ? cameras : [];
}

export function HorseBarnBadge({ horseId, horseName, altIds }: { horseId: string; horseName?: string; altIds?: string[] }) {
  const cameras = useHorseCameras(horseId, horseName, altIds);
  if (!cameras.length) return null;
  return (
    <Link className="bv-horse-badge" to={cameraDetailPath(cameras[0].id, true)}>
      Barn View
    </Link>
  );
}

export function WatchLiveLink({ horseId, horseName, altIds }: { horseId: string; horseName?: string; altIds?: string[] }) {
  const cameras = useHorseCameras(horseId, horseName, altIds);
  if (!cameras.length) return null;
  return (
    <Link className="bv-btn is-primary" to={cameraDetailPath(cameras[0].id)}>
      Watch Live
    </Link>
  );
}

export function HorseBarnPanel({ horseId, horseName, altIds }: { horseId: string; horseName: string; altIds?: string[] }) {
  const cameras = useHorseCameras(horseId, horseName, altIds);
  if (!cameras.length) return null;
  return <FoalingBarnWidget horseId={horseId} horseName={horseName} altIds={altIds} />;
}

export function FoalingBarnWidget({ horseId, horseName, altIds }: { horseId: string; horseName: string; altIds?: string[] }) {
  const flags = useFeatures();
  const { active } = useWorkspace();
  const cameras = useHorseCameras(horseId, horseName, altIds);
  const foaling = cameras.filter((camera) => camera.watchMode === "foaling" || camera.watchMode === "off" || !camera.watchMode);
  const shown = foaling.length ? foaling : cameras;
  if (!flags.barnView) return null;
  if (!shown.length) {
    return (
      <section className="bv-widget gx-glass">
        <h2>Barn View</h2>
        <p>No stall camera is linked to {horseName} yet.</p>
        <Link className="bv-btn" to="/workspace/barn-view">
          Open Barn View
        </Link>
      </section>
    );
  }
  const camera = shown[0];
  return (
    <section className="bv-widget gx-glass">
      <header>
        <h2>Barn View · {horseName}</h2>
        <span className="bv-badge">{watchModeLabel(camera.watchMode)}</span>
      </header>
      <CameraPlayer camera={camera} stableId={active?.id} />
      <Link className="bv-btn is-primary" to={cameraDetailPath(camera.id, true)}>
        Watch live
      </Link>
    </section>
  );
}
