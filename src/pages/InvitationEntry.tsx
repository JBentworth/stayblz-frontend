import { Link } from "react-router-dom";
import AuthLayout from "../components/auth/AuthLayout";

/** A signed-out visit to a stable or conversation invitation: log in first, then carry on here. */
export default function InvitationEntry({ kind }: { kind: "stable" | "conversation" }) {
  return (
    <AuthLayout>
      <section className="au-solo" aria-labelledby="invitation-title">
        <h1 id="invitation-title">{kind === "stable" ? "Join your stable" : "Join a private conversation"}</h1>
        <p className="au-lede">
          Log in with the email address the invitation was sent to. Log in opens in a new tab; keep this one open and
          come back here afterwards.
        </p>
        <div className="au-actions">
          <Link className="au-submit" to="/login" target="_blank" rel="noopener">
            Log in
          </Link>
          <button type="button" className="au-quiet" onClick={() => window.location.reload()}>
            I've logged in, continue
          </button>
        </div>
        <p className="au-switch">
          New to Stayblz?{" "}
          <Link className="au-link" to="/signup" target="_blank" rel="noopener">
            Create an account
          </Link>
        </p>
      </section>
    </AuthLayout>
  );
}
