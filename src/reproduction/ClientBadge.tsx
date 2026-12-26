import { clientBadgeLabel } from "./ownership";

export default function ClientBadge({
  ownership,
  clientName,
}: {
  ownership?: string | null;
  clientName?: string | null;
}) {
  const label = clientBadgeLabel(ownership, clientName);
  if (!label) return null;
  return <span className="rp-pill is-client">{label}</span>;
}
