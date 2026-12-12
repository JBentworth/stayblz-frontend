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
