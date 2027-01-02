import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth";
import { claimApi } from "../../claim-game/api";
import { type ClaimEntry, type ClaimStatus } from "../../claim-game/parse";
import { DEFAULT_SCOUT_RULES } from "../../claim-game/scoutRules";
import { useTimedLoad } from "../load/useTimedLoad";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";
import {
  CLAIM_STANDOUTS_TIMEOUT_MS,
  claimStandoutsLoadKey,
  showClaimStandoutsLoading,
} from "./claimStandoutsLoad";

type StandoutsLoad = { status: ClaimStatus | null; rows: ClaimEntry[] };

export default function ClaimStandouts({ onRows }: { onRows?: (rows: ClaimEntry[]) => void }) {
  const { restoring } = useAuth();
  const load = useTimedLoad<StandoutsLoad>(
    claimStandoutsLoadKey(restoring),
    async (signal) => {
      const statusWait = claimApi.status(signal);
      const picksWait = claimApi.picks(20, DEFAULT_SCOUT_RULES, signal, undefined, { background: true });
      picksWait.catch(() => {});
      const next = await statusWait;
      if (!next || next.available === false) return { status: next, rows: [] };
      if (!next.hasAccess && !next.complimentary) return { status: next, rows: [] };
      const weekly = await picksWait;
      return { status: next, rows: (weekly?.picks ?? []).slice(0, 3) };
    },
    [],
    CLAIM_STANDOUTS_TIMEOUT_MS,
  );

  const status = load.data?.status ?? null;
  const rows = load.data?.rows ?? null;
  useEffect(() => {
    if (rows) onRows?.(rows);
  }, [rows, onRows]);

  if (showClaimStandoutsLoading(restoring, load.loading, !!load.data, !!load.error)) {
    return (
      <p className="gd-empty" role="status">
        Loading Claim Game…
      </p>
    );
  }

  if (load.error && !load.data) {
    return (
      <div className="gd-empty">
        <p>Claim Game couldn't be loaded.</p>
        <Link className="gd-btn" to="/claim-game">
          Open Claim Game
        </Link>
        <button type="button" className="gd-btn" onClick={load.retry}>
          Retry
        </button>
      </div>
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
            <HorsePedigreeLine horse={row} />
            <small>{[row.track, row.raceNumber ? `Race ${row.raceNumber}` : "", row.claimingPrice != null ? `Claim $${row.claimingPrice.toLocaleString("en-US")}` : ""].filter(Boolean).join(" · ")}</small>
          </Link>
        </li>
      ))}
    </ul>
  );
}
