import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useFeatureGate } from "../features/flags";
import { horsemenApi, type GroupCard, type HubPayload } from "../horsemen/api";
import { HorsemenGate, Picker, Segmented, groupStatus } from "../horsemen/ui";
import Modal from "../components/Modal";
import DialogHead from "../components/ui/DialogHead";
import PageLoading from "../components/ui/PageLoading";
import "../horsemen/horsemen.css";

export default function HorsemenGroups() {
  const { flags, ready } = useFeatureGate();
  const navigate = useNavigate();
  const [hub, setHub] = useState<HubPayload | null>(null);
  const [error, setError] = useState("");
  const [region, setRegion] = useState("");
  const [discipline, setDiscipline] = useState("");
  const [interest, setInterest] = useState("");
  const [more, setMore] = useState(false);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState("");

  const load = () => {
    setError("");
    horsemenApi.hub()
      .then(setHub)
      .catch((reason) => setError(reason instanceof Error ? reason.message : "Groups could not be loaded."));
  };

  useEffect(() => {
    if (ready && flags.horsemenHub) load();
  }, [ready, flags.horsemenHub]);

  const discover = useMemo(() => {
    const rows = hub?.discover ?? [];
    return rows.filter((group) => (!region || group.region === region) && (!discipline || group.discipline === discipline) && (!interest || group.interest === interest));
  }, [hub, region, discipline, interest]);

  async function join(group: GroupCard) {
    setBusyId(group.id);
    try {
      await horsemenApi.join(group.id);
      navigate(`/horsemen/groups/${group.id}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The group could not be joined.");
      setBusyId("");
    }
  }

  return (
    <HorsemenGate>
      <div className="hh">
        <Link className="hh-back" to="/horsemen">Horsemen&apos;s Hub</Link>
        <header className="hh-hero gx-glass">
          <span className="hh-kicker">Groups</span>
          <h1>My groups<span>.</span></h1>
          <p className="hh-lead">Open a group you belong to, or join one by region.</p>
          <div className="hh-actions" style={{ marginTop: 14 }}>
            <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>Create group</button>
          </div>
        </header>

        {error && (
          <section className="hh-card gx-glass hh-empty">
            <p className="hh-error">{error}</p>
            <button type="button" className="btn btn-quiet" onClick={load}>Try again</button>
          </section>
        )}
        {!hub && !error && <PageLoading />}

        {hub && (
          <>
            <section className="hh-card gx-glass">
              <h2>Your groups</h2>
              <div className="hh-list" style={{ marginTop: 12 }}>
                {hub.mine.length === 0 && (
                  <div className="hh-empty">
                    <p className="hh-muted">You have not joined a group yet. Create one, or join an open group below.</p>
                  </div>
                )}
                {hub.mine.map((group) => <GroupRow key={group.id} group={group} busy={busyId === group.id} onJoin={join} />)}
              </div>
            </section>

            <section className="hh-list">
              <h2>Groups to join</h2>
              <Picker label="Region" value={region} onChange={setRegion} options={[{ value: "", label: "All regions" }, ...hub.regions.map((item) => ({ value: item, label: item }))]} />
              <button type="button" className="btn btn-quiet" aria-expanded={more} onClick={() => setMore((open) => !open)}>
                {more ? "Hide extra filters" : "More filters"}
              </button>
              {more && (
                <>
                  <Picker label="Discipline" value={discipline} onChange={setDiscipline} options={[{ value: "", label: "All disciplines" }, ...hub.disciplines.map((item) => ({ value: item, label: item }))]} />
                  <Picker label="Interest" value={interest} onChange={setInterest} options={[{ value: "", label: "All interests" }, ...hub.interests.map((item) => ({ value: item, label: item }))]} />
                </>
              )}
              {discover.length === 0 && (
                <section className="hh-card gx-glass hh-empty">
                  <p className="hh-muted">No groups match those filters.</p>
                </section>
              )}
              {discover.map((group) => <GroupRow key={group.id} group={group} busy={busyId === group.id} onJoin={join} />)}
            </section>
          </>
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
    </HorsemenGate>
  );
}

function GroupRow({ group, busy, onJoin }: { group: GroupCard; busy: boolean; onJoin: (group: GroupCard) => void }) {
  const status = groupStatus(group);
  const joined = group.membership?.status === "active";
  const waiting = group.membership?.status === "pending";
  return (
    <article className="hh-row">
      <div>
        <strong>{group.name}</strong>
        <span className="hh-meta">{[group.region, group.track, `${group.memberCount} members`].filter(Boolean).join(" · ")}</span>
        <div style={{ marginTop: 8 }}>
          <span className={`hh-status ${status.tone}`}>{status.label}</span>
          {group.kind === "association" && <span className="hh-status is-joined">Association</span>}
          {group.verified && <span className="hh-status is-open">Verified</span>}
        </div>
      </div>
      {joined || waiting ? (
        <Link className="btn btn-quiet" to={`/horsemen/groups/${group.id}`}>{waiting ? "View request" : "Open"}</Link>
      ) : (
        <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => onJoin(group)}>
          {group.visibility === "private" ? "Ask to join" : "Join"}
        </button>
      )}
    </article>
  );
}

function CreateGroup({
  regions, disciplines, interests, onClose, onCreated,
}: {
  regions: string[]; disciplines: string[]; interests: string[]; onClose: () => void; onCreated: (id: string) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [askToJoin, setAskToJoin] = useState(false);
  const [kind, setKind] = useState("group");
  const [contactEmail, setContactEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [dues, setDues] = useState("");
  const [duesInterval, setDuesInterval] = useState("annual");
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
      const created = await horsemenApi.create({
        name,
        description,
        visibility: askToJoin ? "private" : "public",
        kind,
        about: description,
        contactEmail,
        website,
        duesAmountCents: kind === "association" && dues ? String(Math.round(Number(dues) * 100)) : "",
        duesInterval: kind === "association" ? duesInterval : "",
        region,
        track,
        discipline,
        interest,
      });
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
        <Segmented label="Type" value={kind} onChange={setKind} options={[{ value: "group", label: "Group" }, { value: "association", label: "Association" }]} />
        <label className="hh-field">Name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required /></label>
        <label className="hh-field">About<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={800} rows={3} /></label>
        <div className="hh-switch-row">
          <span>Ask before someone joins</span>
          <button type="button" className="hh-toggle" role="switch" aria-checked={askToJoin} aria-label="Ask before someone joins" onClick={() => setAskToJoin((on) => !on)}>
            <i />
          </button>
        </div>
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
        {kind === "association" && (
          <>
            <label className="hh-field">Contact email<input value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} maxLength={160} /></label>
            <label className="hh-field">Website<input value={website} onChange={(event) => setWebsite(event.target.value)} maxLength={200} /></label>
            <label className="hh-field">Dues amount<input value={dues} onChange={(event) => setDues(event.target.value)} inputMode="decimal" placeholder="Optional" /></label>
            <Segmented label="Dues schedule" value={duesInterval} onChange={setDuesInterval} options={[{ value: "annual", label: "Annual" }, { value: "monthly", label: "Monthly" }]} />
          </>
        )}
        {error && <p className="hh-error">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Creating…" : "Create group"}</button>
      </form>
    </Modal>
  );
}
