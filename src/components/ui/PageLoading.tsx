import { createPortal } from "react-dom";
import { RunnerNote } from "../../design/Runner";

/**
 * What shows while a page's own file is still arriving. The menu, header and tab bar stay put and the page area stays
 * calm; a small frosted note with the running horse appears in the bottom-right corner only if the wait is long enough
 * to notice. `standalone` is for pages outside the signed-in layout: the page colour behind the note.
 * The note goes into the app shell (else <body>), outside the page area: that area rises in with a transform, which
 * would pin a `position: fixed` note to the page box instead of the screen's corner. Inside the shell it still reads
 * the phone tab bar's height (`--gx-tabbar-space`), so it sits above the bar.
 */
export default function PageLoading({ standalone = false }: { standalone?: boolean }) {
  const note = (
    <div className="sb-startup is-corner" role="status" aria-live="polite" aria-label="Loading">
      <RunnerNote message="Loading…" />
    </div>
  );
  return (
    <div className={`page-loading${standalone ? " is-standalone gx-layer" : ""}`}>
      {typeof document === "undefined" ? note : createPortal(note, document.querySelector(".gx-shell") ?? document.body)}
    </div>
  );
}
