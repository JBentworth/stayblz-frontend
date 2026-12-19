/** The auction hips route counts pages from 0. The sale page counts from 1. */
export function hipsApiPage(uiPage: number): number {
  if (!Number.isFinite(uiPage) || uiPage < 1) return 0;
  return Math.floor(uiPage) - 1;
}
