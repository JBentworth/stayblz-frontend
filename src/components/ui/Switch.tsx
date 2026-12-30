import "./switch.css";

/** On/off setting. Use this instead of a checkbox when the choice is only on or off. */
export default function Switch({
  checked,
  disabled,
  onChange,
  label,
  hint,
  labelledBy,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint?: string;
  labelledBy?: string;
}) {
  return (
    <div className={`gx-switch-row${disabled ? " is-disabled" : ""}`}>
      <span className="gx-switch-copy" id={labelledBy}>
        <span className="gx-switch-label">{label}</span>
        {hint ? <small>{hint}</small> : null}
      </span>
      <button
        type="button"
        className="gx-switch"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
      >
        <span className="gx-switch-track" aria-hidden="true">
          <span className="gx-switch-knob" />
        </span>
      </button>
    </div>
  );
}
