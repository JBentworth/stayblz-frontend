import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../../api";
import StayblzBriefLoader from "../../ai/StayblzBriefLoader";
import { useBarnInventory } from "../../barnInventory";
import { useFeatureGate } from "../../features/flags";
import { useReproApi } from "../../reproduction/api";
import { expectedFoalingFrom, formatDay } from "../../reproduction/dates";
import { useWorkspace } from "../../workspace";
import { catalogSourceCompany, formatCatalogSaleName, fullConsignor } from "./catalogDisplay";
import type { StayblzBuiltPage } from "./saleCatalog";

function asOfSource(value: string | undefined) {
  const year = /^(\d{4})/.exec(value ?? "")?.[1];
  return year ? `as of ${year} source` : "";
}

function profileHref(value: string | undefined) {
  const path = (value ?? "").trim();
  return path.startsWith("/") ? path : "";
}

function profileName(value: string | undefined) {
  const text = (value ?? "").trim();
  return text.startsWith("/") ? "" : text;
}

function showDay(value: string) {
  return formatDay(value) || value;
}

export function StayblzCatalogFacts({ built }: { built: StayblzBuiltPage }) {
  const sale = built.sales[0];
  const hip = sale?.hip || built.breedingStatus?.hip || "";
  const company = catalogSourceCompany(built);
  const official = built.breedingStatus?.officialUrl || built.officialCatalogUrl || sale?.sourceUrl || built.header.source?.sourceUrl || built.sections.find((section) => section.source?.sourceUrl)?.source.sourceUrl || "";
  const sire = built.bracket.find((row) => row.role === "sire")?.name || built.header.sire || profileName(built.profiles?.sire);
  const dam = built.bracket.find((row) => row.role === "dam")?.name || built.header.dam || profileName(built.profiles?.dam);
  const sireHref = profileHref(built.profiles?.sire);
  const damHref = profileHref(built.profiles?.dam);
  const consignor = sale?.consignor ? fullConsignor(sale.consignor, built) : "";
  const facts = [
    hip ? ["Hip", hip] : null,
    sale?.sale ? ["Sale", formatCatalogSaleName(sale.sale)] : null,
    [built.header.color, built.header.sex].filter(Boolean).join(" ") ? ["Horse", [built.header.color, built.header.sex].filter(Boolean).join(" ")] : null,
    built.header.foaled ? ["Foaled", built.header.foaled] : null,
    sire ? ["Sire", sire] : null,
    dam ? ["Dam", dam] : null,
    consignor ? ["Consignor", consignor] : null,
    sale?.price ? ["Sale price", sale.price] : null,
    sale?.buyer ? ["Buyer", sale.buyer] : null,
  ].filter((row): row is [string, string] => !!row);

  if (built.status === "blocked") {
    return (
      <article className="sc-facts gx-glass" data-status="blocked">
        <p className="sc-kicker">Sale catalog</p>
        <h1>{built.title || "Catalog page"}</h1>
        <h2>This page can't be shown accurately</h2>
        <p>{(built.note || "The official catalog is the place to read this horse.").replace(/\s*\b\d{4}-\d{2}-\d{2}T[0-9:.Z+-]*/g, " ").replace(/\s+/g, " ").trim()}</p>
        {(built.official ?? []).map((link) => (
          <p key={link.url}><a className="sc-hit" href={link.url} target="_blank" rel="noreferrer">{[link.sale, link.hip ? `Hip ${link.hip}` : ""].filter(Boolean).join(" · ") || "Official catalog"}</a></p>
        ))}
        <SourceCredit company={company} hip={hip} official={official} sale={sale?.sale || ""} />
      </article>
    );
  }

  return (
    <article className="sc-facts" data-status={built.status || "ok"}>
      <section className="gx-glass">
        <p className="sc-kicker">Sale catalog</p>
        <h1>{built.header.name || built.title}</h1>
        <dl className="sc-fact-list">
          {facts.map(([label, value]) => {
            const href = label === "Sire" ? sireHref : label === "Dam" ? damHref : "";
            return (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{href ? <Link to={href}>{value}</Link> : value}</dd>
              </div>
            );
          })}
        </dl>
        {built.note ? <p className="sc-fact-note">{built.note.replace(/\s*\b\d{4}-\d{2}-\d{2}T[0-9:.Z+-]*/g, " ").replace(/\s+/g, " ").trim()}</p> : null}
        {built.sales.slice(1).map((row) => (
          <p key={`${row.sale}-${row.hip}`} className="sc-fact-note">{[formatCatalogSaleName(row.sale), row.hip ? `Hip ${row.hip}` : "", row.price, row.buyer].filter(Boolean).join(" · ")}</p>
        ))}
      </section>

      <BreedingStatus built={built} />

      {built.sections.map((section) => {
        const text = section.text.trim() || (section.lines ?? []).map((line) => line.text).filter(Boolean).join(" ") || (section.missing || "").trim();
        if (!text) return null;
        return (
          <section key={section.id} className="gx-glass sc-fact-section">
            <h2>{section.label}</h2>
            {section.asOfLabel || asOfSource(section.source?.fetchedAt) ? <p className="sc-fact-note">{section.asOfLabel || asOfSource(section.source?.fetchedAt)}</p> : null}
            <p>{text}</p>
          </section>
        );
      })}

      <SourceCredit company={company} hip={hip} official={official} sale={sale?.sale || ""} />
    </article>
  );
}

