import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { errorText } from "../components/community/api";
import { ACCESS_LABEL, PROVIDER_LABEL, care, type ProviderInvite } from "./api";
import "./care.css";

/** Invites waiting for this person. Also linked from the notification bell. */
export default function InvitesPage() {
  const [invites, setInvites] = useState<ProviderInvite[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  function load() {
    return care.invites().then((r) => setInvites(r.invites)).catch((e) => setError(errorText(e, "Invites couldn't be loaded.")));
  }
  useEffect(() => {
    void load();
  }, []);

  async function answer(invite: ProviderInvite, accept: boolean) {
    setBusy(invite.id);
    setError("");
    try {
      if (accept) await care.acceptInvite(invite.id);
      else await care.declineInvite(invite.id);
      await load();
    } catch (e) {
      setError(errorText(e, "That invite couldn't be updated."));
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="cm care-page">
      <header className="care-head">
        <p className="care-kicker">Care</p>
        <h1>Invites</h1>
      </header>
      {error && <p className="cm-error" role="alert">{error}</p>}
      {invites === null ? <p role="status">Loading…</p> : invites.length === 0 ? <p className="care-note">No invites waiting.</p> : (
        <ul className="care-timeline">
          {invites.map((invite) => (
            <li key={invite.id}>
              <strong>{invite.horseName}</strong>
              <small>{invite.breed} · {PROVIDER_LABEL[invite.providerType]} · {ACCESS_LABEL[invite.access]}</small>
              <div className="care-actions">
                <button type="button" className="cm-btn cm-btn-primary" disabled={busy === invite.id} onClick={() => void answer(invite, true)}>Accept</button>
                <button type="button" className="cm-btn" disabled={busy === invite.id} onClick={() => void answer(invite, false)}>Decline</button>
                <Link className="cm-btn" to={`/community/horses/${invite.horseId}`}>Horse</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
