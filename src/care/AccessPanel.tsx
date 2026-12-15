import { useEffect, useState } from "react";
import { fmtDateTime } from "../appTime";
import { errorText } from "../components/community/api";
import { ACCESS_LABEL, PROVIDER_LABEL, care, type CareAccess, type CareActivity, type CareProvider } from "./api";

/** Who can work on the horse, and the activity log. The owner can change or end access. */
export default function AccessPanel({ horseId, horseName }: { horseId: string; horseName: string }) {
  const [providers, setProviders] = useState<CareProvider[] | null>(null);
  const [activity, setActivity] = useState<CareActivity[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  function load() {
    return Promise.all([care.providers(horseId), care.activity(horseId)])
      .then(([people, log]) => {
        setProviders(people.providers);
        setActivity(log.activity);
      })
      .catch((e) => {
        setProviders([]);
        setActivity([]);
        setError(errorText(e, "Access couldn't be loaded."));
      });
  }
  useEffect(() => {
    void load();
  }, [horseId]);

  async function change(provider: CareProvider, body: { access?: CareAccess; end?: boolean }) {
    setBusy(provider.id);
    setError("");
    try {
      await care.updateProvider(horseId, provider.id, body);
      await load();
    } catch (e) {
      setError(errorText(e, "That change couldn't be saved."));
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="care-card gx-glass">
      <div>
        <p className="care-kicker">{horseName}</p>
        <h2>Who has access</h2>
      </div>
      {error && (
        <p className="cm-error" role="alert">
          {error} <button type="button" className="cm-btn" onClick={() => void load()}>Try again</button>
        </p>
      )}
      {providers === null ? <AccessSkeleton /> : providers.length === 0 ? <p className="care-note">No one else has access yet. Use Send to share this horse with a trainer, vet, or farrier.</p> : (
        <ul className="care-timeline">
          {providers.map((provider) => (
            <li key={provider.id}>
              <strong>{PROVIDER_LABEL[provider.providerType]} · {provider.status}</strong>
              <small>{ACCESS_LABEL[provider.access]} · payer {provider.defaultPayer}{provider.billingEnabled ? "" : " · billing later"}</small>
              {provider.status !== "ended" && provider.status !== "declined" && (
                <div className="care-actions">
                  <div className="care-levels" role="group" aria-label={`Access for ${PROVIDER_LABEL[provider.providerType]}`}>
                    {(Object.keys(ACCESS_LABEL) as CareAccess[]).map((value) => (
                      <button
                        key={value}
                        type="button"
                        className={`care-option${provider.access === value ? " is-on" : ""}`}
                        aria-pressed={provider.access === value}
                        disabled={busy === provider.id}
                        onClick={() => { if (value !== provider.access) void change(provider, { access: value }); }}
                      >
                        {ACCESS_LABEL[value]}
                      </button>
                    ))}
                  </div>
                  <button type="button" className="cm-btn" disabled={busy === provider.id} onClick={() => void change(provider, { end: true })}>
                    End access
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <h3>Activity</h3>
      {activity === null ? <AccessSkeleton rows={2} /> : activity.length === 0 ? <p className="care-note">No activity yet.</p> : (
        <ol className="care-timeline">
          {activity.map((row) => (
            <li key={row.id}>
              <strong>{row.summary}</strong>
              <small>{fmtDateTime(row.createdAt)}</small>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function AccessSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <ul className="care-skel" aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <li key={index}>
          <span />
          <span />
        </li>
      ))}
    </ul>
  );
}
