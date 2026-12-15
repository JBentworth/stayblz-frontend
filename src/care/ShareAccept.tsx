import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { errorText } from "../components/community/api";
import { careShare } from "./api";
import "./care.css";

/** The invite link an owner copies. Accepting does not send email or SMS. */
export default function ShareAccept() {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function accept() {
    setBusy(true);
    setError("");
    try {
      const result = await careShare.acceptToken(token);
      navigate(`/account/horses/${result.share.horseId}/care`);
    } catch (e) {
      setError(errorText(e, "This invite couldn't be accepted."));
      setBusy(false);
    }
  }

  return (
    <div className="cm care-page">
      <section className="care-card gx-glass">
        <p className="care-kicker">Care</p>
        <h1>Horse shared with you</h1>
        <p>Accept to see the horse, the stay dates, and the running bill. This is not ownership.</p>
        {error && <p className="cm-error" role="alert">{error}</p>}
        <div className="care-actions">
          <button type="button" className="cm-btn cm-btn-primary" disabled={busy || !/^[0-9a-f]{64}$/.test(token)} onClick={() => void accept()}>
            Accept
          </button>
          <Link className="cm-btn" to="/account/assigned">Assigned horses</Link>
        </div>
      </section>
    </div>
  );
}
