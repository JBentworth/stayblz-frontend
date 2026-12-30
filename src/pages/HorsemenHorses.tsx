import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useFeatureGate } from "../features/flags";
import { horsemenApi, type BrowseHorse, type HorseHubRow } from "../horsemen/api";
import { FilterChip, HorsemenGate } from "../horsemen/ui";
import PageLoading from "../components/ui/PageLoading";
import "../horsemen/horsemen.css";

const READINESS: Record<string, string> = {
  race_ready: "Race-ready",
  thirty_days: "30 days out",
  layoff: "Layoff",
  in_training: "In training",
};
const CONDITIONS = ["Maiden", "Maiden claiming", "NW1", "NW2", "NW3", "Allowance", "Claiming", "Stakes"];
const AGES = [
  ["2YO", "2-year-olds"],
  ["3YO", "3-year-olds"],
  ["4YO+", "4 and up"],
] as const;
const SEXES = [
  ["Colt/Gelding", "Colts and geldings"],
  ["Filly/Mare", "Fillies and mares"],
] as const;

function priceLabel(value: string) {
  return value.trim() ? `Claiming ${value}` : "No price listed";
}

function hasPrice(value: string) {
  return /\d/.test(value);
}

export default function HorsemenHorses() {
  const { flags, ready } = useFeatureGate();
  const [horses, setHorses] = useState<HorseHubRow[]>([]);
  const [listed, setListed] = useState<BrowseHorse[]>([]);
  const [regions, setRegions] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [region, setRegion] = useState("");
  const [sex, setSex] = useState("");
  const [age, setAge] = useState("");
  const [price, setPrice] = useState("");
  const [condition, setCondition] = useState("");
  const [readiness, setReadiness] = useState("");
  const [more, setMore] = useState(false);
  const [listing, setListing] = useState(false);

  const load = () => {
    setError("");
    Promise.all([horsemenApi.hub(), horsemenApi.inventory(), horsemenApi.browse({})])
      .then(([hub, inventory, browse]) => {
        setRegions(hub.regions);
        setHorses(inventory.horses);
        setListed(browse.horses);
        setLoaded(true);
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : "Horses could not be loaded."));
  };

  useEffect(() => {
    if (ready && flags.horsemenHub) load();
  }, [ready, flags.horsemenHub]);

  const shown = useMemo(() => listed.filter((horse) =>
    (!region || horse.region === region) &&
    (!sex || horse.sexBand === sex) &&
    (!age || horse.ageBand === age) &&
    (!price || (price === "priced" ? hasPrice(horse.claimingPrice) : !hasPrice(horse.claimingPrice))) &&
    (!condition || horse.condition === condition) &&
    (!readiness || horse.readiness === readiness),
  ), [listed, region, sex, age, price, condition, readiness]);

  return (
    <HorsemenGate>
      <div className="hh">
        <Link className="hh-back" to="/horsemen">Horsemen&apos;s Hub</Link>
        <header className="hh-hero gx-glass">
          <span className="hh-kicker">Inventory</span>
          <h1>Browse horses<span>.</span></h1>
          <p className="hh-lead">Horses owners listed for a circuit. Private horses stay off this list.</p>
          <div className="hh-actions" style={{ marginTop: 14 }}>
            <button type="button" className="btn btn-primary" onClick={() => setListing((open) => !open)}>
              {listing ? "Hide listing form" : "List a horse"}
            </button>
          </div>
        </header>

        {error && (
          <section className="hh-card gx-glass hh-empty">
            <p className="hh-error">{error}</p>
            <button type="button" className="btn btn-quiet" onClick={load}>Try again</button>
          </section>
        )}
        {!loaded && !error && <PageLoading />}

        {loaded && (
          <>
            <div className="hh-chips" aria-label="Region">
              <FilterChip label="All regions" pressed={!region} onClick={() => setRegion("")} />
              {regions.map((item) => <FilterChip key={item} label={item} pressed={region === item} onClick={() => setRegion(item)} />)}
            </div>
            <div className="hh-chips" aria-label="Sex">
              <FilterChip label="Any sex" pressed={!sex} onClick={() => setSex("")} />
              {SEXES.map(([value, label]) => <FilterChip key={value} label={label} pressed={sex === value} onClick={() => setSex(value)} />)}
            </div>
            <div className="hh-chips" aria-label="Age">
              <FilterChip label="Any age" pressed={!age} onClick={() => setAge("")} />
              {AGES.map(([value, label]) => <FilterChip key={value} label={label} pressed={age === value} onClick={() => setAge(value)} />)}
            </div>
            <div className="hh-chips" aria-label="Price">
              <FilterChip label="Any price" pressed={!price} onClick={() => setPrice("")} />
              <FilterChip label="Has a price" pressed={price === "priced"} onClick={() => setPrice("priced")} />
              <FilterChip label="No price listed" pressed={price === "unpriced"} onClick={() => setPrice("unpriced")} />
            </div>
            <button type="button" className="btn btn-quiet" aria-expanded={more} onClick={() => setMore((open) => !open)}>
              {more ? "Hide extra filters" : "More filters"}
            </button>
            {more && (
              <>
                <div className="hh-chips" aria-label="Condition">
                  <FilterChip label="Any condition" pressed={!condition} onClick={() => setCondition("")} />
                  {CONDITIONS.map((item) => <FilterChip key={item} label={item} pressed={condition === item} onClick={() => setCondition(item)} />)}
                </div>
                <div className="hh-chips" aria-label="Readiness">
                  <FilterChip label="Any readiness" pressed={!readiness} onClick={() => setReadiness("")} />
                  {Object.entries(READINESS).map(([value, label]) => (
                    <FilterChip key={value} label={label} pressed={readiness === value} onClick={() => setReadiness(value)} />
                  ))}
                </div>
              </>
            )}

            {shown.length === 0 ? (
              <section className="hh-card gx-glass hh-empty">
                <h2>No horses match</h2>
                <p className="hh-muted">No listed horses match those filters. Clear a filter or list a horse for this region.</p>
              </section>
            ) : (
              <div className="hh-horses">
                {shown.map((horse) => (
                  <article className="hh-horse gx-glass" key={horse.id}>
                    <strong>{horse.name}</strong>
                    <p className="hh-facts">{[horse.ageBand, horse.sexBand].filter(Boolean).join(" · ")}</p>
                    <p className="hh-facts">{horse.region || "Region not set"}</p>
                    <p className="hh-price">{priceLabel(horse.claimingPrice)}</p>
                    {horse.mine ? (
                      <Link className="btn btn-quiet" to={`/community/horses/${horse.id}`}>Your horse</Link>
                    ) : (
                      <Link className="btn btn-quiet" to={`/community/people/${horse.ownerId}`}>Contact</Link>
                    )}
                  </article>
                ))}
              </div>
            )}

            {listing && <HorseTags horses={horses} regions={regions} onSaved={load} />}
          </>
        )}
      </div>
    </HorsemenGate>
  );
}

