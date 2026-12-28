import { Navigate, useParams } from "react-router-dom";
import BarnViewPage from "../barn-view/BarnViewPage";
import { useFeatureGate } from "../features/flags";

export default function BarnView({ spare = false }: { spare?: boolean }) {
  const { flags, ready } = useFeatureGate();
  const { cameraId } = useParams();
  if (!ready) return <p role="status">Loading Barn View…</p>;
  if (!flags.barnView) return <Navigate to="/workspace" replace />;
  return <BarnViewPage spare={spare} key={cameraId ?? "hub"} />;
}

export function BarnViewSpare() {
  return <BarnView spare />;
}
