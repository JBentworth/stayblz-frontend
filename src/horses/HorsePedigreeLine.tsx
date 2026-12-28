import { Link } from "react-router-dom";
import { formatHorsePedigree, readHorsePedigree } from "./horsePedigree";
import type { PedigreeHrefs } from "../share/pedigreeLinks";
import "./horse-pedigree.css";

function Parent({ name, href, label }: { name: string; href?: string; label: string }) {
  if (!href) return <>{name}</>;
  return (
    <Link className="horse-pedigree-link" to={href} aria-label={`${label}: ${name}`} title={`Open ${name}`}>
      {name}
    </Link>
  );
}

/** A Sire / Dam / Dam sire value in a facts grid: a link when there is a page to open, plain text otherwise. */
export function PedigreeFactValue({ value, href, label }: { value: string; href?: string; label: string }) {
  if (!href || !value || value === "Not on file" || value === "—") return <>{value}</>;
  return (
    <Link className="horse-pedigree-link" to={href} aria-label={`${label}: ${value}`} title={`Open ${value}`}>
      {value}
    </Link>
  );
}

/** Muted `Sire x Dam (Dam Sire)` line for the space directly under a horse name. */
export default function HorsePedigreeLine({
  horse,
  className,
  wrap = false,
  links,
}: {
  horse: unknown;
  className?: string;
  wrap?: boolean;
  /** When given, each parent with an href becomes a link to its stallion or horse page. */
  links?: PedigreeHrefs | null;
}) {
  const line = formatHorsePedigree(horse);
  if (!line) return null;
  const classes = ["horse-pedigree-line", wrap ? "is-wrap" : "", links ? "has-links" : "", className ?? ""].filter(Boolean).join(" ");
  if (!links || !(links.sire || links.dam || links.damSire)) {
    return (
      <span className={classes} title={line}>
        {line}
      </span>
    );
  }
  const { sire, dam, damSire } = readHorsePedigree(horse);
  return (
    <span className={classes} title={line}>
      {!sire && dam ? "out of " : null}
      {sire ? <Parent name={sire} href={links.sire} label="Sire" /> : null}
      {sire && dam ? " x " : null}
      {dam ? <Parent name={dam} href={links.dam} label="Dam" /> : null}
      {damSire ? (
        <>
          {sire || dam ? " (" : "("}
          <Parent name={damSire} href={links.damSire} label="Dam's sire" />
          {")"}
        </>
      ) : null}
    </span>
  );
}
