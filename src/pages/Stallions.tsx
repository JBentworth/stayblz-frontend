import { Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { useAuth } from "../auth";
import PublicHeader from "../components/PublicHeader";
import StatusPage from "../components/status/StatusPage";
import BreedHome, { OtherBreeds } from "../components/stallions/BreedHome";
import { OTHER_BREEDS } from "../components/stallions/breeds";
import ComparePage from "../components/stallions/ComparePage";
import Directory from "../components/stallions/Directory";
import ManagePage from "../components/stallions/ManagePage";
import MaresPage from "../components/stallions/MaresPage";
import MatingPage from "../components/stallions/MatingPage";
import NeedsBreed from "../components/stallions/NeedsBreed";
import RequestsPage from "../components/stallions/RequestsPage";
import StallionForm from "../components/stallions/StallionForm";
import StallionPage from "../components/stallions/StallionPage";
import "./landing.css";
import "../components/stallions/stallions.css";

/** A non-market breed (`/stallions/other/arabian`). Unknown slugs go back to the other-breeds choice. */
function OtherBreedDirectory({ signedIn }: { signedIn: boolean }) {
  const { breed = "" } = useParams();
  if (!OTHER_BREEDS.some((item) => item.value === breed)) return <Navigate to="/stallions/other" replace />;
  return <Directory signedIn={signedIn} breed={breed} />;
}

/** Signed-out visitors who open an owner's or breeder's page log in first, then come straight back. */
function LoginFirst() {
  const { pathname, search } = useLocation();
  return <Navigate to="/login" replace state={{ destination: `${pathname}${search}` }} />;
}

/**
 * Stayblz Stallions (lazy). Signed in: inside the app layout. Signed out (`standalone`): the directory, stallion pages,
 * compare and the mating check open with the public header, so owners can share their stallion's link anywhere.
 */
export default function Stallions({ standalone = false }: { standalone?: boolean }) {
  const { user } = useAuth();
  const signedIn = !!user;
  const routes = (
    <Routes>
      <Route index element={<BreedHome signedIn={signedIn} />} />
      <Route path="quarter-horses" element={<Directory signedIn={signedIn} breed="quarter_horse" />} />
      <Route path="thoroughbreds" element={<Directory signedIn={signedIn} breed="thoroughbred" />} />
      <Route path="other" element={<OtherBreeds signedIn={signedIn} />} />
      <Route path="other/:breed" element={<OtherBreedDirectory signedIn={signedIn} />} />
      <Route path="needs-breed" element={<NeedsBreed signedIn={signedIn} />} />
      <Route path="mating" element={<MatingPage signedIn={signedIn} />} />
      <Route path="compare" element={<ComparePage signedIn={signedIn} />} />
      <Route path="manage" element={signedIn ? <ManagePage /> : <LoginFirst />} />
      <Route path="manage/:id" element={signedIn ? <StallionForm /> : <LoginFirst />} />
      <Route path="requests" element={signedIn ? <RequestsPage /> : <LoginFirst />} />
      <Route path="mares" element={signedIn ? <MaresPage /> : <LoginFirst />} />
      <Route path=":id" element={<StallionPage signedIn={signedIn} />} />
      <Route path="*" element={<StatusPage kind="not-found" />} />
    </Routes>
  );
  if (!standalone) return <div className="st-root">{routes}</div>;
  return (
    <div className="landing gx-layer gx-public st-root st-public">
      <PublicHeader />
      <main id="st-main" className="st-public-main">
        {routes}
      </main>
    </div>
  );
}
