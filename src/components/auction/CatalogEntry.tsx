import { Link } from "react-router-dom";
import { catalogScreensOn, useFeatures } from "../../features/flags";

export type CatalogHorseRef = { name: string; sire?: string; dam?: string; year?: string | number | null; horseId?: string };

/** Same address from every place a catalog page can open. `from` is where Back returns. */
export function catalogBuiltPath(horse: CatalogHorseRef, from: string): string {
  const query = new URLSearchParams();
  query.set("name", horse.name);
  if (horse.sire) query.set("sire", horse.sire);
  if (horse.dam) query.set("dam", horse.dam);
  if (horse.year != null && String(horse.year)) query.set("year", String(horse.year));
  if (horse.horseId) query.set("horseId", horse.horseId);
  if (from) query.set("from", from);
  return `/auction/catalog/built?${query}`;
}

/** Renders nothing when this horse has no Stayblz catalog page. */
export function CatalogEntry({
  show,
  horse,
  from,
  label = "Catalog page",
}: {
  show?: boolean;
  horse: CatalogHorseRef;
  from: string;
  label?: string;
}) {
  const flags = useFeatures();
  if (!show || !horse.name || !catalogScreensOn(flags)) return null;
  return <Link className="sc-catalog-entry" to={catalogBuiltPath(horse, from)}>{label}</Link>;
}
