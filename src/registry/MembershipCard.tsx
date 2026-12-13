import { useEffect, useState, type FormEvent } from "react";
import { errorText } from "../components/community/api";
import "../components/community/community-glass.css";
import "../care/care.css";
import {
  MEMBERSHIP_TERMS,
  STANDING_LABEL,
  membershipStatus,
  memberships,
  renewHref,
  renewLabel,
  type MembershipRegistry,
  type RegistryMembership,
} from "./memberships";

const ROWS: { registry: MembershipRegistry; title: string }[] = [
  { registry: "AQHA", title: "AQHA" },
  { registry: "JC", title: "The Jockey Club" },
];

const empty = (registry: MembershipRegistry): RegistryMembership => ({
  registry,
  memberId: "",
  expiresOn: "",
  term: "12-month",
});

/** Preferences → registry memberships. Renewal leaves Stayblz for the official site. */
export default function MembershipCard() {
  const [rows, setRows] = useState<Record<MembershipRegistry, RegistryMembership>>({
    AQHA: empty("AQHA"),
    JC: empty("JC"),
  });
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let live = true;
    memberships
      .list()
      .then((body) => {
        if (!live) return;
        const next = { AQHA: empty("AQHA"), JC: empty("JC") };
        for (const row of body.memberships ?? []) {
          if (row.registry === "AQHA" || row.registry === "JC") next[row.registry] = { ...empty(row.registry), ...row, expiresOn: row.expiresOn ?? "" };
        }
        setRows(next);
      })
      .catch(() => {
        /* An empty card still lets the owner type a membership. */
      });
    return () => {
      live = false;
    };
  }, []);

  async function save(event: FormEvent, registry: MembershipRegistry) {
    event.preventDefault();
    const row = rows[registry];
    if (!row.memberId.trim() || busy) return;
    setBusy(registry);
    setError("");
    setSaved("");
    try {
      const result = await memberships.save({ ...row, memberId: row.memberId.trim(), expiresOn: row.expiresOn || null });
      setRows((current) => ({ ...current, [registry]: { ...result.membership, expiresOn: result.membership.expiresOn ?? "" } }));
      setSaved(registry);
    } catch (e) {
      setError(errorText(e, "That membership couldn't be saved."));
    } finally {
      setBusy("");
    }
  }

  function setField(registry: MembershipRegistry, key: "memberId" | "expiresOn" | "term", value: string) {
    setRows((current) => ({ ...current, [registry]: { ...current[registry], [key]: value } }));
  }

  return (
    <section className="panel account-profile acct-section" aria-labelledby="registry-memberships-title">
      <h2 id="registry-memberships-title">Registry memberships</h2>
      <p className="care-note">Stayblz keeps the member id and the date. Renewal is on the registry's own site. Nothing is paid here.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      {ROWS.map(({ registry, title }) => {
        const row = rows[registry];
        const standing = row.memberId ? (row.status ?? membershipStatus(row.term === "life" ? "2999-01-01" : row.expiresOn || null)) : null;
        const showRenew = standing === "lapsed" || standing === "expiring";
        return (
          <form key={registry} className="care-card" onSubmit={(e) => void save(e, registry)}>
            <div className="care-actions">
              <h3>{title}</h3>
              {standing && <p className={`care-badge${standing === "lapsed" ? " is-bad" : standing === "expiring" ? " is-pending" : ""}`} role="status">{STANDING_LABEL[standing]}</p>}
            </div>
            <div className="care-row two">
              <label className="cm-field">
                <span>Member ID</span>
                <input value={row.memberId} maxLength={40} onChange={(e) => setField(registry, "memberId", e.target.value)} autoComplete="off" />
              </label>
              <label className="cm-field">
                <span>Expiration date</span>
                <input type="date" value={row.expiresOn ?? ""} onChange={(e) => setField(registry, "expiresOn", e.target.value)} />
              </label>
            </div>
            <div className="cm-field">
              <span id={`${registry}-term`}>Type</span>
              <div className="cm-seg" role="group" aria-labelledby={`${registry}-term`}>
                {MEMBERSHIP_TERMS.map((term) => (
                  <button key={term.value} type="button" aria-pressed={row.term === term.value} onClick={() => setField(registry, "term", term.value)}>{term.label}</button>
                ))}
              </div>
            </div>
            {showRenew && registry === "AQHA" && (
              <div className="breed-callout">
                <p>Renew for $70 and save $70</p>
                <a className="cm-btn" href={row.renewal?.href || renewHref(registry)}>{renewLabel(registry)}</a>
              </div>
            )}
            {showRenew && registry === "JC" && (
              <div className="breed-callout">
                <p>Check current fee</p>
                <a className="cm-btn" href={row.renewal?.href || renewHref(registry)}>{renewLabel(registry)}</a>
              </div>
            )}
            <div className="care-actions">
              <button type="submit" className="cm-btn cm-btn-primary" disabled={busy === registry || !row.memberId.trim()}>
                {busy === registry ? "Saving…" : saved === registry ? "Saved" : "Save"}
              </button>
              <a className="cm-btn" href={renewHref(registry)}>{renewLabel(registry)}</a>
            </div>
          </form>
        );
      })}
    </section>
  );
}
