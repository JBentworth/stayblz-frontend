import { useEffect, useState } from "react";
import { community } from "../components/community/api";
import { formFav } from "../components/stayblz-data/formfavApi";

export type HorsePick = {
  horseName: string;
  horseKey: string;
  code: string;
};

export default function HorseSearchField({
  value,
  onChange,
  onPick,
}: {
  value: string;
  onChange: (value: string) => void;
  onPick: (pick: HorsePick) => void;
}) {
  const [hits, setHits] = useState<HorsePick[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const text = value.trim();
    if (text.length < 2) {
      setHits([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void Promise.all([
        community.search(text, controller.signal).catch(() => ({ horses: [] as { id: string; name: string; breed: string }[] })),
        formFav.horses({ offset: 0, limit: 6, q: text, codes: ["gallops", "harness"], countries: ["us", "ca"] }, controller.signal).catch(() => ({ records: [] })),
      ]).then(([communityHits, raceHits]) => {
        if (controller.signal.aborted) return;
        const next: HorsePick[] = [];
        const seen = new Set<string>();
        for (const horse of communityHits.horses ?? []) {
          const key = horse.id;
          if (seen.has(key)) continue;
          seen.add(key);
          next.push({ horseName: horse.name, horseKey: horse.id, code: "gallops" });
        }
        for (const horse of raceHits.records ?? []) {
          const key = `${horse.code}|${horse.name.trim().toLowerCase()}`;
          if (seen.has(key) || seen.has(horse.name.toLowerCase())) continue;
          seen.add(key);
          seen.add(horse.name.toLowerCase());
          next.push({ horseName: horse.name, horseKey: key, code: horse.code });
        }
        setHits(next.slice(0, 8));
        setOpen(true);
      });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [value]);

  return (
    <label>
      Horse name
      <input
        type="search"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="Search Stayblz horses"
        autoComplete="off"
      />
      {open && hits.length ? (
        <ul className="wg-suggest" role="listbox" aria-label="Horse matches">
          {hits.map((hit) => (
            <li key={hit.horseKey}>
              <button
                type="button"
                onClick={() => {
                  onPick(hit);
                  setOpen(false);
                }}
              >
                {hit.horseName}
                <small>{hit.code === "harness" ? "Harness" : "Racehorse"}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </label>
  );
}
