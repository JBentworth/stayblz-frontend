import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import StallionPricingDisclaimer from "../stallions/StallionPricingDisclaimer";
import { sireFacts, type SireLookupResult, type SireStallionMatch } from "./sireStallion";
import { lookupSireStallion } from "./sireStallionLookup";
import type { HorseSireFacts } from "../../horses/horsePageFacts";
import { horseCareerSummaryOn } from "../../features/flags";
import "./about-the-sire.css";

/** Compact stallion facts under the horse-page Details card. Missing listings stay labelled, never invented. */
export default function AboutTheSire({
  sireName,
  breed = "",
  facts,
}: {
  sireName: string;
  breed?: string;
  facts?: HorseSireFacts | null;
}) {
  const name = sireName.replace(/\s+/g, " ").trim();
  const [state, setState] = useState<{ loading: boolean; error: string; result: SireLookupResult | null }>({
    loading: !!name,
    error: "",
    result: null,
  });

  useEffect(() => {
    if (!name) {
      setState({ loading: false, error: "", result: null });
      return;
    }
    const controller = new AbortController();
    setState({ loading: true, error: "", result: null });
    lookupSireStallion(name, { breed, signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setState({ loading: false, error: "", result });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setState({
          loading: false,
          error: error instanceof Error ? error.message : "Stallion details could not be loaded.",
          result: null,
        });
      });
    return () => controller.abort();
  }, [name, breed]);

  if (!name) return null;

  return (
    <section className="cm-card gx-glass ch-sire" id="about-the-sire" aria-labelledby="ch-sire-title">
      <h2 id="ch-sire-title">About the sire</h2>
      {state.loading ? <p className="cm-muted" role="status">Looking up {name} in Stayblz Stallions…</p> : null}
      {state.error ? <p className="cm-muted">{state.error} The sire name on this page is still {name}.</p> : null}
      {!state.loading && !state.error && state.result ? <SireBody name={name} result={state.result} facts={facts} /> : null}
    </section>
  );
}

function SireBody({ name, result, facts }: { name: string; result: SireLookupResult; facts?: HorseSireFacts | null }) {
  if (result.matches.length > 1 && !result.stallion) {
    return (
      <div className="ch-sire-body">
        <p>
          More than one published stallion is listed as {name}. Open the matching Stallions page.
        </p>
        <ul className="ch-sire-matches">
          {result.matches.map((stallion) => (
            <li key={stallion.id}>
              <Link to={`/stallions/${stallion.id}`}>{stallion.name}</Link>
              {stallion.breed ? <small>{stallion.breed.replace(/_/g, " ")}</small> : null}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (!result.stallion) {
    return (
      <div className="ch-sire-body">
        {horseCareerSummaryOn() ? (
          <>
            <p className="ch-sire-name">Sire: {name}</p>
            {facts?.studFee ? <p>Stud fee {facts.studFee}</p> : null}
            {facts?.location ? <p className="cm-muted">{facts.location}</p> : null}
            {facts?.notableOffspring?.length ? (
              <ul className="ch-sire-matches">
                {facts.notableOffspring.map((foal) => (
                  <li key={foal}>{foal}</li>
                ))}
              </ul>
            ) : null}
          </>
        ) : (
          <>
            <p className="ch-sire-name">{name}</p>
            <p className="cm-muted">{name} is not listed in Stayblz Stallions yet. His sire, dam, dam sire, race record, earnings, and stud fee are not on file here.</p>
          </>
        )}
      </div>
    );
  }

  return <ListedSire stallion={result.stallion} />;
}

function ListedSire({ stallion }: { stallion: SireStallionMatch }) {
  const facts = sireFacts(stallion);
  return (
    <div className="ch-sire-body">
      <p className="ch-sire-name">{stallion.name}</p>
      <dl className="cm-facts">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>
      <StallionPricingDisclaimer />
      <Link className="ch-sire-link" to={`/stallions/${stallion.id}`}>
        Open {stallion.name} in Stallions
      </Link>
    </div>
  );
}
