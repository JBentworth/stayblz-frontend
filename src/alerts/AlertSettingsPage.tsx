import { Navigate, useSearchParams } from "react-router-dom";

/** Old Alert settings URL. The grouped Notifications page is the one place to change alerts. */
export default function AlertSettingsPage() {
  const [params] = useSearchParams();
  const query = params.toString();
  return <Navigate to={`/account/notifications${query ? `?${query}` : ""}`} replace />;
}
