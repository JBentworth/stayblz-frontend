import { SAMPLE_CHOICES, WATCH_DISCLAIMER, WATCH_MODES } from "./copy";
import type { WatchMode } from "./types";

export default function WatchModeCards({
  mode,
  customPrompt,
  sampleSeconds,
  busy,
  onChange,
}: {
  mode: WatchMode | string;
  customPrompt: string;
  sampleSeconds: number;
  busy?: boolean;
  onChange: (next: { watchMode: WatchMode; customPrompt: string; sampleSeconds: number }) => void;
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
            onClick={() => onChange({ watchMode: item.id, customPrompt, sampleSeconds })}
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
            value={customPrompt}
            rows={3}
            onChange={(event) => onChange({ watchMode: "custom", customPrompt: event.target.value, sampleSeconds })}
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
              checked={sampleSeconds === choice.seconds}
              disabled={busy}
              onChange={() => onChange({ watchMode: (mode as WatchMode) || "off", customPrompt, sampleSeconds: choice.seconds })}
            />
            {choice.label}
          </label>
        ))}
      </fieldset>
    </section>
  );
}
