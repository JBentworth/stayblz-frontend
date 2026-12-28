import { SIGNUP_PITCH_SHORT, SIGNUP_VALUE_POINTS } from "../../content/signupValue";

/** Compact value list for the signup / login photo panel and the phone signup card. */
export default function SignupPitch({ variant }: { variant: "panel" | "compact" }) {
  if (variant === "compact") {
    return (
      <ul className="au-pitch-compact" aria-label="What you get with Stayblz">
        {SIGNUP_PITCH_SHORT.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    );
  }
  return (
    <div className="au-pitch-panel">
      <p className="au-pitch-kicker">US Thoroughbred &amp; Quarter Horse racing</p>
      <p className="au-pitch-title">
        Know the horse.
        <br />
        Read the race.
      </p>
      <ul className="au-pitch-list">
        {SIGNUP_VALUE_POINTS.slice(0, 5).map((item) => (
          <li key={item.title}>
            <strong>{item.title}</strong>
            <span>{item.body}</span>
          </li>
        ))}
      </ul>
      <small>THE RACING LEDGER</small>
    </div>
  );
}
