import { dateText } from "../billingApi";
import { useLoad } from "../useLoad";
import { adminApi } from "./adminApi";

/**
 * Is the payment processor connected and talking to Stayblz? For whoever connects it, and for checking after
 * going live: which processor, whether its mode matches billing's mode (payments are refused until it does), the
 * webhook address to give the processor, and its latest events.
 */
export default function AdminProcessor() {
  const health = useLoad(() => adminApi.processor(), []);
  const h = health.data;
  return (
    <section className="bl-card gx-glass" aria-labelledby="ab-proc-h">
      <h2 id="ab-proc-h">Payment processor</h2>
      {health.error && !h ? (
        <p className="bl-error" role="alert">
          {health.error}{" "}
          <button type="button" className="bl-link" onClick={() => void health.reload()}>
            Try again
          </button>
        </p>
      ) : !h ? (
        <p className="bl-muted" role="status">
          Loading…
        </p>
      ) : !h.processor ? (
        <p className="bl-muted">The processor status didn't come back in a form Stayblz can show.</p>
      ) : (
        <>
          <ul className="bl-list">
            <li>
              <span className="bl-list-main">
                <strong>
                  {h.processor.label} · {h.processor.live ? "live keys (real money)" : "test keys"}
                </strong>
                <small>
                  Billing is in {h.mode} mode.{" "}
                  {h.modeMatches ? "They match, so payments run." : "They don't match, so every card and bank payment is refused until they do."}
                </small>
              </span>
              <span className={`bl-pill ${h.modeMatches ? "is-ok" : "is-danger"}`}>{h.modeMatches ? "Ready" : "Paused"}</span>
            </li>
            <li>
              <span className="bl-list-main">
                <strong>Webhook address</strong>
                <small>
                  <code>https://api.stayblz-app.com{h.webhookPath}</code>: give this to the processor so it can report payments, refunds, disputes and payouts.
                </small>
              </span>
            </li>
            <li>
              <span className="bl-list-main">
                <strong>Right now</strong>
                <small>
                  {h.paymentsInFlight} payment{h.paymentsInFlight === 1 ? "" : "s"} in progress · {h.openDisputes} open dispute{h.openDisputes === 1 ? "" : "s"} ·{" "}
                  {h.failedEvents} webhook event{h.failedEvents === 1 ? "" : "s"} that failed (the processor sends them again)
                </small>
              </span>
            </li>
          </ul>
          <h3 className="bl-label">Latest events from the processor</h3>
          {Array.isArray(h.events) && h.events.length ? (
            <div className="bl-table-wrap">
              <table className="bl-table">
                <thead>
                  <tr>
                    <th scope="col">Received</th>
                    <th scope="col">Kind</th>
                    <th scope="col">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {h.events.map((e, i) => (
                    <tr key={`${e.receivedAt}-${i}`}>
                      <td>{dateText(e.receivedAt)}</td>
                      <td>{e.type}</td>
                      <td>
                        {e.status}
                        {e.note ? ` · ${e.note}` : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="bl-muted">None yet. Events appear here once the processor sends its first webhook.</p>
          )}
        </>
      )}
    </section>
  );
}
