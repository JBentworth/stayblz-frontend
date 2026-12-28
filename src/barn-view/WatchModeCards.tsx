import { SAMPLE_CHOICES, WATCH_DISCLAIMER, WATCH_MODES } from "./copy";
import type { WatchMode } from "./types";

export default function WatchModeCards({
  mode,
  customWatchPrompt,
  sampleIntervalSec,
  busy,
  onChange,
}: {
  mode: WatchMode | string;
  customWatchPrompt: string;
  sampleIntervalSec: number;
  busy?: boolean;
  onChange: (next: { watchMode: WatchMode; customWatchPrompt: string; sampleIntervalSec: number }) => void;
}) {
  return (
    <section className="bv-watch" aria-labelledby="bv-watch-title">
      <h2 id="bv-watch-title">AI Watch Mode</h2>
      <p className="bv-disclaimer">{WATCH_DISCLAIMER}</p>
      <div className="bv-watch-grid">
        {WATCH_MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`bv-watch-card${mode === item.id ? " is-on" : ""}`}
            aria-pressed={mode === item.id}
            disabled={busy}
            onClick={() => onChange({ watchMode: item.id, customWatchPrompt, sampleIntervalSec })}
          >
            <strong>{item.label}</strong>
            <span>{item.blurb}</span>
          </button>
        ))}
      </div>
      {mode === "custom" ? (
        <label className="bv-field">
          What should Stayblz watch for?
          <textarea
            value={customWatchPrompt}
            rows={3}
            onChange={(event) => onChange({ watchMode: "custom", customWatchPrompt: event.target.value, sampleIntervalSec })}
          />
        </label>
      ) : null}
      <fieldset className="bv-sample">
        <legend>How often Stayblz checks the stall</legend>
        {SAMPLE_CHOICES.map((choice) => (
          <label key={choice.seconds}>
            <input
              type="radio"
              name="bv-sample"
              checked={sampleIntervalSec === choice.seconds}
              disabled={busy}
              onChange={() => onChange({ watchMode: (mode as WatchMode) || "off", customWatchPrompt, sampleIntervalSec: choice.seconds })}
            />
            {choice.label}
          </label>
        ))}
      </fieldset>
    </section>
  );
}
