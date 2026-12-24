import type { HorseHistory, HorsePublicProfile } from "../share/horseHistory";

function dash(value: string | number | null | undefined) {
  if (value == null || value === "") return "Not on file";
  return String(value);
}

function money(value: number | null | undefined) {
  if (value == null) return "Not on file";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
}

function record(starts: number | null, wins: number | null, places: number | null, shows: number | null) {
  if (starts == null) return "Not on file";
  return `${starts}: ${wins ?? 0}-${places ?? 0}-${shows ?? 0}`;
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="ph-fact">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function SplitTable({ title, rows }: { title: string; rows: HorsePublicProfile["surfaceSplits"] }) {
  if (!rows.length) {
    return (
      <section className="ph-profile-block">
        <h3>{title}</h3>
        <p className="ph-quiet-note">Not on file</p>
      </section>
    );
  }
  return (
    <section className="ph-profile-block">
      <h3>{title}</h3>
      <table className="ph-profile-table">
        <thead>
          <tr>
            <th>Split</th>
            <th>Starts</th>
            <th>1st</th>
            <th>2nd</th>
            <th>3rd</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <td>{row.label}</td>
              <td>{dash(row.starts)}</td>
              <td>{dash(row.wins)}</td>
              <td>{dash(row.places)}</td>
              <td>{dash(row.shows)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default function HorseProfileFacts({ history, loading }: { history: HorseHistory | null; loading: boolean }) {
  const profile = history?.profile ?? null;
  if (loading && !profile) {
    return (
      <section className="ph-card gx-glass ph-profile-facts" aria-labelledby="ph-profile-facts">
        <h2 id="ph-profile-facts">Horse profile</h2>
        <p className="ph-quiet-note" role="status">Loading stored profile…</p>
      </section>
    );
  }
  if (!profile) {
    return (
      <section className="ph-card gx-glass ph-profile-facts" aria-labelledby="ph-profile-facts">
        <h2 id="ph-profile-facts">Horse profile</h2>
        <p className="ph-quiet-note">Profile details are not on file yet.</p>
      </section>
    );
  }
  const family = profile.family;
  return (
    <section className="ph-card gx-glass ph-profile-facts" aria-labelledby="ph-profile-facts">
      <header className="ph-history-head">
        <p className="ph-kicker">Stored racing record</p>
        <h2 id="ph-profile-facts">Horse profile</h2>
      </header>
      {profile.refreshing || history?.profileRefreshing ? (
        <p className="ph-quiet-note" role="status">Updating stored profile…</p>
      ) : null}
      <div className="ph-fact-grid">
        <Fact label="Sex" value={dash(profile.sex)} />
        <Fact label="Color" value={dash(profile.color)} />
        <Fact label="Foaled" value={dash(profile.foaled)} />
        <Fact label="Age" value={dash(profile.age)} />
        <Fact label="Bred" value={dash([profile.stateBred, profile.country].filter(Boolean).join(", "))} />
        <Fact label="Breeder" value={dash(profile.breeder)} />
        <Fact label="Owner" value={dash(profile.owner)} />
        <Fact label="Trainer" value={dash(profile.trainer)} />
        <Fact label="Last jockey" value={dash(profile.jockey)} />
        <Fact label="Sire" value={dash(profile.sire)} />
        <Fact label="Dam" value={dash(profile.dam)} />
        <Fact label="Dam sire" value={dash(profile.damSire)} />
        <Fact
          label="Career"
          value={
            history?.careerStats?.starts != null && (profile.career?.starts == null || history.careerStats.starts >= profile.career.starts)
              ? record(history.careerStats.starts, history.careerStats.wins, history.careerStats.places, history.careerStats.shows)
              : profile.career
                ? record(profile.career.starts, profile.career.wins, profile.career.places, profile.career.shows)
                : "Not on file"
          }
        />
        <Fact label="Earnings" value={history?.careerStats?.earnings || money(profile.career?.earnings)} />
        <Fact label="Best figure" value={dash(profile.career?.bestFigure)} />
        <Fact label="Sales" value={dash(profile.sales)} />
      </div>
      {profile.yearStats.length ? (
        <section className="ph-profile-block">
          <h3>Year by year</h3>
          <table className="ph-profile-table">
            <thead>
              <tr>
                <th>Year</th>
                <th>Starts</th>
                <th>1st</th>
                <th>2nd</th>
                <th>3rd</th>
                <th>Best</th>
              </tr>
            </thead>
            <tbody>
              {profile.yearStats.map((row) => (
                <tr key={String(row.year)}>
                  <td>{row.year}</td>
                  <td>{dash(row.starts)}</td>
                  <td>{dash(row.wins)}</td>
                  <td>{dash(row.places)}</td>
                  <td>{dash(row.shows)}</td>
                  <td>{dash(row.bestFigure)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : (
        <section className="ph-profile-block">
          <h3>Year by year</h3>
          <p className="ph-quiet-note">Not on file</p>
        </section>
      )}
      <SplitTable title="Surface and going" rows={profile.surfaceSplits} />
      <SplitTable title="Distance" rows={profile.distanceSplits} />
      <section className="ph-profile-block">
        <h3>Jockeys</h3>
        <p>{profile.jockeys.length ? profile.jockeys.join(", ") : "Not on file"}</p>
      </section>
      <section className="ph-profile-block">
        <h3>Workouts</h3>
        {profile.workouts.length ? (
          <ul className="ph-profile-list">
            {profile.workouts.map((work, index) => (
              <li key={`${work.date}-${index}`}>
                {[work.date, work.track, work.distance, work.surface, work.time, work.note, work.rank].filter(Boolean).join(" · ") || "Workout on file"}
              </li>
            ))}
          </ul>
        ) : (
          <p className="ph-quiet-note">Not on file</p>
        )}
      </section>
      <section className="ph-profile-block">
        <h3>Pedigree</h3>
        {profile.pedigree.length ? (
          <ol className="ph-profile-list">
            {profile.pedigree.map((node) => (
              <li key={`${node.name}-${node.year ?? ""}`}>
                {[node.name, node.country, node.year].filter(Boolean).join(" · ")}
              </li>
            ))}
          </ol>
        ) : (
          <p className="ph-quiet-note">Not on file</p>
        )}
      </section>
      <section className="ph-profile-block" aria-labelledby="ph-family">
        <h3 id="ph-family">Family analysis</h3>
        <div className="ph-fact-grid">
          <Fact label="Sire record" value={family.sire ? `${family.sire.name}: ${dash(family.sire.record)}` : "Not on file"} />
          <Fact label="Dam record" value={family.dam ? `${family.dam.name}: ${dash(family.dam.record)}` : "Not on file"} />
          <Fact label="Dam sire record" value={family.damsire ? `${family.damsire.name}: ${dash(family.damsire.record)}` : "Not on file"} />
          <Fact label="Siblings" value={family.siblings.length ? family.siblings.join(", ") : "Not on file"} />
          <Fact label="Inbreeding" value={dash(family.inbreeding)} />
          <Fact label="Dosage" value={dash(family.dosage)} />
          <Fact label="Aptitude" value={dash(family.aptitude)} />
        </div>
        <p>{family.summary || "Family summary is not on file yet."}</p>
      </section>
    </section>
  );
}
