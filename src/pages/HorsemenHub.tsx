import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useFeatureGate } from "../features/flags";
import { horsemenApi, type HubPayload } from "../horsemen/api";
import { HorsemenGate } from "../horsemen/ui";
import PageLoading from "../components/ui/PageLoading";
import "../horsemen/horsemen.css";

export default function HorsemenHub() {
  const { flags, ready } = useFeatureGate();
  const [hub, setHub] = useState<HubPayload | null>(null);
  const [error, setError] = useState("");

  const load = () => {
    setError("");
    horsemenApi.hub()
      .then(setHub)
      .catch((reason) => setError(reason instanceof Error ? reason.message : "The hub could not be loaded."));
  };

  useEffect(() => {
    if (ready && flags.horsemenHub) load();
  }, [ready, flags.horsemenHub]);

  return (
    <HorsemenGate>
      <div className="hh">
        <header className="hh-hero gx-glass">
          <span className="hh-kicker">Horsemen</span>
          <h1>Horsemen&apos;s Hub<span>.</span></h1>
          <p className="hh-lead">Browse horses listed for a circuit, or join a group of horsemen.</p>
        </header>

        {error && (
          <section className="hh-card gx-glass hh-empty">
            <p className="hh-error">{error}</p>
            <button type="button" className="btn btn-quiet" onClick={load}>Try again</button>
          </section>
        )}

        {!hub && !error && <PageLoading />}

        {hub && (
          <div className="hh-entries">
            <Link className="hh-entry gx-glass" to="/horsemen/horses">
              <span className="hh-kicker">Inventory</span>
              <strong>Browse horses</strong>
              <span className="hh-muted">See horses owners listed by region, age, and price.</span>
              <span className="hh-go">Browse horses</span>
            </Link>
            <Link className="hh-entry gx-glass" to="/horsemen/groups">
              <span className="hh-kicker">Groups</span>
              <strong>My groups</strong>
              <span className="hh-muted">
                {hub.mine.length === 0 ? "You have not joined a group yet." : `${hub.mine.length} group${hub.mine.length === 1 ? "" : "s"} you belong to.`}
              </span>
              <span className="hh-go">Open my groups</span>
            </Link>
          </div>
        )}
      </div>
    </HorsemenGate>
  );
}
