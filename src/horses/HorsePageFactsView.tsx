import { StayblzLoading } from "../components/StartupLoader";
import { plainHorseWord, type HorsePageFacts, type PedigreeNode } from "./horsePageFacts";
import "./career-record.css";

function dash(value: string | null | undefined): string {
  return value && value.trim() ? value : "—";
}

export function HorseDetailsGrid({
  facts,
  fallback,
  filling,
  mine,
  onFill,
}: {
  facts: HorsePageFacts;
  fallback: Array<[string, string]>;
  filling: boolean;
  mine: boolean;
  onFill?: () => void;
}) {
  const identity = facts.identity;
  const rows: Array<[string, string]> = ([
    ["Colour", identity?.color || fallback.find(([k]) => k === "Colour")?.[1] || ""],
    ["Sex", plainHorseWord(identity?.sex) || fallback.find(([k]) => k === "Sex")?.[1] || ""],
    ["Foaled", identity?.foalDate || fallback.find(([k]) => k === "Age")?.[1] || ""],
    ["Breeder", identity?.breeder || ""],
    ["Bred in", identity?.bredIn || fallback.find(([k]) => k === "Foaling state")?.[1] || ""],
    ["Registry", identity?.registry || ""],
    ["Registration", identity?.registrationNumber || ""],
    ["Breed", fallback.find(([k]) => k === "Breed")?.[1] || ""],
    ["Sire", facts.pedigree?.sire || fallback.find(([k]) => k === "Sire")?.[1] || ""],
    ["Dam", facts.pedigree?.dam || fallback.find(([k]) => k === "Dam")?.[1] || ""],
    ["Dam sire", facts.pedigree?.damSire || fallback.find(([k]) => k === "Dam Sire")?.[1] || ""],
    ["Trainer", fallback.find(([k]) => k === "Trainer")?.[1] || ""],
    ["Location", fallback.find(([k]) => k === "Location")?.[1] || ""],
    ["In foal", facts.inFoalStatus || fallback.find(([k]) => k === "In foal to")?.[1] || ""],
  ] as Array<[string, string]>).filter(([label, value]) => label !== "In foal" || !!value);

  return (
    <section className="hc-block cm-card gx-glass" id="horse-details" aria-labelledby="hc-details-title">
      <div className="hc-block-head">
        <h2 id="hc-details-title">Details</h2>
      </div>
      {filling ? <StayblzLoading label="Filling this horse's details…" /> : null}
      <dl className="hc-details">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{dash(value)}</dd>
          </div>
        ))}
      </dl>
      {!filling && rows.every(([, value]) => !value) ? (
        <div className="hc-empty">
          <p>These details are not on this page yet.</p>
          {mine && onFill ? (
            <button type="button" className="cm-btn" onClick={onFill}>
              Fill from public info
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function TreeNode({ label, node }: { label: string; node: PedigreeNode | null }) {
  return (
    <div className="hc-tree-node">
      <small>{label}</small>
      <strong>{node?.name || "—"}</strong>
    </div>
  );
}

export function PedigreeChart({
  facts,
  filling,
  mine,
  onFill,
}: {
  facts: HorsePageFacts;
  filling: boolean;
  mine: boolean;
  onFill?: () => void;
}) {
  const tree = facts.pedigree?.tree ?? null;
  const sire = tree?.sire ?? (facts.pedigree?.sire ? { name: facts.pedigree.sire, sire: null, dam: null } : null);
  const dam = tree?.dam ?? (facts.pedigree?.dam ? { name: facts.pedigree.dam, sire: facts.pedigree.damSire ? { name: facts.pedigree.damSire, sire: null, dam: null } : null, dam: null } : null);
  const empty = !sire?.name && !dam?.name;

  return (
    <section className="hc-pedigree cm-card gx-glass" aria-labelledby="hc-pedigree-title">
      <div className="hc-block-head">
        <h2 id="hc-pedigree-title">Pedigree</h2>
      </div>
      {filling ? <StayblzLoading label="Filling pedigree…" /> : null}
      {empty && !filling ? (
        <div className="hc-empty">
          <p>Pedigree is not on this page yet.</p>
          {mine && onFill ? (
            <button type="button" className="cm-btn" onClick={onFill}>
              Fill from public info
            </button>
          ) : (
            <p className="hc-note">The owner can add the sire and dam.</p>
          )}
        </div>
      ) : (
        <div className="hc-tree">
          <div className="hc-tree-gen is-parents">
            <TreeNode label="Sire" node={sire} />
            <TreeNode label="Dam" node={dam} />
          </div>
          <div className="hc-tree-gen is-gp">
            <TreeNode label="Sire's sire" node={sire?.sire ?? null} />
            <TreeNode label="Sire's dam" node={sire?.dam ?? null} />
            <TreeNode label="Dam's sire" node={dam?.sire ?? (facts.pedigree?.damSire ? { name: facts.pedigree.damSire, sire: null, dam: null } : null)} />
            <TreeNode label="Dam's dam" node={dam?.dam ?? null} />
          </div>
          {(sire?.sire?.sire || sire?.sire?.dam || sire?.dam?.sire || sire?.dam?.dam || dam?.sire?.sire || dam?.sire?.dam || dam?.dam?.sire || dam?.dam?.dam) && (
            <div className="hc-tree-gen is-ggp">
              <TreeNode label="Sire's sire's sire" node={sire?.sire?.sire ?? null} />
              <TreeNode label="Sire's sire's dam" node={sire?.sire?.dam ?? null} />
              <TreeNode label="Sire's dam's sire" node={sire?.dam?.sire ?? null} />
              <TreeNode label="Sire's dam's dam" node={sire?.dam?.dam ?? null} />
              <TreeNode label="Dam's sire's sire" node={dam?.sire?.sire ?? null} />
              <TreeNode label="Dam's sire's dam" node={dam?.sire?.dam ?? null} />
              <TreeNode label="Dam's dam's sire" node={dam?.dam?.sire ?? null} />
              <TreeNode label="Dam's dam's dam" node={dam?.dam?.dam ?? null} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function ProduceRecord({
  facts,
  filling,
  mine,
  onFill,
}: {
  facts: HorsePageFacts;
  filling: boolean;
  mine: boolean;
  onFill?: () => void;
}) {
  return (
    <section className="hc-produce cm-card gx-glass" aria-labelledby="hc-produce-title">
      <div className="hc-block-head">
        <h2 id="hc-produce-title">Produce record</h2>
      </div>
      {filling ? <StayblzLoading label="Filling produce record…" /> : null}
      {facts.produce.length ? (
        <ul className="hc-list">
          {facts.produce.map((row) => (
            <li className="hc-produce-row" key={`${row.year ?? ""}-${row.name}`}>
              <strong>
                {row.name}
                {row.year ? ` · ${row.year}` : ""}
              </strong>
              <p className="hc-note">{[row.sex, row.sire ? `by ${row.sire}` : "", row.notes].filter(Boolean).join(" · ")}</p>
            </li>
          ))}
        </ul>
      ) : !filling ? (
        <div className="hc-empty">
          <p>No produce is listed for this mare yet.</p>
          {mine && onFill ? (
            <button type="button" className="cm-btn" onClick={onFill}>
              Fill from public info
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export function TrainerOwnerHistory({
  facts,
  filling,
  mine,
  onFill,
}: {
  facts: HorsePageFacts;
  filling: boolean;
  mine: boolean;
  onFill?: () => void;
}) {
  const empty = !facts.trainers.length && !facts.racingOwners.length;
  return (
    <section className="hc-history cm-card gx-glass" aria-labelledby="hc-history-people">
      <div className="hc-block-head">
        <h2 id="hc-history-people">Trainer and owner history</h2>
      </div>
      {filling ? <StayblzLoading label="Filling trainer and owner history…" /> : null}
      {facts.trainers.length ? (
        <>
          <p className="hc-kicker">Trainers</p>
          <ul className="hc-list">
            {facts.trainers.map((row) => (
              <li className="hc-person" key={`t-${row.name}-${row.from}`}>
                <strong>{row.name}</strong>
                <p className="hc-note">{[row.from, row.to].filter(Boolean).join(" – ") || "Dates not listed"}</p>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {facts.racingOwners.length ? (
        <>
          <p className="hc-kicker">Racing owners</p>
          <ul className="hc-list">
            {facts.racingOwners.map((row) => (
              <li className="hc-person" key={`o-${row.name}-${row.from}`}>
                <strong>{row.name}</strong>
                <p className="hc-note">{[row.from, row.to].filter(Boolean).join(" – ") || "Dates not listed"}</p>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {empty && !filling ? (
        <div className="hc-empty">
          <p>Trainer and owner history is not on this page yet.</p>
          {mine && onFill ? (
            <button type="button" className="cm-btn" onClick={onFill}>
              Fill from public info
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export function AboutSireFromFacts({ facts }: { facts: HorsePageFacts }) {
  const sire = facts.sire;
  if (!sire?.name) return null;
  return (
    <section className="cm-card gx-glass ch-sire" id="about-the-sire-facts" aria-labelledby="hc-sire-facts-title">
      <h2 id="hc-sire-facts-title">About the sire</h2>
      <p className="ch-sire-name">Sire: {sire.name}</p>
      <dl className="cm-facts">
        {sire.studFee ? (
          <div>
            <dt>Stud fee</dt>
            <dd>{sire.studFee}</dd>
          </div>
        ) : null}
        {sire.location ? (
          <div>
            <dt>Location</dt>
            <dd>{sire.location}</dd>
          </div>
        ) : null}
      </dl>
      {sire.notableOffspring.length ? (
        <ul className="hc-highlights">
          {sire.notableOffspring.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      ) : (
        <p className="hc-note">Notable offspring are not listed yet.</p>
      )}
      {sire.citations[0] ? (
        <a className="ch-sire-link" href={sire.citations[0].url} target="_blank" rel="noreferrer">
          {sire.citations[0].title}
        </a>
      ) : null}
    </section>
  );
}

