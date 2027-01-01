import { useEffect, useState } from "react";
import { api, ApiError } from "../../api";
import { consentDetailLine, type ProfileConsent } from "./consentCopy";

export type { ProfileConsent };

function kindLabel(row: ProfileConsent) {
  return row.title || row.featureKey || row.mandateType || row.kind || row.type || "Authorization";
}

function consentRows(body: { consents?: ProfileConsent[]; items?: ProfileConsent[] } | ProfileConsent[]): ProfileConsent[] {
  return Array.isArray(body) ? body : Array.isArray(body.consents) ? body.consents : Array.isArray(body.items) ? body.items : [];
}

/** Start the consents read without waiting for Billing overview. */
export function loadBillingConsents() {
  return api.get<{ consents?: ProfileConsent[]; items?: ProfileConsent[] } | ProfileConsent[]>("/api/billing/consents").then(consentRows);
}

/** Read-only list of consents and mandates saved on the signed-in profile. A missing route stays quiet. */
export default function ConsentHistory() {
  const [rows, setRows] = useState<ProfileConsent[] | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let gone = false;
    loadBillingConsents()
      .then((list) => {
        if (gone) return;
        setRows(list);
      })
      .catch((error) => {
        if (gone) return;
        if (error instanceof ApiError && (error.status === 404 || error.code === "route_not_found")) {
          setHidden(true);
          return;
        }
        setRows([]);
      });
    return () => {
      gone = true;
    };
  }, []);

  if (hidden) return null;
  return (
    <section className="bl-card gx-glass" aria-labelledby="bl-consents-title">
      <h2 id="bl-consents-title">Your billing & feature authorizations</h2>
      <p className="bl-muted">Every consent and mandate saved on your profile. This list is read-only.</p>
      {rows === null ? (
        <p className="bl-muted" role="status">
          Loading authorizations…
        </p>
      ) : rows.length === 0 ? (
        <p className="bl-muted">No billing or feature authorizations are saved on this profile yet.</p>
      ) : (
        <ul className="bl-list">
          {rows.map((row, index) => (
            <li key={row.id ?? `${kindLabel(row)}-${index}`}>
              <span className="bl-list-main">
                <strong>{kindLabel(row)}</strong>
                <small>{consentDetailLine(row)}</small>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
