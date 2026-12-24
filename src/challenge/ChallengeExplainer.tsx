import { useEffect, useId, useRef, useState } from "react";
import { challengeExplainerPosterUrl, challengeExplainerVideoUrl } from "./config";

const TITLE = "How the Stayblz Racing Challenge works (60s)";

export default function ChallengeExplainer() {
  const titleId = useId();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [open, setOpen] = useState(false);
  const videoSrc = challengeExplainerVideoUrl();
  const posterSrc = challengeExplainerPosterUrl();

  useEffect(() => {
    if (!open) return;
    const video = videoRef.current;
    if (!video) return;
    video.focus();
    void video.play().catch(() => {
      /* Autoplay can be blocked; native controls stay available. */
    });
    return () => {
      video.pause();
    };
  }, [open]);

  return (
    <section className={`sq-explainer${open ? " is-open" : ""}`} aria-labelledby={titleId}>
      <div className="sq-explainer-card">
        {open ? (
          <div className="sq-explainer-player">
            <video
              ref={videoRef}
              className="sq-explainer-video"
              controls
              playsInline
              preload="metadata"
              poster={posterSrc}
              src={videoSrc}
              tabIndex={0}
              aria-label={TITLE}
            >
              Sorry, your browser cannot play this explainer video.
            </video>
            <button type="button" className="sq-explainer-close" onClick={() => setOpen(false)}>
              Close video
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="sq-explainer-launch"
            onClick={() => setOpen(true)}
            aria-label={TITLE}
          >
            <span className="sq-explainer-thumb">
              <img src={posterSrc} alt="" width={1280} height={720} />
              <span className="sq-explainer-play" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
                  <path d="M8 5.5v13l11-6.5L8 5.5Z" />
                </svg>
              </span>
            </span>
            <span className="sq-explainer-copy">
              <span className="sq-explainer-kicker">60-second explainer</span>
              <span className="sq-explainer-title" id={titleId}>
                {TITLE}
              </span>
              <span className="sq-explainer-sub">See how nominations, standings, and the prize pool work.</span>
            </span>
          </button>
        )}
        {open ? (
          <h2 className="sq-explainer-open-title" id={titleId}>
            {TITLE}
          </h2>
        ) : null}
      </div>
    </section>
  );
}