function HorseTags({ horses, regions, onSaved }: { horses: HorseHubRow[]; regions: string[]; onSaved: () => void }) {
  const [horseId, setHorseId] = useState(horses[0]?.id ?? "");
  const [region, setRegion] = useState(regions[0] ?? "");
  const [readiness, setReadiness] = useState("race_ready");
  const [condition, setCondition] = useState("Maiden");
  const [track, setTrack] = useState("");
  const [surface, setSurface] = useState("dirt");
  const [distance, setDistance] = useState("sprint");
  const [claimingPrice, setClaimingPrice] = useState("");
  const [note, setNote] = useState("");
  if (!horses.length) {
    return (
      <section className="hh-card gx-glass hh-empty">
        <p className="hh-muted">Add a horse to your stable before you list one.</p>
      </section>
    );
  }
  return (
    <form
      className="hh-card gx-glass hh-form"
      onSubmit={(event) => {
        event.preventDefault();
        setNote("");
        horsemenApi.saveListing({ horseId, region, readiness, condition, track, surface, distance, claimingPrice })
          .then(() => { setNote("Listed."); onSaved(); })
          .catch((reason) => setNote(reason instanceof Error ? reason.message : "The horse could not be listed."));
      }}
    >
      <h2>List a horse</h2>
      <label className="hh-field">Horse
        <select value={horseId} onChange={(event) => setHorseId(event.target.value)}>
          {horses.map((horse) => <option key={horse.id} value={horse.id}>{horse.name}</option>)}
        </select>
      </label>
      <label className="hh-field">Region
        <select value={region} onChange={(event) => setRegion(event.target.value)}>
          {regions.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      <label className="hh-field">Condition
        <select value={condition} onChange={(event) => setCondition(event.target.value)}>
          {CONDITIONS.map((item) => <option key={item}>{item}</option>)}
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
      <button type="submit" className="btn btn-primary">Save listing</button>
      {note && <p className="hh-muted">{note}</p>}
    </form>
  );
}
