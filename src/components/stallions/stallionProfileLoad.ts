import { stallionsApi } from "./api";
import {
  freshStallionProfile,
  rememberStallionCard,
  setStallionProfileInflight,
  stallionProfileInflight,
  storeStallionProfile,
} from "./stallionPreview";
import type { StallionCard, StallionProfile } from "./types";

function withSignal<T>(load: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return load;
  if (signal.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", onAbort, { once: true });
    load.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

function startProfileLoad(id: string, view: boolean): Promise<StallionProfile> {
  const pending = stallionProfileInflight(id);
  if (pending) return pending;
  const load = stallionsApi
    .profile(id, { view })
    .then((profile) => {
      storeStallionProfile(id, profile);
      return profile;
    })
    .finally(() => {
      if (stallionProfileInflight(id) === load) setStallionProfileInflight(id, null);
    });
  setStallionProfileInflight(id, load);
  return load;
}

/** Start GET /api/public/stallions/:id now. Hover, focus, and tap share one in-flight request. */
export function prefetchStallionProfile(id: string) {
  if (!id || freshStallionProfile(id) || stallionProfileInflight(id)) return;
  void startProfileLoad(id, false);
}

export function warmStallionOpen(card: StallionCard) {
  rememberStallionCard(card);
  prefetchStallionProfile(card.id);
}

/**
 * Load the stallion page profile. Reuses a prefetch when it is still in flight or fresh.
 * Pass `view` only when this load itself should count the page view.
 */
export function loadStallionProfile(id: string, opts: { view?: boolean; signal?: AbortSignal } = {}): Promise<StallionProfile> {
  const cached = freshStallionProfile(id);
  if (cached) return withSignal(Promise.resolve(cached), opts.signal);
  const pending = stallionProfileInflight(id);
  if (pending) return withSignal(pending, opts.signal);
  return withSignal(startProfileLoad(id, !!opts.view), opts.signal);
}

/** Count a page view after a prefetch that loaded the profile without `view=1`. */
export function recordStallionView(id: string, signal?: AbortSignal): Promise<StallionProfile> {
  return withSignal(startProfileLoad(id, true), signal);
}
