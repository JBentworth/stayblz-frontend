import { lazy, Suspense } from "react";
import { useParams } from "react-router-dom";
import StatusPage from "../components/status/StatusPage";
import PaddockHome from "../components/paddock/PaddockHome";
import PageLoading from "../components/ui/PageLoading";
import "../components/messenger/messenger.css";
import "../components/messenger/panels.css";
import "../components/paddock/paddock.css";
import "../components/paddock/room.css";
import "../components/paddock/paddock-identity.css";
import "../components/paddock/paddock-phone.css";

const PaddockMeeting = lazy(() => import("../components/paddock/PaddockMeeting"));

/** Stayblz Paddock: /paddock (home) and /paddock/:code (green room → call). Its own download. */
export default function Paddock() {
  const { code } = useParams();
  if (!code) return <PaddockHome />;
  if (!/^[a-z]{4}-[a-z]{4}$/.test(code)) return <StatusPage kind="not-found" />;
  return (
    <Suspense fallback={<PageLoading />}>
      <PaddockMeeting code={code} />
    </Suspense>
  );
}

/** Signed out: a meeting link works for guests (no menu around it). */
export function GuestPaddock() {
  const { code = "" } = useParams();
  if (!/^[a-z]{4}-[a-z]{4}$/.test(code)) return <StatusPage kind="not-found" standalone />;
  return (
    <div className="pd-guest-page gx-layer">
      <Suspense fallback={<PageLoading standalone />}>
        <PaddockMeeting code={code} />
      </Suspense>
    </div>
  );
}
