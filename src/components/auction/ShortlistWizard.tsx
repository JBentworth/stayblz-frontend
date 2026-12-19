import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../../api";
import { BUDGETS, INCENTIVES, PROFILES, SEXES, shortlistApi, type Pricing } from "./shortlistApi";

type SaleChoice = { id: string; name: string };

export function ShortlistWizard({
  sales,
  saleId,
  returnPath,
  stableId,
  starredHipIds = [],
  sexes: startingSexes = [],
  onClose,
  onCreated,
}: {
  sales: SaleChoice[];
  saleId?: string;
  returnPath: string;
  stableId?: string;
  starredHipIds?: string[];
  sexes?: string[];
  onClose: () => void;
  onCreated: (id: string, note: string) => void;
}) {
  const [pricing, setPricing] = useState<Pricing | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [chosenSale, setChosenSale] = useState(saleId || sales[0]?.id || "");
  const [profile, setProfile] = useState<(typeof PROFILES)[number]["id"]>("tb_racing");
  const [budget, setBudget] = useState<(typeof BUDGETS)[number]["id"]>("under_15");
  const [customMin, setCustomMin] = useState("");
  const [customMax, setCustomMax] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [sexes, setSexes] = useState<string[]>(startingSexes);
  const [ageMin, setAgeMin] = useState("");
  const [ageMax, setAgeMax] = useState("");
  const [approved, setApproved] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    shortlistApi.pricing(stableId).then(setPricing).catch((reason) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Pricing didn't load.");
    });
    return () => controller.abort();
  }, [stableId]);

  const price = pricing?.priceDisplay || "$49 per sale workbook";
  const charge = price.replace(/ per sale workbook$/i, "");
  const setup = `/billing/methods?returnTo=${encodeURIComponent(returnPath)}`;
  const needsMethod = pricing != null && !pricing.hasPaymentMethod;

  function toggle(list: string[], value: string, set: (next: string[]) => void) {
    set(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  }

  async function create() {
    if (!chosenSale || !approved || needsMethod || busy) return;
    setBusy(true);
    setError("");
    const body: Record<string, unknown> = {
      approvedPricing: true,
      buyerProfile: profile,
      budgetBand: budget === "custom" ? undefined : budget,
      incentiveFilters: tags,
      ageSexFilters: {
        sexes: sexes.map((sex) => sex.toLowerCase()),
        ageMin: ageMin === "" ? null : Number(ageMin),
        ageMax: ageMax === "" ? null : Number(ageMax),
      },
    };
    if (budget === "custom") {
      body.budgetMinCents = customMin === "" ? null : Math.round(Number(customMin) * 100);
      body.budgetMaxCents = customMax === "" ? null : Math.round(Number(customMax) * 100);
    }
    try {
      const made = await shortlistApi.create(chosenSale, body, stableId);
      const already = new Set((made.items ?? []).map((item) => item.hipId).filter((id): id is string => !!id));
      for (const hipId of starredHipIds) {
        if (already.has(hipId)) continue;
        try {
          await shortlistApi.addItem(made.workbook.id, { hipId }, stableId);
        } catch {
          /* The workbook is saved. A starred hip can be added from the workbook. */
        }
      }
      onCreated(made.workbook.id, made.catalogNote);
    } catch (reason) {
      const code = reason instanceof ApiError ? reason.code : "";
      if (code === "PAYMENT_METHOD_REQUIRED") setError("Add a card or US bank account before creating this workbook.");
      else setError(reason instanceof Error ? reason.message : "The workbook didn't save.");
      setBusy(false);
    }
  }

  return (
    <div className="sl-backdrop" onMouseDown={onClose}>
      <div className="sl-dialog gx-glass" role="dialog" aria-modal="true" aria-labelledby="sl-wizard-title" onMouseDown={(event) => event.stopPropagation()}>
        <header className="sl-dialog-head">
          <p className="sl-kicker">Stayblz pricing</p>
          <h2 id="sl-wizard-title">Sale-Day Shortlist</h2>
          <button type="button" className="btn btn-quiet sl-close" onClick={onClose}>Close</button>
        </header>
        <div className="sl-dialog-body">
        <section>
          <p className="sl-kicker">Sale</p>
          <div className="sl-pills" role="radiogroup" aria-label="Sale">
            {sales.map((sale) => (
              <button key={sale.id} type="button" role="radio" aria-checked={chosenSale === sale.id} className={chosenSale === sale.id ? "is-on" : undefined} onClick={() => setChosenSale(sale.id)}>
                {sale.name}
              </button>
            ))}
          </div>
        </section>
        <section>
          <p className="sl-kicker">Buyer profile</p>
          <div className="sl-pills" role="radiogroup" aria-label="Buyer profile">
            {PROFILES.map((item) => (
              <button key={item.id} type="button" role="radio" aria-checked={profile === item.id} className={profile === item.id ? "is-on" : undefined} onClick={() => setProfile(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
        </section>
        <section>
          <p className="sl-kicker">Budget band</p>
          <div className="sl-pills" role="radiogroup" aria-label="Budget">
            {BUDGETS.map((item) => (
              <button key={item.id} type="button" role="radio" aria-checked={budget === item.id} className={budget === item.id ? "is-on" : undefined} onClick={() => setBudget(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          {budget === "custom" && (
            <div className="sl-pair">
              <label>Minimum ($)<input inputMode="decimal" value={customMin} onChange={(event) => setCustomMin(event.target.value)} /></label>
              <label>Maximum ($)<input inputMode="decimal" value={customMax} onChange={(event) => setCustomMax(event.target.value)} /></label>
            </div>
          )}
        </section>
        <section>
          <p className="sl-kicker">Incentive tags</p>
          <div className="sl-pills">
            {INCENTIVES.map((tag) => (
              <button key={tag} type="button" aria-pressed={tags.includes(tag)} className={tags.includes(tag) ? "is-on" : undefined} onClick={() => toggle(tags, tag, setTags)}>
                {tag}
              </button>
            ))}
          </div>
        </section>
        <section>
          <p className="sl-kicker">Age and sex</p>
          <div className="sl-pills">
            {SEXES.map((sex) => (
              <button key={sex} type="button" aria-pressed={sexes.includes(sex)} className={sexes.includes(sex) ? "is-on" : undefined} onClick={() => toggle(sexes, sex, setSexes)}>
                {sex}
              </button>
            ))}
          </div>
          <div className="sl-pair">
            <label>Youngest<input inputMode="numeric" value={ageMin} onChange={(event) => setAgeMin(event.target.value)} /></label>
            <label>Oldest<input inputMode="numeric" value={ageMax} onChange={(event) => setAgeMax(event.target.value)} /></label>
          </div>
        </section>
        <section className="sl-pay gx-glass">
          <p className="sl-kicker">Stayblz price</p>
          <p className="sl-price">{price}</p>
          <p>This is the Stayblz price for one sale workbook.</p>
          {needsMethod && (
            <div className="sl-banner" role="status">
              <p>Add a card or US bank account before the first workbook.</p>
              <Link className="btn btn-primary" to={setup}>Add a card or US bank account</Link>
            </div>
          )}
          {!needsMethod && (
            <button type="button" className="sl-check" role="checkbox" aria-checked={approved} onClick={() => setApproved((value) => !value)}>
              <span aria-hidden="true" className={approved ? "is-on" : undefined} />
              I approve the {charge} Stayblz charge for this Sale-Day Shortlist workbook.
            </button>
          )}
        </section>
        {error && <p className="form-error" role="alert">{error}</p>}
        {!needsMethod && (
          <button type="button" className="btn btn-primary" disabled={!approved || !chosenSale || busy || !pricing} onClick={() => void create()}>
            {busy ? "Creating…" : `Create workbook · ${charge}`}
          </button>
        )}
        </div>
      </div>
    </div>
  );
}
