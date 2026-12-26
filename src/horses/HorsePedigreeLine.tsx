import { formatHorsePedigree } from "./horsePedigree";
import "./horse-pedigree.css";

/** Muted `Sire x Dam (Dam Sire)` line for the space directly under a horse name. */
export default function HorsePedigreeLine({
  horse,
  className,
  wrap = false,
}: {
  horse: unknown;
  className?: string;
  wrap?: boolean;
}) {
  const line = formatHorsePedigree(horse);
  if (!line) return null;
  const classes = ["horse-pedigree-line", wrap ? "is-wrap" : "", className ?? ""].filter(Boolean).join(" ");
  return (
    <span className={classes} title={line}>
      {line}
    </span>
  );
}
