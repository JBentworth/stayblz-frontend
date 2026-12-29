import { useEffect, useState } from "react";
import { FALLBACK_PERSONAS, loadPersonas, type OnboardingPersona } from "./racingFan";
import "./racing-fan.css";

/** First-class onboarding cards. Racing Fan is listed first and needs no barn or horse setup. */
export default function PersonaChoice({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (persona: OnboardingPersona) => void;
  disabled?: boolean;
}) {
  const [personas, setPersonas] = useState<OnboardingPersona[]>(FALLBACK_PERSONAS);

  useEffect(() => {
    const controller = new AbortController();
    void loadPersonas(controller.signal).then((next) => {
      if (!controller.signal.aborted) setPersonas(next);
    });
    return () => controller.abort();
  }, []);

  return (
    <fieldset className="rf-personas" disabled={disabled}>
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
