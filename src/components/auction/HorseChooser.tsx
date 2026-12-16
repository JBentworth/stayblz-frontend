import { Link } from "react-router-dom";
import { catalogChoicePath, type CatalogChoice } from "./saleCatalog";

/** The step after a name matches more than one horse. Each card names the breed. */
export default function HorseChooser({ name, choices, from }: { name: string; choices: CatalogChoice[]; from: string }) {
  return (
    <section className="sc-choose" aria-labelledby="sc-choose-title">
      <header className="sc-home-head">
        <h1 id="sc-choose-title">Pick the right horse</h1>
        <p>{name ? `${name} matches more than one horse.` : "More than one horse matches."} Open the catalog page for the horse you mean.</p>
      </header>
      <ul className="sc-choose-list">
        {choices.map((choice) => {
          const parents = [choice.sire, choice.dam].filter(Boolean).join(" × ");
          const breed = choice.breed === "QH" ? "Quarter Horse" : "Thoroughbred";
          return (
            <li key={`${choice.hipId}:${choice.name}:${choice.foalYear}:${choice.sire}`}>
              <article className="sc-choose-card gx-glass">
                <h2>{choice.name}</h2>
                {parents ? <p>{parents}</p> : null}
                {choice.foalYear ? <p>Foaled {choice.foalYear}</p> : null}
                <p className="sc-choose-breed">{breed}</p>
                <Link className="sc-tap" to={catalogChoicePath(choice, from)}>Open catalog page</Link>
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
