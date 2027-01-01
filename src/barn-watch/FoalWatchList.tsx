import type { MareWatch } from "./types";
import { foalingBarLabel } from "./foalingCopy";

export default function FoalWatchList({
  mares,
  onOpen,
}: {
  mares: MareWatch[];
  onOpen: (cameraId: string) => void;
}) {
  if (!mares.length) return null;
  return (
    <section className="gx-glass bw-foal-watch" data-testid="barn-watch-foal-watch-list">
      <h2>Mares on foal watch</h2>
      <ul>
        {mares.map((mare) => (
          <li key={mare.cameraId}>
            <button type="button" className="bw-foal-watch-row" onClick={() => onOpen(mare.cameraId)}>
              <strong>{foalingBarLabel(mare, mare.cameraName, "foaling", false)}</strong>
              <span>{mare.cameraName}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
