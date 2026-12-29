import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, api } from "../../api";
import { catalogScreensOn, useFeatures } from "../../features/flags";
import { auctionExamplesEnabled } from "../auction/api";
import { catalogSearchFrom, QUARTER_HORSE_HOUSES, THOROUGHBRED_HOUSES } from "../auction/saleCatalog";
import { community, type HorseInput } from "./api";
import { FindHorseButton, PublicLookupNotice } from "../../horses/PublicLookupNotice";
import { usePublicHorseLookup } from "../../horses/usePublicHorseLookup";
import "./search-miss.css";

export type NameHint = { label: string; to: string };

/** Closest names from a shorter query, or a suggestions field on the search payload. */
export async function didYouMean(query: string, signal?: AbortSignal): Promise<NameHint[]> {
  const text = query.trim();
  const relaxed = text.length > 4 ? text.slice(0, Math.max(3, text.length - 2)).trim() : text.split(/\s+/)[0] ?? "";
  if (relaxed.length < 3 || relaxed.toLowerCase() === text.toLowerCase()) return [];
  try {
    const body = await api.get<unknown>(`/api/search/catalog?q=${encodeURIComponent(text)}`, { signal });
    const fromCatalog = hintsFrom(body);
    if (fromCatalog.length) return fromCatalog.slice(0, 5);
    const communityBody = await api.get<unknown>(`/api/community/search?q=${encodeURIComponent(relaxed)}`, { signal });
    return [...fixtureNameHints(text), ...hintsFrom(communityBody)].slice(0, 4);
  } catch (error) {
    if (signal?.aborted) throw error;
    return fixtureNameHints(text);
  }
}

const FIXTURE_NAMES = ["Zephyr Moonbeam", "Omaha Beach", "Blenheim Palace"];

function fixtureNameHints(query: string): NameHint[] {
  if (!auctionExamplesEnabled()) return [];
  const typed = query.trim().toLowerCase();
  return FIXTURE_NAMES.filter((name) => {
    const target = name.toLowerCase();
    return target !== typed && editDistance(typed, target) <= 2;
  }).map((name) => ({ label: name, to: `/community?q=${encodeURIComponent(name)}` }));
}

function editDistance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= b.length; j += 1) rows[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
    }
  }
  return rows[a.length][b.length];
}

function hintsFrom(body: unknown): NameHint[] {
  const bag = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const out: NameHint[] = [];
  const seen = new Set<string>();
  const add = (label: string, to: string) => {
    const name = label.trim();
    if (!name || seen.has(name.toLowerCase())) return;
    seen.add(name.toLowerCase());
    out.push({ label: name, to });
  };
  const suggestions = Array.isArray(bag.suggestions) ? bag.suggestions : catalogSearchFrom(body).suggestions;
  for (const item of suggestions) {
    if (typeof item === "string") {
      add(item, `/community?q=${encodeURIComponent(item)}`);
      continue;
    }
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const label = String(row.name ?? row.label ?? "").trim();
    const to = typeof row.to === "string" && row.to.startsWith("/") ? row.to : "";
    if (label) add(label, to || `/community?q=${encodeURIComponent(label)}`);
  }
  const horses = Array.isArray(bag.horses) ? bag.horses : [];
  for (const item of horses) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = String(row.id ?? "");
    const name = String(row.name ?? "").trim();
    if (name && id) add(name, `/community/horses/${id}`);
  }
  return out;
}

const BREEDS = [
  { id: "Quarter Horse", label: "Quarter Horse" },
  { id: "Thoroughbred", label: "Thoroughbred" },
  { id: "Other", label: "Other" },
] as const;

/**
 * Shown when a search matches nothing. Add is one tap, a breed chip is the second, Save is the third.
 */
