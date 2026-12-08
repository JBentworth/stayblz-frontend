/**
 * What shows while a page's own file is still arriving: quiet placeholder blocks in the page's place (the menu,
 * header and tab bar stay put). It fades in only if the wait is long enough to notice, so a page that is already
 * downloaded never flashes it. `standalone` fills the window, for pages outside the signed-in layout.
 */
export default function PageLoading({ standalone = false }: { standalone?: boolean }) {
  return (
    <div className={`page-loading${standalone ? " is-standalone gx-layer" : ""}`} role="status" aria-label="Loading">
      <span className="page-loading-bar" aria-hidden="true" />
      <div className="page-loading-blocks" aria-hidden="true">
        <span className="page-loading-title" />
        <span className="page-loading-line" />
        <span className="page-loading-line is-short" />
        <span className="page-loading-card" />
        <span className="page-loading-card" />
      </div>
    </div>
  );
}