function BreedingStatus({ built }: { built: StayblzBuiltPage }) {
  const { flags } = useFeatureGate();
  const breeding = built.breedingStatus;
  if (!flags.catalogBreedingStatus || !breeding) return null;
  const headline = breeding.pregnancyStatus === "Pregnant" && breeding.coveringSire
    ? `In foal to ${breeding.coveringSire}`
    : breeding.pregnancyStatus || (breeding.coveringSire ? `Covering sire ${breeding.coveringSire}` : "Breeding status");
  return (
    <section className="gx-glass sc-breeding" aria-labelledby="sc-breeding-title">
      <p className="sc-kicker">Breeding status</p>
      <h2 id="sc-breeding-title">{headline}</h2>
      <dl className="sc-fact-list">
        {breeding.coveringSire ? <div><dt>Covering sire</dt><dd>{breeding.coveringSire}</dd></div> : null}
        {breeding.lastCoverDate ? <div><dt>Last cover</dt><dd>{showDay(breeding.lastCoverDate)}</dd></div> : null}
        {breeding.pregnancyStatus ? <div><dt>Status</dt><dd>{breeding.pregnancyStatus}</dd></div> : null}
        {breeding.estimatedDueDate ? (
          <div>
            <dt>Estimated due date</dt>
            <dd>
              {showDay(breeding.estimatedDueDate)}
              <span className="sc-fact-note"> Estimate: last cover plus 340 days.</span>
            </dd>
          </div>
        ) : null}
        {breeding.estimatedDueWindowStart && breeding.estimatedDueWindowEnd ? (
          <div>
            <dt>Typical window</dt>
            <dd>{showDay(breeding.estimatedDueWindowStart)} – {showDay(breeding.estimatedDueWindowEnd)}</dd>
          </div>
        ) : null}
      </dl>
      {breeding.produce.length || breeding.produceNotes.length ? (
        <div className="sc-produce">
          <h3>Produce record</h3>
          <ul>
            {breeding.produce.map((row) => (
              <li key={`${row.year}-${row.sire}-${row.status}`}>{[row.year, row.sex, row.sire, row.status].filter(Boolean).join(" · ")}</li>
            ))}
            {breeding.produceNotes.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </div>
      ) : null}
      <p className="sc-fact-note">
        Source: {breeding.source || catalogSourceCompany(built) || "Sale catalog"}
        {breeding.asOf ? ` · as of ${showDay(breeding.asOf)}` : ""}
        {breeding.officialUrl ? <> · <a className="sc-hit" href={breeding.officialUrl} target="_blank" rel="noreferrer">Official catalog</a></> : null}
      </p>
      <AddToFoalingList built={built} />
    </section>
  );
}

function AddToFoalingList({ built }: { built: StayblzBuiltPage }) {
  const breeding = built.breedingStatus;
  const { active } = useWorkspace();
  const barn = useBarnInventory();
  const apiRepro = useReproApi(active?.id || "");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "already" | "error">("idle");
  const [message, setMessage] = useState("");
  const name = (built.header.name || built.title || "").trim().toLowerCase();
  const sire = (built.bracket.find((row) => row.role === "sire")?.name || built.profiles?.sire || "").trim().toLowerCase();
  const dam = (built.bracket.find((row) => row.role === "dam")?.name || built.profiles?.dam || "").trim().toLowerCase();
  const horse = (barn.items ?? []).find((item) => {
    if (item.horseName.trim().toLowerCase() !== name) return false;
    if (sire && item.sire && item.sire.trim().toLowerCase() !== sire) return false;
    if (dam && item.dam && item.dam.trim().toLowerCase() !== dam) return false;
    return item.ownership !== "client";
  });

  useEffect(() => {
    if (!horse || !active?.id) return;
    const controller = new AbortController();
    void apiRepro.pregnancies(undefined, controller.signal).then((body) => {
      const open = (body.pregnancies ?? []).some((preg) => preg.carryingHorseId === horse.id && (preg.status === "in_foal" || preg.status === "foal_watch"));
      if (open) setState("already");
    }).catch(() => undefined);
    return () => controller.abort();
  }, [horse?.id, active?.id]);

  if (!breeding?.lastCoverDate || !horse || !active?.id) return null;
  if (state === "already") return <p className="sc-fact-note">Already on the foaling list.</p>;
  if (state === "saved") return <p role="status">Added to the foaling list.</p>;

  return (
    <div className="sc-foaling-add">
      {state === "saving" ? <StayblzBriefLoader compact compactLabel="Adding to foaling list…" /> : null}
      <button
        type="button"
        className="sc-tap"
        disabled={state === "saving"}
        onClick={() => {
          void (async () => {
            setState("saving");
            setMessage("");
            try {
              const current = await apiRepro.pregnancies();
              const open = (current.pregnancies ?? []).some((preg) => preg.carryingHorseId === horse.id && (preg.status === "in_foal" || preg.status === "foal_watch"));
              if (open) {
                setState("already");
                return;
              }
              await apiRepro.enroll({ memberHorseId: horse.id }).catch(() => undefined);
              await apiRepro.createPregnancy({
                carryingHorseId: horse.id,
                conceptionDate: breeding.lastCoverDate,
                breedDates: [breeding.lastCoverDate],
                stallionName: breeding.coveringSire,
                expectedFoalingDate: breeding.estimatedDueDate || expectedFoalingFrom(breeding.lastCoverDate) || undefined,
                status: "in_foal",
              });
              setState("saved");
            } catch (error) {
              if (error instanceof ApiError && error.status === 409) {
                setState("already");
                return;
              }
              setState("error");
              setMessage(error instanceof Error ? error.message : "The foaling list could not be updated.");
            }
          })();
        }}
      >
        Add to foaling list
      </button>
      {state === "error" ? <p className="sc-notice" role="status">{message} <button type="button" className="sc-tap" onClick={() => setState("idle")}>Try again</button></p> : null}
      <p className="sc-fact-note">Breed date {showDay(breeding.lastCoverDate)} comes from the catalog's last cover date.</p>
      <p><Link to="/workspace/reproduction">Open reproduction</Link></p>
    </div>
  );
}

function SourceCredit({ company, hip, official, sale }: { company: string; hip: string; official: string; sale: string }) {
  return (
    <p className="sc-source-credit">
      {company ? <>Source: {company}{hip ? `, Hip ${hip}` : ""}{sale ? ` · ${formatCatalogSaleName(sale)}` : ""}</> : <>Source: sale catalog{hip ? `, Hip ${hip}` : ""}{sale ? ` · ${formatCatalogSaleName(sale)}` : ""}</>}
      {official ? <> · <a className="sc-hit" href={official} target="_blank" rel="noreferrer">Official catalog</a></> : null}
    </p>
  );
}