export default function SearchMiss({ query, onHint }: { query: string; onHint?: (label: string) => void }) {
  const flags = useFeatures();
  const text = query.trim();
  const houses = flags.qhCatalogs ? [...THOROUGHBRED_HOUSES, ...QUARTER_HORSE_HOUSES] : THOROUGHBRED_HOUSES;
  const [hints, setHints] = useState<NameHint[]>([]);
  const [adding, setAdding] = useState(false);
  const [breed, setBreed] = useState("");
  const [sire, setSire] = useState("");
  const [dam, setDam] = useState("");
  const [busy, setBusy] = useState(false);
  const [savedId, setSavedId] = useState("");
  const [error, setError] = useState("");
  const [alertOn, setAlertOn] = useState(true);
  const [alerted, setAlerted] = useState(false);
  const [toast, setToast] = useState("");
  const lookup = usePublicHorseLookup({
    enabled: adding && !savedId,
    name: text,
    hints: () => ({ breed, sire, dam }),
    slots: [
      {
        id: "breed",
        label: "Breed",
        blank: () => !breed.trim(),
        read: () => breed,
        write: setBreed,
        pick: (profile) => profile.fields.breed || "",
      },
      {
        id: "sire",
        label: "Sire",
        blank: () => !sire.trim(),
        read: () => sire,
        write: setSire,
        pick: (profile) => profile.fields.sire || "",
      },
      {
        id: "dam",
        label: "Dam",
        blank: () => !dam.trim(),
        read: () => dam,
        write: setDam,
        pick: (profile) => profile.fields.dam || "",
      },
    ],
  });

  useEffect(() => {
    setAdding(false);
    setBreed("");
    setSire("");
    setDam("");
    setBusy(false);
    setSavedId("");
    setError("");
    setAlerted(false);
    setToast("");
    const controller = new AbortController();
    setHints([]);
    didYouMean(text, controller.signal).then((rows) => {
      if (!controller.signal.aborted) setHints(rows);
    }).catch(() => undefined);
    return () => controller.abort();
  }, [text]);

  async function save() {
    if (busy || !breed) return;
    setBusy(true);
    setError("");
    const input: HorseInput = {
      name: text,
      breed,
      sex: "",
      foaledYear: null,
      color: "",
      sire: sire.trim(),
      dam: dam.trim(),
      status: "racing",
      trainer: "",
      location: "",
      description: "Added from search. Not verified yet.",
      visibility: "inherit",
    };
    try {
      const created = await community.createHorse(input);
      setSavedId(created.horse.id);
      setAdding(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "That horse could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function alertMe() {
    try {
      await api.post("/api/search/alerts", { q: text });
      setAlerted(true);
      setError("");
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 404) {
        setAlertOn(false);
        return;
      }
      if (reason instanceof ApiError && reason.status === 409) {
        setToast(reason.message || "You can watch up to 20 searches.");
        window.setTimeout(() => setToast(""), 5000);
        return;
      }
      setError(reason instanceof Error ? reason.message : "That alert could not be saved.");
    }
  }

  return (
    <section className="sm-miss" aria-label="Not found yet">
      <h3>Not found yet</h3>
      <p className="sm-lead">Nothing on Stayblz is named “{text}”.</p>
      {savedId ? (
        <p className="sm-saved" role="status">
          Saved. <Link to={`/community/horses/${savedId}`}>{text}</Link> is on Stayblz, not verified yet.
        </p>
      ) : adding ? (
        <div className="sm-form">
          <div className="pf-name-row">
            <p className="sm-name">{text}</p>
            <FindHorseButton disabled={lookup.busy || text.length < 3} onClick={() => void lookup.run(true)} />
          </div>
          <PublicLookupNotice busy={lookup.busy} note={lookup.note} found={lookup.found} onUndo={lookup.undo} />
          <div className="sm-chips" role="group" aria-label="Breed">
            {BREEDS.map((item) => (
              <button key={item.id} type="button" className="sm-chip" aria-pressed={breed === item.id} onClick={() => setBreed(item.id)}>
                {breed === item.id ? "✓ " : ""}{item.label}
              </button>
            ))}
          </div>
          <label className="sm-field">
            Sire <span>Optional</span>
            <input value={sire} maxLength={80} onChange={(e) => setSire(e.target.value)} />
          </label>
          <label className="sm-field">
            Dam <span>Optional</span>
            <input value={dam} maxLength={80} onChange={(e) => setDam(e.target.value)} />
          </label>
          <button type="button" className="sm-primary" disabled={!breed || busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      ) : (
        <button type="button" className="sm-primary" onClick={() => setAdding(true)}>
          Add {text} to Stayblz
        </button>
      )}
      {alertOn && !alerted && (
        <button type="button" className="sm-secondary" onClick={() => void alertMe()}>
          Alert me when it's added
        </button>
      )}
      {alerted && <p className="sm-saved" role="status">We’ll alert you when {text} is added.</p>}
      {hints.length > 0 && (
        <div className="sm-mean">
          <p>Did you mean</p>
          <div className="sm-chips">
            {hints.map((hint) => (
              onHint ? (
                <button key={hint.label} type="button" className="sm-chip" onClick={() => onHint(hint.label)}>{hint.label}</button>
              ) : (
                <Link key={hint.label} className="sm-chip" to={hint.to}>{hint.label}</Link>
              )
            ))}
          </div>
        </div>
      )}
      <ul className="sm-tips">
        <li>Try sire and dam, e.g. Omaha Beach Blenheim Palace</li>
        <li>Search a hip: Hip 155 Fasig</li>
      </ul>
      {catalogScreensOn(flags) && (
        <div className="sm-mean">
          <p>Official catalogs</p>
          <div className="sm-chips">
            {houses.map((sale) => (
              <a key={sale.name} className="sm-chip" href={sale.href} target="_blank" rel="noreferrer">{sale.name}</a>
            ))}
          </div>
        </div>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      {toast && <p className="sm-toast" role="status">{toast}</p>}
    </section>
  );
}
