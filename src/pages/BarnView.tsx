import { useEffect, useState } from "react";
import { Navigate, useParams, useSearchParams } from "react-router-dom";
import BarnViewPage from "../barn-view/BarnViewPage";
import SparePhoneCam from "../barn-view/SparePhoneCam";
import { barnViewApi, barnViewError } from "../barn-view/api";
import type { BarnCamera } from "../barn-view/types";
import { useFeatureGate } from "../features/flags";
import "../barn-view/barn-view.css";

export default function BarnView({ spare = false }: { spare?: boolean }) {
  const { flags, ready } = useFeatureGate();
  const { cameraId } = useParams();
  if (spare) return <SparePhonePage />;
  if (!ready) return <p role="status">Loading Barn View…</p>;
  if (!flags.barnView) return <Navigate to="/workspace" replace />;
  return <BarnViewPage key={cameraId ?? "hub"} />;
}

export function BarnViewSpare() {
  return <SparePhonePage />;
}

function SparePhonePage() {
  const { cameraId = "" } = useParams();
  const [params] = useSearchParams();
  const token = params.get("t") || "";
  const [camera, setCamera] = useState<BarnCamera | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let gone = false;
    barnViewApi()
      .camera(cameraId, token || undefined)
      .then((row) => {
        if (!gone) setCamera(row);
      })
      .catch((reason) => {
        if (!gone) setError(barnViewError(reason, "This stall camera link is not ready."));
      });
    return () => {
      gone = true;
    };
  }, [cameraId, token]);

  if (error) {
    return (
      <section className="bv-page">
        <h1>Spare phone camera</h1>
        <p>{error}</p>
      </section>
    );
  }
  if (!camera) return <p role="status">Opening the stall camera…</p>;
  return <SparePhoneCam camera={camera} uploadToken={token || camera.uploadToken} />;
}
