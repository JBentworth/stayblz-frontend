import { useParams } from "react-router-dom";
import { Navigate } from "react-router-dom";
import MareDetail from "../reproduction/MareDetail";
import ReproductionPage from "../reproduction/ReproductionPage";
import { useFeatureGate } from "../features/flags";
import { StayblzLoading } from "../components/StartupLoader";
import "../reproduction/reproduction.css";

export default function Reproduction() {
  const { flags, ready } = useFeatureGate();
  const { horseId } = useParams();
  if (!ready) return <StayblzLoading label="Loading reproduction…" />;
  if (!flags.reproduction) return <Navigate to="/workspace" replace />;
  if (horseId) return <MareDetail key={horseId} horseId={horseId} />;
  return <ReproductionPage />;
}
