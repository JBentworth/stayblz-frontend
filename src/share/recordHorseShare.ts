import { api } from "../api";
import type { ShareNetwork } from "./links";

/** Best-effort. The link was still shared if this fails. Counts toward the dashboard checklist. */
export function recordHorseShare(horseId: string, network: ShareNetwork | string): void {
  const id = horseId.trim();
  if (!id) return;
  void api.post(`/api/public/horses/${encodeURIComponent(id)}/share`, { network }, { background: true }).catch(() => undefined);
}
