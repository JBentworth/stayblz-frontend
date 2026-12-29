import { useEffect, useState } from "react";
import { loadPersonas, racingFanListed, racingFanStoreReady, type OnboardingPersona } from "./racingFan";
import "./racing-fan.css";

/** First-class onboarding cards. Hidden unless the backend can store Racing Fan. */
export default function PersonaChoice({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (persona: OnboardingPersona) => void;
  disabled?: boolean;
}) {
  const [personas, setPersonas] = useState<OnboardingPersona[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([racingFanStoreReady(controller.signal), loadPersonas(controller.signal)]).then(([canStore, next]) => {
      if (controller.signal.aborted) return;
      const show = canStore && racingFanListed(next);
      setReady(show);
      setPersonas(show ? next : []);
    });
    return () => controller.abort();
  }, []);

  if (!ready) return null;

  return (
    <fieldset className="rf-personas" disabled={disabled} data-testid="persona-choice">
      <legend>How do you take part in racing?</legend>
      <div className="rf-persona-grid" role="list">
        {personas.map((persona) => {
          const selected = value === persona.id;
          return (
            <button
              key={persona.id}
              type="button"
              role="listitem"
              className={`rf-persona${selected ? " is-on" : ""}${persona.id === "racing_fan" ? " is-fan" : ""}`}
              aria-pressed={selected}
              data-testid={`persona-${persona.id}`}
              onClick={() => onChange(persona)}
            >
              <strong>{persona.label}</strong>
              <small>{persona.summary}</small>
              {persona.id === "racing_fan" ? <span className="rf-fan-note">No barn · no horse setup</span> : null}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
