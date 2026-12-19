import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { claimApi } from "../../claim-game/api";
import { DEFAULT_FILTERS, type ClaimEntry, type ClaimStatus } from "../../claim-game/parse";

export default function ClaimStandouts() {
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
        const board = await claimApi.board(DEFAULT_FILTERS, "", { summaryOnly: true, limit: 10, offset: 0 });
        if (!live) return;
        const standouts = board?.standouts?.length ? board.standouts : (board ? board.valueTiers.flatMap((tier) => tier.entries).filter((entry) => entry.standout) : []);
        setRows(standouts.slice(0, 3));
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
    return (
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
        <p>Standouts from today's claiming races show here after Claim Game is on for this account.</p>
        <Link className="gd-btn" to="/claim-game">
          Open Claim Game
        </Link>
      </div>
    );
  }
  if (!rows?.length) {
    return (
      <div className="gd-empty">
        <p>No standouts are listed on today's board.</p>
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
            <small>{[row.track, row.raceNumber ? `Race ${row.raceNumber}` : "", row.tierLabel].filter(Boolean).join(" · ")}</small>
          </Link>
        </li>
      ))}
    </ul>
  );
}
