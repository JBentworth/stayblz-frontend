import type { ReactNode } from "react";
import { breedLabel, catalogBreed, isMare, mediaLinkText, pedigreeSlots, produceTable, resultPhrase, resultTone, sexLabel, showDate, textOf } from "./format";
import type { HipDetail, HipMedia } from "./types";

export function BreedBadge({ breed, className = "" }: { breed: unknown; className?: string }) {
  const known = catalogBreed(breed);
  const tone = known === "thoroughbred" ? "tb" : known === "quarter_horse" ? "qh" : "unknown";
  return (
    <span className={`auc-breed auc-breed-${tone} ${className}`.trim()}>
      {breedLabel(known)}
    </span>
  );
}

export function ResultBadge({ status, price, currency, buyer }: { status?: unknown; price?: unknown; currency?: unknown; buyer?: unknown }) {
  const phrase = resultPhrase(status, price, currency, buyer);
  const tone = resultTone(status);
  if (!phrase) return <span className="auc-result is-none">No result recorded</span>;
  return <span className={`auc-result is-${tone}`}>{phrase}</span>;
}

export function ExampleNote({ children }: { children: ReactNode }) {
  return (
    <p className="auc-example" role="note">
      {children}
    </p>
  );
}

export function PedigreeTree({ hip }: { hip: HipDetail }) {
  const slots = pedigreeSlots(hip);
  return (
    <div className="auc-tree" role="group" aria-label="Three-generation pedigree">
      {slots.map((slot) => (
        <article key={slot.key} className={`auc-node is-${slot.key}${slot.empty ? " is-empty" : ""}`} data-gen={slot.gen}>
          <span className="auc-role">{slot.role}</span>
          <strong>{slot.name}</strong>
        </article>
      ))}
    </div>
  );
}

export function MediaLinks({ media }: { media: HipMedia[] }) {
  if (!media.length) return null;
  return (
    <ul className="auc-media">
      {media.map((item) => (
        <li key={item.url}>
          <a href={item.url} target="_blank" rel="noreferrer">
            {mediaLinkText(item)}
          </a>
          {item.credit ? <small>Credit: {item.credit}</small> : null}
        </li>
      ))}
    </ul>
  );
}

const FACTS: { label: string; value: (hip: HipDetail) => string }[] = [
  { label: "Sex", value: (hip) => sexLabel(hip.sex) },
  { label: "Color", value: (hip) => textOf(hip.color) },
  { label: "Foaling date", value: (hip) => showDate(hip.foaling_date) },
  { label: "State bred", value: (hip) => textOf(hip.state_bred) },
  { label: "Registration", value: (hip) => textOf(hip.registration_number) },
];

export function HorseIdentity({ hip }: { hip: HipDetail }) {
  return (
    <dl className="auc-facts">
      {FACTS.map((fact) => {
        const value = fact.value(hip);
        return (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>{value || "Not recorded"}</dd>
          </div>
        );
      })}
    </dl>
  );
}

export function InFoal({ hip }: { hip: HipDetail }) {
  const show = isMare(hip.sex) || textOf(hip.in_foal_to) || textOf(hip.cover_date);
  if (!show) return null;
  return (
    <section className="auc-card gx-glass" aria-labelledby="auc-infoal">
      <h2 id="auc-infoal">In foal</h2>
      <dl className="auc-facts">
        <div>
          <dt>In foal to</dt>
          <dd>{textOf(hip.in_foal_to) || "Not recorded"}</dd>
        </div>
        <div>
          <dt>Cover date</dt>
          <dd>{showDate(hip.cover_date) || "Not recorded"}</dd>
        </div>
      </dl>
    </section>
  );
}

export function DamProduce({ hip }: { hip: HipDetail }) {
  const rows = hip.dam_produce ?? [];
  if (!rows.length) return null;
  const table = produceTable(rows);
  return (
    <section className="auc-card gx-glass" aria-labelledby="auc-produce">
      <h2 id="auc-produce">Dam's produce</h2>
      <div className="auc-table-wrap">
        <table className="auc-table">
          <caption className="auc-sr">Produce record for {textOf(hip.dam) || "the dam"}</caption>
          <thead>
            <tr>
              {table.columns.map((column) => (
                <th key={column.key} scope="col">{column.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((cells, index) => (
              <tr key={index}>
                {cells.map((cell, cellIndex) => (
                  <td key={table.columns[cellIndex].key}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function BlackType({ hip }: { hip: HipDetail }) {
  const lines = hip.family_black_type ?? [];
  if (!lines.length) return null;
  return (
    <section className="auc-card gx-glass" aria-labelledby="auc-family">
      <h2 id="auc-family">Family highlights</h2>
      <ul className="auc-family">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  );
}

export function CatalogFooter({ hip }: { hip: HipDetail }) {
  const house = textOf(hip.sale?.house) || "the sale company";
  return (
    <footer className="auc-foot">
      <p>Facts compiled from public auction records.</p>
      {hip.source_url ? (
        <p>
          <a href={hip.source_url} target="_blank" rel="noreferrer">View original on {house}</a>
        </p>
      ) : (
        <p>No original sale link was recorded.</p>
      )}
    </footer>
  );
}
