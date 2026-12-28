import { Navigate, useLocation, useParams } from "react-router-dom";

function keepSearch(path: string, search: string) {
  return search ? `${path}${search}` : path;
}

/** /stayblz-tv/live/:videoId opens Stayblz TV on that video and keeps ?ref=. */
export function StayblzTvLiveLink() {
  const { videoId = "" } = useParams();
  const { search } = useLocation();
  const next = new URLSearchParams(search);
  if (videoId) next.set("watch", videoId);
  const query = next.toString();
  return <Navigate to={query ? `/tv?${query}` : "/tv"} replace />;
}

export function HorseAlertLink() {
  const { id = "" } = useParams();
  const { search } = useLocation();
  return <Navigate to={keepSearch(`/community/horses/${encodeURIComponent(id)}`, search)} replace />;
}

export function MemberAlertLink() {
  const { id = "" } = useParams();
  const { search } = useLocation();
  return <Navigate to={keepSearch(`/community/people/${encodeURIComponent(id)}`, search)} replace />;
}

export function HorsesAlertLink() {
  const { search } = useLocation();
  return <Navigate to={keepSearch("/account/horses", search)} replace />;
}

export function MembersAlertLink() {
  const { search } = useLocation();
  const next = new URLSearchParams(search);
  next.set("tab", "members");
  return <Navigate to={`/community?${next}`} replace />;
}
