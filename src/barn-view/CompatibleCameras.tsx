import { useMemo, useState } from "react";
import { camerasForFilter, WONT_WORK, WONT_WORK_DETAIL } from "./catalog";
import { FILTER_CHIPS } from "./copy";
import type { CameraFilter, CompatibleCamera } from "./types";

export default function CompatibleCameras({
  cameras,
  onAdd,
}: {
  cameras: CompatibleCamera[];
  onAdd?: () => void;
}) {
  const [filter, setFilter] = useState<CameraFilter>("all");
  const shown = useMemo(() => camerasForFilter(filter, cameras), [cameras, filter]);

  return (
    <section className="bv-guide" aria-labelledby="bv-guide-title">
      <header className="bv-guide-head">
        <div>
          <p className="bv-kicker">Buying & setup</p>
          <h2 id="bv-guide-title">Compatible Cameras</h2>
          <p>These cameras work with Stayblz. Pick one, buy it, then come back and tap Add camera.</p>
        </div>
        {onAdd ? (
          <button type="button" className="bv-btn is-primary" onClick={onAdd}>
            Add camera
          </button>
        ) : null}
      </header>

      <aside className="bv-wont" role="note">
        <strong>Do NOT buy these cameras</strong>
        <p>{WONT_WORK}</p>
        <p>{WONT_WORK_DETAIL}</p>
      </aside>

      <div className="bv-chips" role="group" aria-label="Camera type">
        {FILTER_CHIPS.map((chip) => (
          <button
            key={chip.id}
            type="button"
            className={filter === chip.id ? "is-on" : undefined}
            aria-pressed={filter === chip.id}
            onClick={() => setFilter(chip.id)}
          >
            {chip.label}
          </button>
        ))}
      </div>

      <ul className="bv-guide-grid">
        {shown.map((camera) => (
          <li key={camera.id} className="bv-guide-card gx-glass">
            <p className="bv-kicker">{camera.badge}</p>
            <h3>{camera.name}</h3>
            <p className="bv-price">{camera.price}</p>
            <ul className="bv-facts">
              <li>{camera.connection}</li>
              <li>{camera.nightVision}</li>
              <li>{camera.barnProof}</li>
            </ul>
            <ol>
              {camera.setupSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {camera.amazonUrl ? (
              <a className="bv-btn is-primary" href={camera.amazonUrl} target="_blank" rel="noreferrer">
                Buy on Amazon
              </a>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
