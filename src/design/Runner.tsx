import type { ReactNode } from "react";

/**
 * Stayblz's loading picture: a racehorse and jockey at a gallop, drawn by us. The legs move in a real gallop order
 * (hind, hind, fore, fore, then all four off the ground). It is coloured by the glass theme (teal-to-blue silks) and
 * shows while a page's file downloads (PageLoading, bottom-right note) and while something inside a page loads
 * (StayblzLoading). The first-open screen keeps the crest (index.html + StartupLoader). Styles: public/startup.css.
 */
export function Runner() {
  return (
    <svg className="sb-runner" viewBox="0 0 120 80" aria-hidden="true" focusable="false">
      <path className="sb-run-ground" d="M-4 73.5H124" />
      <g className="sb-run-horse">
        <g className="sb-run-leg sb-run-far sb-run-hind sb-run-l1">
          <path d="M30 37c0-7 13-8 14-1l-5.5 21.5h-4.4z" />
          <g className="sb-run-shin"><path d="M32.3 57h3.6l-.5 12.6 1.7 2.1v1.4h-4.8l.3-1.6z" /></g>
        </g>
        <g className="sb-run-leg sb-run-far sb-run-fore sb-run-l2">
          <path d="M71 38c0-6 10-6 10 0l-2.8 19.5h-4z" />
          <g className="sb-run-shin"><path d="M74.3 57h3.4l-.4 12.6 1.7 2.1v1.4h-4.7l.2-1.6z" /></g>
        </g>
        <g className="sb-run-tail"><path d="M28 29c-5-1-10 0-14 3-3 2-7 4-11 3 3 3 8 3 12 1 4-2 7-3 11-3l3-1z" /></g>
        <path className="sb-run-body" d="M27.5 30c1-2 3-3 6-3.4 8-.8 16 1.6 24 1 4-.3 7-1.6 10.5-2.8 4-1.2 8 0 11 2.6 3 2.6 4.5 6.5 4.5 10.6 0 3-1.4 6-4 7.6-2.5 1.6-6 2.2-9 2-7-.6-12-2.2-19-1.8-5 .3-9 1.4-14 .8-5-.6-9.5-3.6-11-8-.8-2.6-.6-5.4.5-8.6z" />
        <g className="sb-run-neck">
          <path className="sb-run-head" d="M66 27c5-4 11-8 17-12 2.5-1.6 5-3 8-3.3l1.6-5.2 1.7 5c2.4.4 4.6 1.6 6.5 3.4l7 7c1 1 1.2 2.4.4 3.4-.8 1-2.2 1.3-3.5.8l-6.2-1.6c-1.8-.4-3.6 0-5 1.1l-7.5 6.5c-2.4 2.2-4.2 5-5.4 8l-1 2.4z" />
          <path className="sb-run-rein" d="M83 21.5 104 24.5" />
        </g>
        <path className="sb-run-cloth" d="M49.5 28.4h13.2l-1.2 9H50.6z" />
        <g className="sb-run-leg sb-run-near sb-run-hind sb-run-l3">
          <path d="M28.5 37c0-8 15-9 16-1l-6 21.5h-4.8z" />
          <g className="sb-run-shin"><path d="M32 57h4.1l-.5 12.6 1.8 2.1v1.4h-5.3l.3-1.6z" /></g>
        </g>
        <g className="sb-run-leg sb-run-near sb-run-fore sb-run-l4">
          <path d="M70.5 38c0-6.5 11-6.5 11 0l-3 19.5h-4.4z" />
          <g className="sb-run-shin"><path d="M74 57h3.9l-.4 12.6 1.8 2.1v1.4h-5.1l.2-1.6z" /></g>
        </g>
        <g className="sb-run-rider">
          <path className="sb-run-boot" d="M66.5 24.2 69.6 25.6l-5.2 8.6-3.4-.2.2-1.5 2.4-.3z" />
          <path className="sb-run-breeches" d="M55.5 19.2c1.6-1.6 4.4-1.6 6-.2l8.6 6.6-2.4 3-9.2-4.4c-2-1-3.6-3.2-3-5z" />
          <path className="sb-run-silk" d="M54.5 19.6c-.4-3.4 2.6-5.6 6-6.6 4-1.2 8.5-1.4 12-.4 2 .6 3 2.4 2.4 4.2-.6 1.6-2.2 2.6-4 2.8l-11 1.6c-2.6.4-5.2.2-5.4-1.6z" />
          <path className="sb-run-sash" d="M60.6 13.2 63.8 12.6l2.6 7.4-3 .5z" />
          <path className="sb-run-silk" d="M71.6 14.2c1.4-.4 2.8 0 3.6 1l7.6 6.6-1.8 2.2-8.6-5.4c-1.6-1-2.2-3.8-.8-4.4z" />
          <circle className="sb-run-face" cx="78.2" cy="12.2" r="3" />
          <path className="sb-run-cap" d="M75 11.8c0-2.8 1.6-4.6 3.8-4.6 2.2 0 3.6 1.6 3.8 3.6l2.8 1.1-.3 1-10.1-.4z" />
        </g>
      </g>
    </svg>
  );
}

/** The small note in the bottom-right corner: the runner, the name, and what is happening. */
export function RunnerNote({ message, children }: { message: string; children?: ReactNode }) {
  return (
    <div className="sb-startup-content">
      <div className="sb-startup-mark">
        <Runner />
      </div>
      <div className="sb-startup-text">
        <strong className="sb-startup-name">
          STAYBLZ<span>.</span>
        </strong>
        <p className="sb-startup-message">{message}</p>
        {children}
      </div>
    </div>
  );
}
