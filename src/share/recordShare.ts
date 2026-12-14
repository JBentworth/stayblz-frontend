import { api } from "../api";
import type { ShareNetwork } from "./links";

/** Tells the public share counter which network was used. Failures stay quiet: the link was still shared. */
export async function recordShare(postId: string, network: ShareNetwork): Promise<{ ok: boolean; shares: number | null }> {
  try {
    const data = await api.post<unknown>(`/api/public/posts/${encodeURIComponent(postId)}/share`, { network });
    let shares: number | null = null;
    if (data && typeof data === "object") {
      const body = data as Record<string, unknown>;
      if (typeof body.shares === "number" && Number.isFinite(body.shares)) shares = body.shares;
      else if (body.counts && typeof body.counts === "object") {
        const count = (body.counts as Record<string, unknown>).shares;
        if (typeof count === "number" && Number.isFinite(count)) shares = count;
      }
    }
    return { ok: true, shares };
  } catch {
    return { ok: false, shares: null };
  }
}
