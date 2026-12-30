import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useFeatureGate } from "../features/flags";
import { horsemenApi, type BrowseHorse, type GroupCard, type HorseHubRow, type HubPayload } from "../horsemen/api";
import Modal from "../components/Modal";
import DialogHead from "../components/ui/DialogHead";
import PageLoading from "../components/ui/PageLoading";
import StatusPage from "../components/status/StatusPage";
import "../horsemen/horsemen.css";

const READINESS: Record<string, string> = {
  race_ready: "Race-ready",
  thirty_days: "30 days out",
  layoff: "Layoff",
  in_training: "In training",
};

export default function HorsemenHub() {
  const { flags, ready } = useFeatureGate();
  const navigate = useNavigate();
  const [hub, setHub] = useState<HubPayload | null>(null);
  const [horses, setHorses] = useState<HorseHubRow[]>([]);
  const [listed, setListed] = useState<BrowseHorse[]>([]);
  const [error, setError] = useState("");
  const [region, setRegion] = useState("");
  const [discipline, setDiscipline] = useState("");
  const [interest, setInterest] = useState("");
  const [horseRegion, setHorseRegion] = useState("");
  const [horseCondition, setHorseCondition] = useState("");
  const [horseReadiness, setHorseReadiness] = useState("");
  const [horseAge, setHorseAge] = useState("");
  const [horseSex, setHorseSex] = useState("");
  const [creating, setCreating] = useState(false);

  const load = () => {
    setError("");
    Promise.all([horsemenApi.hub(), horsemenApi.inventory(), horsemenApi.browse({})])
      .then(([next, inventory, browse]) => {
        setHub(next);
        setHorses(inventory.horses);
        setListed(browse.horses);
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : "The hub could not be loaded."));
  };

  useEffect(() => {
    if (ready && flags.horsemenHub) load();
  }, [ready, flags.horsemenHub]);

  const discover = useMemo(() => {
    const rows = hub?.discover ?? [];
    return rows.filter((group) => (!region || group.region === region) && (!discipline || group.discipline === discipline) && (!interest || group.interest === interest));
  }, [hub, region, discipline, interest]);

  const regionalHorses = useMemo(() => {
    return listed.filter((horse) =>
      (!horseRegion || horse.region === horseRegion) &&
      (!horseCondition || horse.condition === horseCondition) &&
      (!horseReadiness || horse.readiness === horseReadiness) &&
      (!horseAge || horse.ageBand === horseAge) &&
      (!horseSex || horse.sexBand === horseSex),
    );
  }, [listed, horseRegion, horseCondition, horseReadiness, horseAge, horseSex]);

  if (!ready) return <PageLoading />;
  if (!flags.horsemenHub) return <StatusPage kind="not-found" />;
  if (!hub && !error) return <PageLoading />;

  return (
    <div className="hh">
      <header className="hh-hero gx-glass">
        <span className="hh-kicker">Horsemen</span>
        <h1>Horsemen&apos;s Hub<span>.</span></h1>
        <p className="hh-lead">Find a group by region, track, or trade. Join the conversation, and mark which horses are ready to run.</p>
        <div className="hh-actions" style={{ marginTop: 14 }}>
          <button type="button" className="hh-primary" onClick={() => setCreating(true)}>Create a group</button>
        </div>
      </header>

      {error && (
        <section className="hh-card gx-glass">
          <p className="hh-error">{error}</p>
          <button type="button" className="hh-quiet" onClick={load}>Try again</button>
        </section>
      )}

      {hub && (
        <div className="hh-grid">
          <div className="hh-list">
            <section className="hh-card gx-glass">
              <h2>Your groups</h2>
              <p className="hh-muted">Groups you belong to, including requests still waiting.</p>
              <div className="hh-list" style={{ marginTop: 12 }}>
                {hub.mine.length === 0 && <p className="hh-muted">You have not joined a horsemen&apos;s group yet.</p>}
                {hub.mine.map((group) => <GroupRow key={group.id} group={group} />)}
              </div>
            </section>

            <section className="hh-card gx-glass">
              <h2>Discover groups</h2>
              <div className="hh-chips" style={{ margin: "12px 0" }}>
                <FilterChip label="All regions" pressed={!region} onClick={() => setRegion("")} />
                {hub.regions.map((item) => <FilterChip key={item} label={item} pressed={region === item} onClick={() => setRegion(item)} />)}
              </div>
              <div className="hh-chips" style={{ marginBottom: 12 }}>
                <FilterChip label="All disciplines" pressed={!discipline} onClick={() => setDiscipline("")} />
                {hub.disciplines.map((item) => <FilterChip key={item} label={item} pressed={discipline === item} onClick={() => setDiscipline(item)} />)}
              </div>
              <div className="hh-chips" style={{ marginBottom: 12 }}>
                <FilterChip label="All interests" pressed={!interest} onClick={() => setInterest("")} />
                {hub.interests.map((item) => <FilterChip key={item} label={item} pressed={interest === item} onClick={() => setInterest(item)} />)}
              </div>
              <div className="hh-list">
                {discover.length === 0 && <p className="hh-muted">No groups match those filters.</p>}
                {discover.map((group) => <GroupRow key={group.id} group={group} />)}
              </div>
            </section>

            <section className="hh-card gx-glass">
              <h2>Regional horse inventory</h2>
              <p className="hh-muted">Browse horses owners and trainers listed for a circuit. Filter by region, condition, readiness, age, and sex. Private horses stay off this list.</p>
              <div className="hh-list" style={{ marginTop: 12 }}>
                {hub.supply.length === 0 && <p className="hh-muted">No horses are listed for a region yet.</p>}
                {hub.supply.map((row) => (
                  <button type="button" className="hh-row" key={row.region} onClick={() => setHorseRegion(row.region)}>
                    <div>
                      <strong>{row.region}</strong>
                      <span className="hh-meta">{row.raceReady} race-ready</span>
                    </div>
                    <span className="hh-count">{row.horses}</span>
                  </button>
                ))}
              </div>
              <div className="hh-chips" style={{ margin: "12px 0" }}>
                <FilterChip label="All regions" pressed={!horseRegion} onClick={() => setHorseRegion("")} />
                {hub.regions.map((item) => <FilterChip key={item} label={item} pressed={horseRegion === item} onClick={() => setHorseRegion(item)} />)}
              </div>
              <div className="hh-chips" style={{ marginBottom: 12 }}>
                <FilterChip label="Any condition" pressed={!horseCondition} onClick={() => setHorseCondition("")} />
                {["Maiden", "Maiden claiming", "NW1", "NW2", "NW3", "Allowance", "Claiming", "Stakes"].map((item) => (
                  <FilterChip key={item} label={item} pressed={horseCondition === item} onClick={() => setHorseCondition(item)} />
                ))}
              </div>
              <div className="hh-chips" style={{ marginBottom: 12 }}>
                <FilterChip label="Any readiness" pressed={!horseReadiness} onClick={() => setHorseReadiness("")} />
                {Object.entries(READINESS).map(([value, label]) => (
                  <FilterChip key={value} label={label} pressed={horseReadiness === value} onClick={() => setHorseReadiness(value)} />
                ))}
              </div>
              <div className="hh-chips" style={{ marginBottom: 12 }}>
                <FilterChip label="Any age" pressed={!horseAge} onClick={() => setHorseAge("")} />
                {["2YO", "3YO", "4YO+"].map((item) => <FilterChip key={item} label={item} pressed={horseAge === item} onClick={() => setHorseAge(item)} />)}
                <FilterChip label="Colt/Gelding" pressed={horseSex === "Colt/Gelding"} onClick={() => setHorseSex(horseSex === "Colt/Gelding" ? "" : "Colt/Gelding")} />
                <FilterChip label="Filly/Mare" pressed={horseSex === "Filly/Mare"} onClick={() => setHorseSex(horseSex === "Filly/Mare" ? "" : "Filly/Mare")} />
              </div>
              <div className="hh-list">
                {regionalHorses.length === 0 && <p className="hh-muted">No listed horses match those filters.</p>}
                {regionalHorses.map((horse) => (
                  <Link className="hh-row" key={horse.id} to={`/community/horses/${horse.id}`}>
                    <div>
                      <strong>{horse.name}</strong>
                      <span className="hh-meta">
                        {[horse.region, horse.track, horse.condition, READINESS[horse.readiness] ?? horse.readiness, horse.ageBand, horse.sexBand, horse.stateBred, horse.trainer, horse.claimingPrice && `Claiming ${horse.claimingPrice}`].filter(Boolean).join(" · ")}
                      </span>
                    </div>
                    <span className="hh-meta">{horse.ownerName}</span>
                  </Link>
                ))}
              </div>
              <HorseTags horses={horses} regions={hub.regions} onSaved={load} />
            </section>
          </div>

          <aside className="hh-list">
            <section className="hh-card gx-glass">
              <h2>Recent activity</h2>
              <div className="hh-list" style={{ marginTop: 12 }}>
                {hub.activity.length === 0 && <p className="hh-muted">Posts from your groups will show here.</p>}
                {hub.activity.map((item) => (
                  <Link className="hh-row" key={`${item.groupId}-${item.at}`} to={`/horsemen/groups/${item.groupId}`}>
                    <div>
                      <strong>{item.groupName}</strong>
                      <span className="hh-meta">{item.authorName}: {item.text}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
            <section className="hh-card gx-glass">
              <h2>Horsemen to meet</h2>
              <div className="hh-list" style={{ marginTop: 12 }}>
                {hub.people.length === 0 && <p className="hh-muted">Members with a racing role will show here.</p>}
                {hub.people.map((person) => (
                  <Link className="hh-row" key={person.id} to={`/community/people/${person.id}`}>
                    <div>
                      <strong>{person.name}</strong>
                      <span className="hh-meta">{[person.role, person.city].filter(Boolean).join(" · ")}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          </aside>
        </div>
      )}

      {creating && hub && (
        <CreateGroup
          regions={hub.regions}
          disciplines={hub.disciplines}
          interests={hub.interests}
          onClose={() => setCreating(false)}
          onCreated={(id) => navigate(`/horsemen/groups/${id}`)}
        />
      )}
    </div>
  );
}

function FilterChip({ label, pressed, onClick }: { label: string; pressed: boolean; onClick: () => void }) {
  return <button type="button" className="hh-chip" aria-pressed={pressed} onClick={onClick}>{label}</button>;
}

function GroupRow({ group }: { group: GroupCard }) {
  const state = group.membership?.status === "pending" ? "Request sent" : group.membership?.status === "active" ? "Joined" : group.visibility === "private" ? "Private" : "Open";
  return (
    <Link className="hh-row" to={`/horsemen/groups/${group.id}`}>
      <div>
        <strong>{group.name}</strong>
        <span className="hh-meta">{[group.region, group.track, group.discipline, group.interest, state].filter(Boolean).join(" · ")}</span>
      </div>
      <span className="hh-count">{group.memberCount}</span>
    </Link>
  );
}

function HorseTags({ horses, regions, onSaved }: { horses: HorseHubRow[]; regions: string[]; onSaved: () => void }) {
  const [horseId, setHorseId] = useState(horses[0]?.id ?? "");
  const [region, setRegion] = useState("Mountain West");
  const [readiness, setReadiness] = useState("race_ready");
  const [condition, setCondition] = useState("Maiden");
  const [track, setTrack] = useState("");
  const [surface, setSurface] = useState("dirt");
  const [distance, setDistance] = useState("sprint");
  const [claimingPrice, setClaimingPrice] = useState("");
  const [note, setNote] = useState("");
  if (!horses.length) return <p className="hh-muted" style={{ marginTop: 12 }}>Add a horse to your stable to list it for a region.</p>;
  return (
    <form
      className="hh-form"
      style={{ marginTop: 16 }}
      onSubmit={(event) => {
        event.preventDefault();
        setNote("");
        horsemenApi.saveListing({ horseId, region, readiness, condition, track, surface, distance, claimingPrice })
          .then(() => { setNote("Listed."); onSaved(); })
          .catch((reason) => setNote(reason instanceof Error ? reason.message : "The horse could not be listed."));
      }}
    >
      <label className="hh-field">Horse
        <select value={horseId} onChange={(event) => setHorseId(event.target.value)}>
          {horses.map((horse) => <option key={horse.id} value={horse.id}>{horse.name}{horse.listing ? ` · ${READINESS[horse.listing.readiness] ?? horse.listing.readiness}` : ""}</option>)}
        </select>
      </label>
      <label className="hh-field">Region
        <select value={region} onChange={(event) => setRegion(event.target.value)}>
          {regions.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      <label className="hh-field">Condition
        <select value={condition} onChange={(event) => setCondition(event.target.value)}>
          {["Maiden", "Maiden claiming", "NW1", "NW2", "NW3", "Allowance", "Claiming", "Stakes"].map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      <label className="hh-field">Readiness
        <select value={readiness} onChange={(event) => setReadiness(event.target.value)}>
          {Object.entries(READINESS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="hh-field">Track<input value={track} onChange={(event) => setTrack(event.target.value)} maxLength={80} /></label>
      <label className="hh-field">Surface
        <select value={surface} onChange={(event) => setSurface(event.target.value)}>
          <option value="dirt">Dirt</option>
          <option value="turf">Turf</option>
          <option value="synthetic">Synthetic</option>
        </select>
      </label>
      <label className="hh-field">Distance
        <select value={distance} onChange={(event) => setDistance(event.target.value)}>
          <option value="sprint">Sprint</option>
          <option value="route">Route</option>
        </select>
      </label>
      <label className="hh-field">Claiming price<input value={claimingPrice} onChange={(event) => setClaimingPrice(event.target.value)} maxLength={40} placeholder="Optional" /></label>
      <button type="submit" className="hh-primary">List horse in this region</button>
      {note && <p className="hh-muted">{note}</p>}
    </form>
  );
}

function CreateGroup({
  regions, disciplines, interests, onClose, onCreated,
}: {
  regions: string[]; disciplines: string[]; interests: string[]; onClose: () => void; onCreated: (id: string) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState("public");
  const [region, setRegion] = useState(regions[0] ?? "");
  const [track, setTrack] = useState("");
  const [discipline, setDiscipline] = useState(disciplines[0] ?? "");
  const [interest, setInterest] = useState(interests[0] ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const created = await horsemenApi.create({ name, description, visibility, region, track, discipline, interest });
      onCreated(created.group.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The group could not be created.");
      setBusy(false);
    }
  }

  return (
    <Modal label="Create a horsemen's group" onClose={onClose} className="modal-sm gx-layer">
      <DialogHead kicker="Horsemen" title="Create a group" onClose={onClose} />
      <form className="hh-form" onSubmit={submit}>
        <label className="hh-field">Name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required /></label>
        <label className="hh-field">About<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={800} rows={3} /></label>
        <label className="hh-field">Who can join
          <select value={visibility} onChange={(event) => setVisibility(event.target.value)}>
            <option value="public">Anyone can join</option>
            <option value="private">Ask to join</option>
          </select>
        </label>
        <label className="hh-field">Region
          <select value={region} onChange={(event) => setRegion(event.target.value)}>{regions.map((item) => <option key={item}>{item}</option>)}</select>
        </label>
        <label className="hh-field">Track<input value={track} onChange={(event) => setTrack(event.target.value)} maxLength={80} /></label>
        <label className="hh-field">Discipline
          <select value={discipline} onChange={(event) => setDiscipline(event.target.value)}>{disciplines.map((item) => <option key={item}>{item}</option>)}</select>
        </label>
        <label className="hh-field">Interest
          <select value={interest} onChange={(event) => setInterest(event.target.value)}>{interests.map((item) => <option key={item}>{item}</option>)}</select>
        </label>
        {error && <p className="hh-error">{error}</p>}
        <button type="submit" className="hh-primary" disabled={busy}>{busy ? "Creating…" : "Create group"}</button>
      </form>
    </Modal>
  );
}
