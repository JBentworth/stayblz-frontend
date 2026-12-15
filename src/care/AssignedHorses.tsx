import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { errorText } from "../components/community/api";
import { SHARE_ROLE, careShare, money, type CareShare } from "./api";
import "./care.css";

function shown(day: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** Trainers, vets, and farriers: horses an owner shared with them. */
export default function AssignedHorses() {
  const [rows, setRows] = useState<CareShare[] | null>(null);
  const [rule, setRule] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    careShare.assigned().then((body) => {
      setRows(body.horses);
      setRule(body.rule);
    }).catch((e) => setError(errorText(e, "Assigned horses aren't available.")));
  }, []);

  return (
    <div className="cm care-page">
      <header className="care-head">
        <p className="care-kicker">Care</p>
        <h1>Assigned horses</h1>
        <p className="care-note">Horses an owner shared with you. You can see the stay and the running bill. This is not ownership.</p>
      </header>
      {error && <p className="cm-error" role="alert">{error}</p>}
      {rows === null && !error && <p role="status">Loading…</p>}
      {rows && rows.length === 0 && (
        <section className="care-card gx-glass">
          <p>No horses are assigned to you yet.</p>
          <p className="care-note">When an owner shares a horse, accept it here. You can also open the invite link they send.</p>
          <Link className="cm-btn cm-btn-primary" to="/account/horses">Go to My horses</Link>
        </section>
      )}
      {rows && rows.length > 0 && (
        <ul className="care-assigned">
          {rows.map((row) => (
            <li key={row.id} className="care-card gx-glass">
              <h2>{row.horseName}</h2>
              <p>{SHARE_ROLE[row.role]} · {row.status === "invited" ? "Invited" : "Active"} · Owner {row.ownerName}</p>
              <p>{row.arrivedAt ? `Arrived ${shown(row.arrivedAt)}` : "Arrival not set"}{row.leftAt ? ` · Left ${shown(row.leftAt)}` : ""} · {row.bill.days} days · {money(row.bill.totalCents)}</p>
              <p className="care-note">{rule}</p>
              <Link className="cm-btn cm-btn-primary" to={`/account/horses/${row.horseId}/care`}>Open horse</Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
