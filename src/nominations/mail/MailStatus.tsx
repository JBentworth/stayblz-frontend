import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError } from "../../api";
import { FINAL_PAYMENT, mailedStatus, mailStatus, type MailStatusBody } from "./api";

const LABELS: Record<string, string> = {
  pending_payment: "Waiting for payment",
  paid: "Paid",
  mailing: "Preparing the envelope",
  mailed: "Mailed",
  in_transit: "In transit",
  delivered: "Delivered",
  returned: "Returned",
  failed: "Couldn't be mailed",
  refunded: "Refunded",
  replaced: "Not paid. This payment page was closed.",
};

export default function MailStatus() {
  const { mailingId = "" } = useParams();
  const [body, setBody] = useState<MailStatusBody | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    mailStatus(mailingId)
      .then((next) => {
        if (live) setBody(next);
      })
      .catch((reason) => {
        if (live) setError(reason instanceof ApiError ? reason.message : "This mailing couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [mailingId]);

  return (
    <div className="nom nom-mail-status">
      <Link className="nom-back" to="/nominations">Nominations</Link>
      <h1>Mail my nomination</h1>
      {error ? <p role="alert">{error}</p> : null}
      {!body && !error ? <p role="status">Loading this mailing…</p> : null}
      {body ? (
        <>
          <p className="nom-mail-now">
            {LABELS[body.status] ?? body.status}
            {mailedStatus(body.status) ? <span className="nom-mail-chip">Mailed</span> : null}
          </p>
          {body.tracking ? <p>Tracking {body.tracking}</p> : null}
          <p className="nom-mail-final">{FINAL_PAYMENT}</p>
          <ol className="nom-mail-timeline">
            {body.timeline.map((step) => (
              <li key={step.label}>
                <strong>{step.label}</strong>
                {step.at ? <span>{step.at.slice(0, 10)}</span> : null}
              </li>
            ))}
          </ol>
        </>
      ) : null}
    </div>
  );
}
