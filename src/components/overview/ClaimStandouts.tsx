import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { claimApi } from "../../claim-game/api";
import { type ClaimEntry, type ClaimStatus } from "../../claim-game/parse";
import { StayblzLoading } from "../StartupLoader";

export default function ClaimStandouts({ crest = false }: { crest?: boolean }) {
  const [status, setStatus] = useState<ClaimStatus | null>(null);
  const [rows, setRows] = useState<ClaimEntry[] | null>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let live = true;
    claimApi
      .status()
      .then(async (next) => {
        if (!live) return;
        setStatus(next);
        if (!next || next.available === false) {
          setRows([]);
          return;
        }
        if (!next.hasAccess && !next.complimentary) {
          setRows([]);
          return;
        }
        const weekly = await claimApi.picks(20);
        if (!live) return;
        setRows((weekly?.picks ?? []).slice(0, 3));
      })
      .catch(() => {
        if (!live) return;
        setError("Claim Game couldn't be loaded.");
        setRows([]);
      })
      .finally(() => {
        if (live) setReady(true);
      });
    return () => {
      live = false;
    };
  }, []);

  if (!ready) {
    return crest ? <StayblzLoading label="Loading Claim Game…" /> : (
      <p className="gd-empty" role="status">
        Loading Claim Game…
      </p>
    );
  }
  if (!status || status.available === false) {
    return (
      <div className="gd-empty">
        <p>Claim Game is not open on this account yet.</p>
        <Link className="gd-btn" to="/claim-game">
          Open Claim Game
        </Link>
      </div>
    );
  }
  if (error) {
    return (
      <div className="gd-empty">
        <p>{error}</p>
        <Link className="gd-btn" to="/claim-game">
          Open Claim Game
        </Link>
      </div>
    );
  }
  if (!status.hasAccess && !status.complimentary) {
    return (
      <div className="gd-empty">
        <p>This week's top value picks show here after Claim Game is on for this account.</p>
        <Link className="gd-btn" to="/claim-game">
          Open Claim Game
        </Link>
      </div>
    );
  }
  if (!rows?.length) {
    return (
      <div className="gd-empty">
        <p>No weekly picks are listed yet.</p>
        <Link className="gd-btn" to="/claim-game">
          Open the board
        </Link>
      </div>
    );
  }
  return (
    <ul className="gd-focus-list">
      {rows.map((row) => (
        <li key={row.id}>
          <Link to="/claim-game">
            <strong>{row.horseName}</strong>
            <small>{[row.track, row.raceNumber ? `Race ${row.raceNumber}` : "", row.claimingPrice != null ? `Claim $${row.claimingPrice.toLocaleString("en-US")}` : ""].filter(Boolean).join(" · ")}</small>
          </Link>
        </li>
      ))}
    </ul>
  );
}
