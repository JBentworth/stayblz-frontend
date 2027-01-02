import { useState } from "react";
import { PROFILE_KEYS, PROFILE_LABEL, showRaceDate, type ProfileKey, type PublicRaceRow, type PublicReferenceLink } from "./publicProfile";
import type { LookupFound } from "./usePublicHorseLookup";
import "./publicFacts.css";

const COVERED: Record<string, ProfileKey[]> = {
  breed: ["breed"],
  sex: ["sex"],
  gender: ["sex"],
  color: ["color"],
  foaledYear: ["foalingYear"],
  foalingYear: ["foalingYear"],
  age: ["foalingYear"],
  stateBred: ["foaledIn"],
  foaledIn: ["foaledIn"],
  sire: ["sire"],
  dam: ["dam"],
  damSire: ["damSire"],
  trainer: ["trainer"],
  owner: ["owner"],
  ownerName: ["owner"],
  location: ["location"],
  registrationNumber: ["registrationNumber"],
  description: [],
};

export function PublicLookupNotice({
  busy,
  note,
  found,
  onUndo,
}: {
  busy: boolean;
  note: string;
  found: LookupFound | null;
  onUndo: () => void;
}) {
  return (
    <div className="pf-lookup">
      {busy ? <p className="pf-note" role="status">Looking up public records…</p> : null}
      {note && !busy ? <p className="pf-note" role="status">{note}</p> : null}
      {found ? <PublicProfileCard found={found} onUndo={onUndo} /> : null}
    </div>
  );
}

export function FindHorseButton({
  disabled,
  onClick,
}: {
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className="pf-find" disabled={disabled} onClick={onClick}>
      Find &amp; fill horse info
    </button>
  );
}

function PublicProfileCard({ found, onUndo }: { found: LookupFound; onUndo: () => void }) {
  const covered = new Set<string>(["description"]);
  for (const row of found.filled) {
    covered.add(row.id);
    for (const key of COVERED[row.id] ?? []) covered.add(key);
  }
  if (found.filled.some((row) => row.id === "description")) covered.add("bio");
  const extras = PROFILE_KEYS.filter((key) => found.profile.fields[key] && !covered.has(key));
  return (
    <section className="pf-found gx-glass" aria-label="Public profile found">
      <p className="pf-micro">Public profile</p>
      <h3>Public profile found</h3>
      {found.profile.horseName ? <p className="pf-match">{found.profile.horseName}</p> : null}
      {found.filled.length ? (
        <ul className="pf-filled">
          {found.filled.map((row) => (
            <li key={row.id}>
              <span className="pf-micro">{row.label}</span>
              <strong>{row.value}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p className="pf-note">Those details are already in the form.</p>
      )}
      {extras.length || (found.profile.suggestedBio && !covered.has("bio")) ? (
        <div className="pf-extra">
          <p className="pf-micro">Also on the public record</p>
          <ul className="pf-filled">
            {extras.map((key) => (
              <li key={key}>
                <span className="pf-micro">{PROFILE_LABEL[key]}</span>
                <strong>{found.profile.fields[key]}</strong>
              </li>
            ))}
            {found.profile.suggestedBio && !covered.has("bio") ? (
              <li>
                <span className="pf-micro">About</span>
                <strong>{found.profile.suggestedBio}</strong>
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
      <SourcePills sources={found.profile.sources} />
      <RaceHistoryPreview rows={found.profile.raceHistory} />
      <ReferenceLinks links={found.profile.referenceLinks} />
      <button type="button" className="pf-find" onClick={onUndo}>Undo auto-fill</button>
    </section>
  );
}

export function SourcePills({ sources }: { sources: string[] }) {
  if (!sources.length) return null;
  return (
    <div className="pf-sources" aria-label="Sources">
      {sources.map((source) => (
        <span key={source} className="pf-pill">{source}</span>
      ))}
    </div>
  );
}

export function RaceHistoryPreview({ rows }: { rows: PublicRaceRow[] }) {
  const [open, setOpen] = useState(false);
  if (!rows.length) return null;
  return (
    <div className="pf-history">
      <button type="button" className="pf-find" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        Race history
        <span className="pf-count">{rows.length}</span>
      </button>
      {open ? (
        <ul className="pf-races">
          {rows.map((row) => (
            <li key={`${row.date}|${row.track}|${row.race}|${row.finish}`}>
              <span className="pf-micro">{row.date ? showRaceDate(row.date) : "Date not on file"}</span>
              <strong>{[row.track, row.race].filter(Boolean).join(" · ") || "Race"}</strong>
              <span className="pf-nums">
                {[row.finish ? `Finish ${row.finish}` : "", row.speedFigure ? `Speed ${row.speedFigure}` : ""].filter(Boolean).join(" · ")}
              </span>
              {row.chartUrl ? (
                <a className="pf-link" href={row.chartUrl} target="_blank" rel="noopener noreferrer">Chart</a>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function ReferenceLinks({ links }: { links: PublicReferenceLink[] }) {
  if (!links.length) return null;
  return (
    <div className="pf-links">
      <p className="pf-micro">Reference links</p>
      <div className="pf-sources">
        {links.map((link) => (
          <a key={link.url} className="pf-link" href={link.url} target="_blank" rel="noopener noreferrer">{link.label}</a>
        ))}
      </div>
    </div>
  );
}
