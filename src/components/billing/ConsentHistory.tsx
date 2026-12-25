import { useEffect, useState } from "react";
import { api, ApiError } from "../../api";
import { dateText, money } from "./billingApi";

export interface ProfileConsent {
  id?: string;
  kind?: string;
  type?: string;
  featureKey?: string;
  mandateType?: string;
  title?: string;
  barn?: string;
  stableName?: string;
  amountCents?: number | null;
  priceSummary?: string;
  termsVersion?: string;
  mandateVersion?: string;
  acceptedAt?: string | null;
  createdAt?: string | null;
  status?: string;
  revoked?: boolean;
  revokedAt?: string | null;
}

function kindLabel(row: ProfileConsent) {
  return row.title || row.featureKey || row.mandateType || row.kind || row.type || "Authorization";
}

function barnLabel(row: ProfileConsent) {
  return row.stableName || row.barn || "Stayblz";
}

function amountLabel(row: ProfileConsent) {
  if (typeof row.priceSummary === "string" && row.priceSummary) return row.priceSummary;
  if (typeof row.amountCents === "number") return money(row.amountCents);
  return row.termsVersion || row.mandateVersion || "—";
}

function statusLabel(row: ProfileConsent) {
  if (row.revoked === true || row.revokedAt || row.status === "revoked") return "Revoked";
  if (row.status) return row.status;
  return "Saved";
}

function whenLabel(row: ProfileConsent) {
  return dateText(row.acceptedAt || row.createdAt || null) || "—";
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
                <small>
                  {barnLabel(row)} · {amountLabel(row)}
                  {row.termsVersion || row.mandateVersion ? ` · ${row.termsVersion || row.mandateVersion}` : ""} · {whenLabel(row)} · {statusLabel(row)}
                </small>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
