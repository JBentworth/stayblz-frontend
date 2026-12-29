import type { ServiceMode } from "./types";
import { locationBadgeLabel, readServiceMode, serviceBadgeLabel } from "./service";

export function ServiceModeToggle({
  id,
  value,
  onChange,
}: {
  id: string;
  value: ServiceMode;
  onChange: (next: ServiceMode) => void;
}) {
  return (
    <div className="rp-field is-wide">
      <span className="rp-label" id={`${id}-label`}>Where this work happens</span>
      <div className="rp-seg" role="radiogroup" aria-labelledby={`${id}-label`}>
        <button
          type="button"
          role="radio"
          id={`${id}-in-house`}
          aria-checked={value === "in_house"}
          className={value === "in_house" ? "is-on" : ""}
          onClick={() => onChange("in_house")}
        >
          In-house (Ranch)
        </button>
        <button
          type="button"
          role="radio"
          id={`${id}-outsourced`}
          aria-checked={value === "outsourced"}
          className={value === "outsourced" ? "is-on" : ""}
          onClick={() => onChange("outsourced")}
        >
          Outsourced (Clinic / Lab)
        </button>
      </div>
    </div>
  );
}

export function ServiceFields({
  id,
  serviceMode,
  providerName,
  locationName,
  onMode,
  onProvider,
  onLocation,
  locationAlways = true,
}: {
  id: string;
  serviceMode: ServiceMode;
  providerName: string;
  locationName: string;
  onMode: (next: ServiceMode) => void;
  onProvider: (next: string) => void;
  onLocation: (next: string) => void;
  locationAlways?: boolean;
}) {
  return (
    <>
      <ServiceModeToggle id={id} value={serviceMode} onChange={onMode} />
      {serviceMode === "outsourced" ? (
        <div className="rp-field">
          <label htmlFor={`${id}-provider`}>Clinic / Lab</label>
          <input
            id={`${id}-provider`}
            value={providerName}
            onChange={(e) => onProvider(e.target.value)}
            placeholder="Clinic, lab, or outside vet"
          />
        </div>
      ) : null}
      {locationAlways || serviceMode === "outsourced" ? (
        <div className="rp-field">
          <label htmlFor={`${id}-location`}>Current location</label>
          <input
            id={`${id}-location`}
            value={locationName}
            onChange={(e) => onLocation(e.target.value)}
            placeholder={serviceMode === "outsourced" ? "At Clinic" : "At Ranch"}
          />
        </div>
      ) : null}
    </>
  );
}

export function ServicePills({
  serviceMode,
  providerName,
  locationName,
}: {
  serviceMode?: unknown;
  providerName?: unknown;
  locationName?: unknown;
}) {
  const mode = readServiceMode(serviceMode);
  const location = locationBadgeLabel(locationName);
  return (
    <div className="rp-pills">
      <span className={`rp-pill${mode === "outsourced" ? " is-warn" : " is-ok"}`}>{serviceBadgeLabel(mode, providerName)}</span>
      {location ? <span className="rp-pill">{location}</span> : null}
    </div>
  );
}
