/// <reference types="vite/client" />

declare module '*.png' {
  const src: string;
  export default src;
}

declare module '*.svg' {
  const src: string;
  export default src;
}

declare module '*.jpg' {
  const src: string;
  export default src;
}

/** From package.json, set in vite.config.ts. */
declare const __APP_VERSION__: string;
/** Short commit id of the deployed build ("local" on a developer machine). */
declare const __APP_BUILD__: string;
/**
 * Sample auction pages. True on a Vercel preview build, or when VITE_AUCTION_EXAMPLES=1.
 * Production stays false so empty sales are hidden instead of filled with samples.
 */
declare const __AUCTION_EXAMPLES__: boolean;

interface ImportMetaEnv {
  /** `live` calls GET /api/challenge/*. Any other value, including a missing one, uses mock Stage 2 data. */
  readonly VITE_CHALLENGE_API?: string;
  /** Optional host for the challenge API when it is not the same origin as Stayblz. */
  readonly VITE_CHALLENGE_API_BASE?: string;
  /** Optional override for the /challenge explainer video. Defaults to /media/stayblz-racing-challenge-explainer.mp4. */
  readonly VITE_CHALLENGE_EXPLAINER_VIDEO_URL?: string;
  /** Comma-separated preview user ids for the Racing Challenge. Empty keeps the default preview account. `*` opens it to everyone. */
  readonly VITE_RACING_CHALLENGE_ALLOWED_USER_IDS?: string;
}
