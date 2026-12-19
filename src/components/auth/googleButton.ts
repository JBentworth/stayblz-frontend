/** Google Identity Services wants an integer pixel width from 40 to 400. */
export function googleButtonWidth(clientWidth: number): number {
  const width = Number.isFinite(clientWidth) ? Math.floor(clientWidth) : 320;
  return Math.min(400, Math.max(200, width || 320));
}
