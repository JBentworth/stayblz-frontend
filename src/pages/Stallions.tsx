import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { useAuth } from "../auth";
import { canUse } from "../components/account/roles";
import PublicHeader from "../components/PublicHeader";
import StatusPage from "../components/status/StatusPage";
import BreedHome, { OtherBreeds } from "../components/stallions/BreedHome";
import { OTHER_BREEDS } from "../components/stallions/breeds";
import Directory from "../components/stallions/Directory";
import PageLoading from "../components/ui/PageLoading";
import "./landing.css";
// Signed-out stallion pages do not load the app shell, so pull in the glass tokens (--gx-*).
import "../components/layout-glass.css";
import "../components/stallions/stallions.css";

const BreedingAgentsPage = lazy(() =>
  import("../components/stallions/BreedingAgentQueue").then((m) => ({ default: m.BreedingAgentsPage })),
);
const ClaimsAdmin = lazy(() => import("../components/stallions/ClaimsAdmin"));
const ComparePage = lazy(() => import("../components/stallions/ComparePage"));
const FarmPage = lazy(() => import("../components/stallions/FarmPage"));
const ImportAdmin = lazy(() => import("../components/stallions/ImportAdmin"));
const ManagePage = lazy(() => import("../components/stallions/ManagePage"));
const MaresPage = lazy(() => import("../components/stallions/MaresPage"));
const MatingPage = lazy(() => import("../components/stallions/MatingPage"));
const MyClaims = lazy(() => import("../components/stallions/MyClaims"));
const NeedsBreed = lazy(() => import("../components/stallions/NeedsBreed"));
const RequestsPage = lazy(() => import("../components/stallions/RequestsPage"));
const StallionForm = lazy(() => import("../components/stallions/StallionForm"));
const StallionPage = lazy(() => import("../components/stallions/StallionPage"));
const UnclaimedAdmin = lazy(() => import("../components/stallions/UnclaimedAdmin"));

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

/** Admin and superadmin only. Anyone else gets the same missing-page screen as a route that isn't there. */
function AdminOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return <LoginFirst />;
  if (!canUse(user, "admin")) return <StatusPage kind="not-found" />;
  return children;
}

/**
 * Stayblz Stallions (lazy). Signed in: inside the app layout. Signed out (`standalone`): the directory, stallion pages,
 * compare and the mating check open with the public header, so owners can share their stallion's link anywhere.
 */
export default function Stallions({ standalone = false }: { standalone?: boolean }) {
  const { user } = useAuth();
  const signedIn = !!user;
  const routes = (
    <Suspense fallback={<PageLoading standalone={standalone} />}>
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
        <Route path="claims" element={signedIn ? <MyClaims /> : <LoginFirst />} />
        <Route path="farms/:id" element={<FarmPage signedIn={signedIn} />} />
        <Route path="admin/unclaimed" element={<AdminOnly><UnclaimedAdmin /></AdminOnly>} />
        <Route path="admin/claims" element={<AdminOnly><ClaimsAdmin /></AdminOnly>} />
        <Route path="admin/import" element={<AdminOnly><ImportAdmin /></AdminOnly>} />
        <Route path="admin/breeding-reports" element={<AdminOnly><BreedingAgentsPage /></AdminOnly>} />
        <Route path=":id" element={<StallionPage signedIn={signedIn} />} />
        <Route path="*" element={<StatusPage kind="not-found" />} />
      </Routes>
    </Suspense>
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
