import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useAuth } from "../auth";
import PublicHeader from "../components/PublicHeader";
import PublicFooter from "../components/PublicFooter";
import usePublicMotion from "../components/usePublicMotion";
import { errorText } from "../components/community/api";
import { care, type PublicInvite } from "./api";
import "./care.css";

/** A link the sender shared. Signed out: horse name, breed, and the sender's first name only. */
export default function InvitePage() {
  const { token = "" } = useParams();
  const { user } = useAuth();
  const { search } = useLocation();
  const [invite, setInvite] = useState<PublicInvite | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);
  const back = `/care/invite/${token}${search}`;

  useEffect(() => {
    let live = true;
    care
      .preview(token)
      .then((r) => live && setInvite(r.invite))
      .catch((e) => live && setError(errorText(e, "This invite isn't available.")));
    return () => {
      live = false;
    };
  }, [token]);

  async function accept() {
    setBusy(true);
    setError("");
    try {
      await care.acceptToken(token);
      setDone("Accepted. The horse is on your list.");
    } catch (e) {
      setError(errorText(e, "The invite couldn't be accepted."));
    } finally {
      setBusy(false);
    }
  }

  const card = (
    <section className="care-card gx-glass care-invite">
      {error && <p className="cm-error" role="alert">{error}</p>}
      {!invite && !error && <p role="status">Loading…</p>}
      {invite && (
        <>
          <p className="care-kicker">{invite.senderFirstName} sent you a horse</p>
          <h1>{invite.horseName}</h1>
          <p>{invite.breed}</p>
          {done && <p role="status">{done}</p>}
          {user ? (
            !done && <button type="button" className="cm-btn cm-btn-primary" disabled={busy} onClick={() => void accept()}>{busy ? "Accepting…" : "Accept"}</button>
          ) : (
            <div className="care-actions">
              <Link className="cm-btn cm-btn-primary" to={{ pathname: "/signup", search }} state={{ destination: back, intent: "accept a horse invite" }}>Join</Link>
              <Link className="cm-btn" to={{ pathname: "/login", search }} state={{ destination: back }}>Sign in</Link>
            </div>
          )}
        </>
      )}
    </section>
  );

  if (user) return <div className="cm care-page">{card}</div>;
  return <Guest>{card}</Guest>;
}

function Guest({ children }: { children: ReactNode }) {
  const pageRef = usePublicMotion();
  return (
    <div className="landing gx-layer gx-public" ref={pageRef}>
      <PublicHeader />
      <main className="faq-main">{children}</main>
      <PublicFooter />
    </div>
  );
}
