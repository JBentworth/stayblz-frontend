import { useEffect, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { api, ApiError } from "../api";
import { useAuth } from "../auth";
import PublicHeader from "../components/PublicHeader";
import PublicFooter from "../components/PublicFooter";
import usePublicMotion from "../components/usePublicMotion";
import { readPublicInvite } from "../components/billing/stable/clientStayblz";
import "../components/billing/billing.css";

const TOKEN = /^[A-Za-z0-9._~-]{8,120}$/;

/**
 * A barn owner shared this link. The invited person signs up or logs in.
 * The token rides along on signup so the account links to that client.
 */
export default function ClientInvite() {
  const { token = "" } = useParams();
  const { user } = useAuth();
  const tokenOk = TOKEN.test(token);
  const [invite, setInvite] = useState<{ barnName: string; clientName: string; status: string } | null>(null);
  const [missing, setMissing] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState("");
  const back = `/invite/client/${token}`;
  const search = tokenOk ? `?clientInvite=${encodeURIComponent(token)}&ref=barn` : "?ref=barn";

  useEffect(() => {
    if (!tokenOk) return;
    let live = true;
    api
      .get<unknown>(`/api/public/client-invites/${encodeURIComponent(token)}`)
      .then((body) => {
        if (!live) return;
        const next = readPublicInvite(body);
        if (!next.valid) {
          setInvalid(true);
          return;
        }
        setInvite(next);
      })
      .catch((err) => {
        if (!live) return;
        if (err instanceof ApiError && err.status === 404) {
          setInvalid(true);
          return;
        }
        if (err instanceof ApiError && (err.status === 501 || err.code === "route_not_found")) {
          setMissing(true);
          return;
        }
        setError(err instanceof Error ? err.message : "This invite couldn't be opened.");
      });
    return () => {
      live = false;
    };
  }, [token, tokenOk]);

  const card = (
    <section className="gx-glass bl-invite-card" aria-labelledby="client-invite-h">
      <span className="bl-kicker is-slate">Barn invite</span>
      {!tokenOk || invalid ? (
        <>
          <h1 id="client-invite-h">This invite link isn't valid or has expired</h1>
          <p className="bl-muted">Ask the barn to send a new one.</p>
        </>
      ) : (
        <>
          <h1 id="client-invite-h">
            {invite ? `${invite.barnName} invited you to Stayblz` : missing ? "Join Stayblz" : "Opening your invite"}
          </h1>
          {invite?.clientName ? <p className="bl-invite-who">{invite.clientName}</p> : null}
          {!invite && !missing && !error ? <p className="bl-muted" role="status">Loading…</p> : null}
          {error ? (
            <p className="bl-error" role="alert">
              {error}
            </p>
          ) : null}
          {invite?.status === "accepted" ? (
            <p className="bl-muted">This invite is already linked to a Stayblz account.</p>
          ) : (
            <p className="bl-muted">
              {missing
                ? "Create an account or log in. This invite links to the barn when you join."
                : "Sign up or log in and this invite links to your Stayblz account."}
            </p>
          )}
          {user ? (
            <div className="bl-invite-actions">
              <p className="bl-muted">You're signed in as {user.displayName}.</p>
              <Link className="bl-cta" to="/dashboard">
                Continue to Stayblz
              </Link>
            </div>
          ) : (
            <div className="bl-invite-actions bl-invite-auth">
              <Link className="bl-cta" to={{ pathname: "/signup", search }} state={{ destination: back, intent: "join Stayblz from a barn invite" }}>
                Sign up
              </Link>
              <Link className="bl-glass-btn" to={{ pathname: "/login", search }} state={{ destination: back }}>
                Log in
              </Link>
            </div>
          )}
        </>
      )}
    </section>
  );

  if (user) return <div className="bl-page bl-invite-land">{card}</div>;
  return <Guest>{card}</Guest>;
}

function Guest({ children }: { children: ReactNode }) {
  const pageRef = usePublicMotion();
  return (
    <div className="landing gx-layer gx-public" ref={pageRef}>
      <PublicHeader />
      <main className="bl-invite-land">{children}</main>
      <PublicFooter />
    </div>
  );
}
