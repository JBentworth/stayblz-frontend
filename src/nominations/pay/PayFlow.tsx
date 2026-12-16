import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { ApiError } from "../../api";
import { community, type HorseSex, type HorseStatus, type HorseVisibility } from "../../components/community/api";
import { useFeatures } from "../../features/flags";
import { nominationsApi } from "../api";
import { moneyCents } from "../format";
import { createCheckPayment, digitalPrice, horsesForPay, loadKit, officialDocumentId, postKit } from "./api";
import { FACT_LABELS, type CheckPayment, type PayCover, type PayKit } from "./contract";
import { buildCoverSheet, downloadPdf, saveGroupKit } from "./kitPdf";
import SignaturePad from "./SignaturePad";
import "../nominations.css";

type Step = "horse" | "review" | "sign" | "kit";
const STEPS: Step[] = ["horse", "review", "sign", "kit"];

type Choice = { id: string; name: string };

/**
 * Single-horse pay. This is the default unless nominationMultiHorse is true or "on".
 * One squash revert of the multi-horse change restores this as the only path.
 */
function SingleHorsePay() {
  const { raceId = "" } = useParams();
  const [search] = useSearchParams();
  const flags = useFeatures();
  const deadlineId = search.get("deadlineId") ?? search.get("deadline") ?? "";
  const documentId = search.get("documentId") ?? "";
  const requestedHorse = search.get("horseId") ?? search.get("horse") ?? "";
  const [choices, setChoices] = useState<Choice[]>([]);
  const [horseId, setHorseId] = useState(requestedHorse);
  const [step, setStep] = useState<Step>(requestedHorse ? "review" : "horse");
  const [kit, setKit] = useState<PayKit | null>(null);
  const [facts, setFacts] = useState<Record<string, string>>({});
  const [loadedFacts, setLoadedFacts] = useState<Record<string, string>>({});
  const [signature, setSignature] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mailed, setMailed] = useState(false);
  const [digital, setDigital] = useState("");
  const [quote, setQuote] = useState<CheckPayment | null>(null);
  const [filledFormId, setFilledFormId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  async function addHorse(horse: NewPayHorse) {
    setBusy(true);
    setError("");
    try {
      const saved = await saveInventoryHorse(horse);
      setChoices((list) => (list.some((item) => item.id === saved.id) ? list : [...list, saved]));
      setHorseId(saved.id);
      setAdding(false);
      setStep("review");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "The horse couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (requestedHorse) return;
    let gone = false;
    horsesForPay(raceId, deadlineId).then((list) => {
      if (gone) return;
      setChoices(list);
      if (list.length === 1) {
        setHorseId(list[0].id);
        setStep("review");
      }
    }).catch((reason) => {
      if (!gone) setError(reason instanceof ApiError ? reason.message : "The horses couldn't load.");
    });
    return () => {
      gone = true;
    };
  }, [deadlineId, raceId, requestedHorse]);

  useEffect(() => {
    if (!raceId || !horseId || !deadlineId) return;
    let gone = false;
    setError("");
    setKit(null);
    const open = documentId
      ? Promise.resolve(documentId)
      : officialDocumentId(raceId);
    open.then((formId) => {
      if (gone) return null;
      if (!formId) throw new ApiError(404, "That official form isn't ready yet.", "not_found");
      return loadKit(raceId, horseId, formId, deadlineId);
    }).then((next) => {
      if (gone || !next) return;
      setKit(next);
      setFacts(next.facts);
      setLoadedFacts(next.facts);
    }).catch((reason) => {
      if (!gone) setError(reason instanceof ApiError ? reason.message : "The form couldn't load.");
    });
    return () => {
      gone = true;
    };
  }, [deadlineId, documentId, horseId, raceId]);

  const index = STEPS.indexOf(step);
  const prefilled = kit ? kit.strategy !== "sheet" : true;
  const price = digitalPrice(quote, moneyCents);

  async function finishSign() {
    if (!kit || !signature || busy) return;
    setBusy(true);
    setError("");
    try {
      await applyConfirmedHorse(kit.horseId, loadedFacts, facts);
      const saved = await postKit(kit.raceId, {
        horseId: kit.horseId,
        documentId: kit.documentId,
        deadlineId: kit.deadlineId,
        signaturePng: signature,
      });
      setFilledFormId(saved.filledFormId);
      if (saved.cover) setKit({ ...kit, cover: saved.cover });
      if (saved.pdfBase64) downloadPdf(saved.pdfBase64, "nomination-kit.pdf");
      else downloadPdf(await buildCoverSheet(kit, facts, signature), "nomination-kit.pdf");
      setSignature(null);
      setStep("kit");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "The kit couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function digitalPay() {
    setDigital("Pay digitally — coming soon");
    if (!filledFormId) return;
    try {
      const payment = await createCheckPayment(filledFormId);
      setQuote(payment);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "The payment record couldn't be opened.");
    }
  }

  async function markMailed() {
    if (!kit || busy) return;
    setBusy(true);
    try {
      await nominationsApi.markPaid(kit.horseId, kit.deadlineId);
      setMailed(true);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "That status couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  function share() {
    const text = `${facts.horseName || "Horse"} is nominated for ${kit?.cover.deadlineLabel || "the race"}.`;
    if (navigator.share) void navigator.share({ title: "Nominated!", text });
    else void navigator.clipboard?.writeText(text);
  }

  return (
    <section className="nom nom-payflow">
      <Stepper index={index} />
      <header className="nom-head">
        <p className="nom-kicker">Nominations</p>
        <h1>Pay</h1>
      </header>
      {error ? <p className="nom-error" role="alert">{error}</p> : null}
      {step !== "horse" && !kit ? <p className="nom-wait">Loading this payment…</p> : null}

      {step === "horse" ? (
        adding ? (
          <AddPayHorse busy={busy} onCancel={() => setAdding(false)} onSave={(horse) => void addHorse(horse)} />
        ) : (
          <div className="nom-horse-step">
            <h2>Which horse?</h2>
            {choices.length === 0 ? <p className="nom-state">None of your horses fit this payment.</p> : (
              <div className="nom-choice">
                {choices.map((horse) => (
                  <button key={horse.id} type="button" className="nom-btn" onClick={() => { setHorseId(horse.id); setStep("review"); }}>
                    {horse.name}
                  </button>
                ))}
              </div>
            )}
            <div className="nom-horse-actions">
              <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setAdding(true)}>Add a horse</button>
            </div>
          </div>
        )
      ) : null}

      {step === "review" && kit ? (
        <div>
          <h2>Looks right</h2>
          <p className="nom-meta">{kit.documentTitle}</p>
          {prefilled ? <FormPreview facts={facts} /> : (
            <p className="nom-state">The form couldn't be filled in. Use the official form and the typed details below.</p>
          )}
          <div className="nom-form">
            {Object.entries(facts).map(([key, value]) => (
              <label key={key} className="nom-field"><span>{FACT_LABELS[key] ?? key}</span>
                <input value={value} onChange={(event) => setFacts({ ...facts, [key]: event.target.value })} />
              </label>
            ))}
          </div>
          <div className="nom-choice">
            <button type="button" className="nom-btn" onClick={() => setStep("sign")}>Looks right</button>
            {flags.nominationChecks ? (
              <button type="button" className="nom-btn nom-btn-quiet" onClick={() => void digitalPay()}>Pay digitally — coming soon</button>
            ) : null}
          </div>
          {digital ? <p className="nom-meta">{digital}{price ? ` · ${price}` : ""}</p> : null}
        </div>
      ) : null}

      {step === "sign" ? (
        <div>
          <h2>Sign</h2>
          <p className="nom-meta">Draw it here. It is used for this kit only and is not saved.</p>
          <SignaturePad onChange={setSignature} />
          <button type="button" className="nom-btn" disabled={!signature || busy} onClick={() => void finishSign()}>Use this signature</button>
        </div>
      ) : null}

      {step === "kit" && kit ? (
        <div>
          <h2>Get my kit</h2>
          <dl className="nom-kit">
            <div><dt>Payable to</dt><dd>{kit.cover.payableTo || "The association"}</dd></div>
            <div><dt>Mail to</dt><dd>{kit.cover.addressLines.join(", ") || "The address on the form"}</dd></div>
            <div><dt>Deadline</dt><dd><DeadlineValue label={kit.cover.deadlineLabel} dueOn={kit.cover.dueOn} /></dd></div>
            <div><dt>Amount</dt><dd>{kit.cover.amountCents == null ? "See the form" : moneyCents(kit.cover.amountCents)}</dd></div>
          </dl>
          {kit.cover.certifiedMail ? <p className="nom-meta">Send this by certified mail.</p> : null}
          {digital && price ? <p className="nom-meta">{digital} · {price}</p> : null}
          <div className="nom-choice">
            <button type="button" className="nom-btn" onClick={() => window.print()}>Print</button>
            {flags.nominationChecks ? (
              <button type="button" className="nom-btn nom-btn-quiet" onClick={() => void digitalPay()}>Pay digitally — coming soon</button>
            ) : null}
          </div>
          <div className="nom-nominated gx-glass">
            <p className="nom-kicker">Nominated!</p>
            <h2>{facts.horseName || "Horse"}</h2>
            <p>{kit.cover.deadlineLabel || kit.documentTitle}</p>
            <div className="nom-choice">
              <button type="button" className="nom-btn" onClick={share}>Share</button>
              <button type="button" className="nom-btn nom-btn-quiet" disabled={mailed || busy} onClick={() => void markMailed()}>
                {mailed ? "Marked as mailed" : "Mark as mailed"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

type Draft = {
  id: string;
  name: string;
  kit: PayKit | null;
  facts: Record<string, string>;
  /** Facts the kit loaded. Review edits are compared with these before the form is printed. */
  loadedFacts: Record<string, string>;
  filledFormId: string | null;
};

function horseTitle(row: Draft): string {
  return row.facts.horseName || row.name || "Horse";
}

function knownTotal(rows: Draft[]): number | null {
  const amounts = rows.map((row) => row.kit?.cover.amountCents ?? null);
  if (!amounts.length || amounts.some((amount) => amount == null)) return null;
  return amounts.reduce<number>((sum, amount) => sum + (amount ?? 0), 0);
}

function sharedBits(rows: Draft[]) {
  const covers = rows.map((row) => row.kit?.cover).filter((cover): cover is PayCover => !!cover);
  const first = covers[0];
  return {
    payeeShared: !!first && covers.every((cover) => cover.payableTo === first.payableTo),
    payee: first?.payableTo ?? null,
    addressShared: !!first && covers.every((cover) => cover.addressLines.join("|") === first.addressLines.join("|")),
    address: first?.addressLines ?? [],
    deadlineShared: !!first && covers.every((cover) => cover.deadlineLabel === first.deadlineLabel && cover.dueOn === first.dueOn),
    deadlineLabel: first?.deadlineLabel ?? null,
    dueOn: first?.dueOn ?? null,
    certifiedAll: covers.length > 0 && covers.every((cover) => cover.certifiedMail),
  };
}

function quoteLabel(payments: CheckPayment[]): string | null {
  if (!payments.length) return null;
  if (payments.length === 1) return digitalPrice(payments[0], moneyCents);
  const fees = payments.map((item) => item.stayblzFeeCents);
  const costs = payments.map((item) => item.providerCostCents);
  if (fees.every((item) => item != null) && costs.every((item) => item != null)) {
    const fee = fees.reduce<number>((sum, item) => sum + (item ?? 0), 0);
    const cost = costs.reduce<number>((sum, item) => sum + (item ?? 0), 0);
    return `Stayblz fee ${moneyCents(fee)} · Provider ${moneyCents(cost)}`;
  }
  const lines = payments.map((item) => digitalPrice(item, moneyCents)).filter((item): item is string => !!item);
  return lines.length ? lines.join(" · ") : null;
}

function MultiHorsePay() {
  const { raceId = "" } = useParams();
  const [search] = useSearchParams();
  const flags = useFeatures();
  const deadlineId = search.get("deadlineId") ?? search.get("deadline") ?? "";
  const documentId = search.get("documentId") ?? "";
  const requestedHorse = search.get("horseId") ?? search.get("horse") ?? "";
  const [choices, setChoices] = useState<Choice[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [active, setActive] = useState<string[]>([]);
  const [step, setStep] = useState<Step>("horse");
  const [listReady, setListReady] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [signature, setSignature] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mailed, setMailed] = useState(false);
  const [digital, setDigital] = useState("");
  const [quotes, setQuotes] = useState<CheckPayment[]>([]);
  const [adding, setAdding] = useState(false);
  const activeKey = active.join("\0");

  async function addHorse(horse: NewPayHorse) {
    setBusy(true);
    setError("");
    try {
      const saved = await saveInventoryHorse(horse);
      const nextChoices = choices.some((item) => item.id === saved.id) ? choices : [...choices, saved];
      const ids = nextChoices.map((item) => item.id).filter((id) => picked.includes(id) || id === saved.id);
      setChoices(nextChoices);
      setPicked(ids);
      setActive(ids);
      setAdding(false);
      setStep("review");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "The horse couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    let gone = false;
    setListReady(false);
    horsesForPay(raceId, deadlineId, requestedHorse).then((list) => {
      if (gone) return;
      const rows = requestedHorse && !list.some((horse) => horse.id === requestedHorse)
        ? [{ id: requestedHorse, name: "Horse" }, ...list]
        : list;
      setChoices(rows);
      if (rows.length <= 1) {
        const id = rows[0]?.id ?? "";
        setPicked(id ? [id] : []);
        setActive(id ? [id] : []);
        setStep(id ? "review" : "horse");
      } else {
        setPicked(rows.map((horse) => horse.id));
        setStep("horse");
      }
      setListReady(true);
    }).catch((reason) => {
      if (gone) return;
      if (requestedHorse) {
        setChoices([{ id: requestedHorse, name: "Horse" }]);
        setPicked([requestedHorse]);
        setActive([requestedHorse]);
        setStep("review");
      } else {
        setError(reason instanceof ApiError ? reason.message : "The horses couldn't load.");
      }
      setListReady(true);
    });
    return () => {
      gone = true;
    };
  }, [deadlineId, raceId, requestedHorse]);

  useEffect(() => {
    const ids = activeKey ? activeKey.split("\0").filter(Boolean) : [];
    if (!raceId || !deadlineId || !ids.length) return;
    let gone = false;
    setError("");
    setDrafts([]);
    const open = documentId ? Promise.resolve(documentId) : officialDocumentId(raceId);
    open.then(async (formId) => {
      if (gone) return;
      if (!formId) throw new ApiError(404, "That official form isn't ready yet.", "not_found");
      const settled = await Promise.allSettled(ids.map((id) => loadKit(raceId, id, formId, deadlineId)));
      if (gone) return;
      const next: Draft[] = [];
      const problems: string[] = [];
      ids.forEach((id, index) => {
        const result = settled[index];
        if (result?.status === "fulfilled") {
          const kit = result.value;
          next.push({
            id,
            name: kit.facts.horseName || "Horse",
            kit,
            facts: kit.facts,
            loadedFacts: kit.facts,
            filledFormId: null,
          });
          return;
        }
        const reason = result?.status === "rejected" ? result.reason : null;
        problems.push(reason instanceof ApiError ? reason.message : "The form couldn't load.");
      });
      setDrafts(next);
      if (problems.length) setError(problems[0]);
    }).catch((reason) => {
      if (!gone) setError(reason instanceof ApiError ? reason.message : "The form couldn't load.");
    });
    return () => {
      gone = true;
    };
  }, [activeKey, deadlineId, documentId, raceId]);

  const index = STEPS.indexOf(step);
  const price = quoteLabel(quotes);
  const sole = drafts.length === 1 ? drafts[0] : null;
  const many = drafts.length > 1;
  const formsReady = drafts.length > 0 && drafts.length === active.length && drafts.every((row) => row.kit);
  const total = knownTotal(drafts);
  const shared = sharedBits(drafts);

  function toggle(id: string) {
    setPicked((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  function commit() {
    const ids = choices.map((horse) => horse.id).filter((id) => picked.includes(id));
    if (!ids.length) return;
    setActive(ids);
    setStep("review");
  }

  function updateFact(id: string, key: string, value: string) {
    setDrafts((rows) => rows.map((row) => (row.id === id ? { ...row, facts: { ...row.facts, [key]: value } } : row)));
  }

  async function finishSign() {
    if (!signature || busy || !formsReady) return;
    setBusy(true);
    setError("");
    try {
      for (const row of drafts) {
        const kit = row.kit;
        if (!kit) continue;
        await applyConfirmedHorse(kit.horseId, row.loadedFacts, row.facts);
      }
      const saved: { pdf: string | null; cover: PayCover | null; filledFormId: string | null }[] = [];
      for (const row of drafts) {
        const kit = row.kit;
        if (!kit) continue;
        const result = await postKit(kit.raceId, {
          horseId: kit.horseId,
          documentId: kit.documentId,
          deadlineId: kit.deadlineId,
          signaturePng: signature,
        });
        saved.push({ pdf: result.pdfBase64, cover: result.cover, filledFormId: result.filledFormId });
      }
      const next = drafts.map((row, index) => {
        const hit = saved[index];
        if (!hit) return row;
        return {
          ...row,
          filledFormId: hit.filledFormId,
          kit: row.kit && hit.cover ? { ...row.kit, cover: hit.cover } : row.kit,
        };
      });
      setDrafts(next);
      if (next.length === 1) {
        const one = next[0];
        const pdf = saved[0]?.pdf;
        if (pdf) downloadPdf(pdf, "nomination-kit.pdf");
        else if (one.kit) downloadPdf(await buildCoverSheet(one.kit, one.facts, signature), "nomination-kit.pdf");
      } else {
        try {
          const merged = await saveGroupKit(next.map((row, index) => ({
            kit: row.kit as PayKit,
            facts: row.facts,
            pdf: saved[index]?.pdf ?? null,
            signaturePng: signature,
          })));
          downloadPdf(merged, "nomination-kit.pdf");
        } catch {
          for (let index = 0; index < next.length; index += 1) {
            const row = next[index];
            if (!row.kit) continue;
            const pdf = saved[index]?.pdf;
            if (pdf) downloadPdf(pdf, `nomination-kit-${index + 1}.pdf`);
            else downloadPdf(await buildCoverSheet(row.kit, row.facts, signature), `nomination-kit-${index + 1}.pdf`);
          }
        }
      }
      setSignature(null);
      setStep("kit");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "The kit couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function digitalPay() {
    setDigital("Pay digitally — coming soon");
    const ids = drafts.map((row) => row.filledFormId).filter((id): id is string => !!id);
    if (!ids.length) return;
    try {
      const payments: CheckPayment[] = [];
      for (const id of ids) {
        const payment = await createCheckPayment(id);
        if (payment) payments.push(payment);
      }
      setQuotes(payments);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "The payment record couldn't be opened.");
    }
  }

  async function markMailed() {
    if (busy || !drafts.length) return;
    setBusy(true);
    setError("");
    const failed: string[] = [];
    for (const row of drafts) {
      if (!row.kit) continue;
      try {
        await nominationsApi.markPaid(row.id, row.kit.deadlineId);
      } catch {
        failed.push(horseTitle(row));
      }
    }
    setBusy(false);
    if (failed.length) {
      setError(`Couldn't mark ${failed.join(", ")} as mailed.`);
      return;
    }
    setMailed(true);
  }

  function share() {
    const names = drafts.map(horseTitle).filter(Boolean);
    const label = names.length ? names.join(", ") : "Horse";
    const verb = names.length > 1 ? "are" : "is";
    const text = `${label} ${verb} nominated for ${drafts[0]?.kit?.cover.deadlineLabel || "the race"}.`;
    if (navigator.share) void navigator.share({ title: "Nominated!", text });
    else void navigator.clipboard?.writeText(text);
  }

  const continueLabel = picked.length > 1 ? `Continue with ${picked.length} horses` : "Continue";

  return (
    <section className="nom nom-payflow">
      <Stepper index={index} />
      <header className="nom-head">
        <p className="nom-kicker">Nominations</p>
        <h1>Pay</h1>
      </header>
      {error ? <p className="nom-error" role="alert">{error}</p> : null}
      {step !== "horse" && drafts.length === 0 && !error ? <p className="nom-wait">Loading this payment…</p> : null}
      {step === "review" && !formsReady && !!error && choices.length > 1 ? (
        <button type="button" className="nom-btn nom-btn-quiet" onClick={() => { setPicked(active); setStep("horse"); }}>Change horses</button>
      ) : null}

      {step === "horse" && !listReady ? <p className="nom-wait">Loading this payment…</p> : null}
      {step === "horse" && listReady ? (
        adding ? (
          <AddPayHorse busy={busy} onCancel={() => setAdding(false)} onSave={(horse) => void addHorse(horse)} />
        ) : (
          <div className="nom-horse-step">
            <h2>Which horse?</h2>
            {choices.length === 0 ? <p className="nom-state">None of your horses fit this payment.</p> : (
              <>
                <p className="nom-meta">These horses are in this payment. Uncheck any you are leaving out.</p>
                <div className="nom-choice nom-horse-picks" role="group" aria-label="Horses in this payment">
                  {choices.map((horse) => {
                    const on = picked.includes(horse.id);
                    return (
                      <button key={horse.id} type="button" className="nom-btn nom-btn-quiet" aria-pressed={on} onClick={() => toggle(horse.id)}>
                        <span className="nom-horse-mark" aria-hidden="true">{on ? "✓" : ""}</span>
                        {horse.name}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            <div className="nom-horse-actions">
              {choices.length > 0 ? (
                <button type="button" className="nom-btn nom-continue" disabled={picked.length === 0} onClick={commit}>
                  {continueLabel}
                </button>
              ) : null}
              <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setAdding(true)}>Add a horse</button>
            </div>
          </div>
        )
      ) : null}

      {step === "review" && sole?.kit ? (
        <div>
          <h2>Looks right</h2>
          <p className="nom-meta">{sole.kit.documentTitle}</p>
          {sole.kit.strategy !== "sheet" ? <FormPreview facts={sole.facts} /> : (
            <p className="nom-state">The form couldn't be filled in. Use the official form and the typed details below.</p>
          )}
          <div className="nom-form">
            {Object.entries(sole.facts).map(([key, value]) => (
              <label key={key} className="nom-field"><span>{FACT_LABELS[key] ?? key}</span>
                <input value={value} onChange={(event) => updateFact(sole.id, key, event.target.value)} />
              </label>
            ))}
          </div>
          <div className="nom-choice">
            <button type="button" className="nom-btn" onClick={() => setStep("sign")}>Looks right</button>
            {choices.length > 1 ? (
              <button type="button" className="nom-btn nom-btn-quiet" onClick={() => { setPicked(active); setStep("horse"); }}>Change horses</button>
            ) : null}
            {flags.nominationChecks ? (
              <button type="button" className="nom-btn nom-btn-quiet" onClick={() => void digitalPay()}>Pay digitally — coming soon</button>
            ) : null}
          </div>
          {digital ? <p className="nom-meta">{digital}{price ? ` · ${price}` : ""}</p> : null}
        </div>
      ) : null}

      {step === "review" && many && formsReady ? (
        <div className="nom-horse-step">
          <h2>Looks right</h2>
          <p className="nom-meta">A filled form for each horse. One signature covers them all.</p>
          <div className="nom-pay-horses">
            {drafts.map((row) => row.kit ? (
              <article key={row.id} className="nom-horse-card">
                <h3>{horseTitle(row)}</h3>
                <p className="nom-meta">{row.kit.documentTitle}</p>
                {row.kit.strategy !== "sheet" ? <FormPreview facts={row.facts} /> : (
                  <p className="nom-state">The form couldn't be filled in. Use the official form and the typed details below.</p>
                )}
                <div className="nom-form">
                  {Object.entries(row.facts).map(([key, value]) => (
                    <label key={key} className="nom-field"><span>{FACT_LABELS[key] ?? key}</span>
                      <input value={value} onChange={(event) => updateFact(row.id, key, event.target.value)} />
                    </label>
                  ))}
                </div>
              </article>
            ) : null)}
          </div>
          <div className="nom-choice">
            <button type="button" className="nom-btn" onClick={() => setStep("sign")}>Looks right</button>
            <button type="button" className="nom-btn nom-btn-quiet" onClick={() => { setPicked(active); setStep("horse"); }}>Change horses</button>
            {flags.nominationChecks ? (
              <button type="button" className="nom-btn nom-btn-quiet" onClick={() => void digitalPay()}>Pay digitally — coming soon</button>
            ) : null}
          </div>
          {digital ? <p className="nom-meta">{digital}{price ? ` · ${price}` : ""}</p> : null}
        </div>
      ) : null}

      {step === "sign" ? (
        <div className="nom-horse-step">
          <h2>Sign</h2>
          <p className="nom-meta">
            {many
              ? "Draw it here. One signature goes on each form. It isn't saved for later."
              : "Draw it here. This signature is for this kit only. It isn't saved for later."}
          </p>
          <SignaturePad onChange={setSignature} />
          <button type="button" className="nom-btn" disabled={!signature || busy || !formsReady} onClick={() => void finishSign()}>
            Use this signature
          </button>
        </div>
      ) : null}

      {step === "kit" && sole?.kit ? (
        <div>
          <h2>Get my kit</h2>
          <dl className="nom-kit">
            <div><dt>Payable to</dt><dd>{sole.kit.cover.payableTo || "The association"}</dd></div>
            <div><dt>Mail to</dt><dd>{sole.kit.cover.addressLines.join(", ") || "The address on the form"}</dd></div>
            <div><dt>Deadline</dt><dd><DeadlineValue label={sole.kit.cover.deadlineLabel} dueOn={sole.kit.cover.dueOn} /></dd></div>
            <div><dt>Amount</dt><dd>{sole.kit.cover.amountCents == null ? "See the form" : moneyCents(sole.kit.cover.amountCents)}</dd></div>
          </dl>
          {sole.kit.cover.certifiedMail ? <p className="nom-meta">Send this by certified mail.</p> : null}
          {digital && price ? <p className="nom-meta">{digital} · {price}</p> : null}
          <div className="nom-choice">
            <button type="button" className="nom-btn" onClick={() => window.print()}>Print</button>
            {flags.nominationChecks ? (
              <button type="button" className="nom-btn nom-btn-quiet" onClick={() => void digitalPay()}>Pay digitally — coming soon</button>
            ) : null}
          </div>
          <div className="nom-nominated gx-glass">
            <p className="nom-kicker">Nominated!</p>
            <h2>{horseTitle(sole)}</h2>
            <p>{sole.kit.cover.deadlineLabel || sole.kit.documentTitle}</p>
            <div className="nom-choice">
              <button type="button" className="nom-btn" onClick={share}>Share</button>
              <button type="button" className="nom-btn nom-btn-quiet" disabled={mailed || busy} onClick={() => void markMailed()}>
                {mailed ? "Marked as mailed" : "Mark as mailed"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {step === "kit" && many ? (
        <div className="nom-horse-step">
          <h2>Get my kit</h2>
          <p className="nom-meta">{drafts.length} filled forms in this kit.</p>
          <dl className="nom-kit">
            {shared.payeeShared ? <div><dt>Payable to</dt><dd>{shared.payee || "The association"}</dd></div> : null}
            {shared.addressShared ? <div><dt>Mail to</dt><dd>{shared.address.join(", ") || "The address on the form"}</dd></div> : null}
            {shared.deadlineShared ? (
              <div><dt>Deadline</dt><dd><DeadlineValue label={shared.deadlineLabel} dueOn={shared.dueOn} /></dd></div>
            ) : null}
            {drafts.map((row) => (
              <div key={row.id}>
                <dt>{horseTitle(row)}</dt>
                <dd>{row.kit?.cover.amountCents == null ? "See the form" : moneyCents(row.kit.cover.amountCents)}</dd>
              </div>
            ))}
            {total != null ? <div className="is-total"><dt>Total</dt><dd>{moneyCents(total)}</dd></div> : null}
          </dl>
          {!shared.payeeShared || !shared.addressShared || !shared.deadlineShared ? (
            <div className="nom-pay-horses">
              {drafts.map((row) => row.kit ? (
                <article key={row.id} className="nom-horse-card">
                  <h3>{horseTitle(row)}</h3>
                  {!shared.payeeShared ? <p className="nom-meta">Payable to {row.kit.cover.payableTo || "The association"}</p> : null}
                  {!shared.addressShared ? <p className="nom-meta">{row.kit.cover.addressLines.join(", ") || "The address on the form"}</p> : null}
                  {!shared.deadlineShared ? (
                    <p className="nom-meta">{row.kit.cover.deadlineLabel || "Payment"}{row.kit.cover.dueOn ? ` · ${row.kit.cover.dueOn}` : ""}</p>
                  ) : null}
                </article>
              ) : null)}
            </div>
          ) : null}
          {shared.certifiedAll ? <p className="nom-meta">Send this by certified mail.</p> : null}
          {digital && price ? <p className="nom-meta">{digital} · {price}</p> : null}
          <div className="nom-choice">
            <button type="button" className="nom-btn" onClick={() => window.print()}>Print</button>
            {flags.nominationChecks ? (
              <button type="button" className="nom-btn nom-btn-quiet" onClick={() => void digitalPay()}>Pay digitally — coming soon</button>
            ) : null}
          </div>
          <div className="nom-nominated gx-glass">
            <p className="nom-kicker">Nominated!</p>
            <ul className="nom-horse-names">
              {drafts.map((row) => <li key={row.id}><h2>{horseTitle(row)}</h2></li>)}
            </ul>
            <p>{shared.deadlineShared ? (shared.deadlineLabel || drafts[0]?.kit?.documentTitle) : "This payment"}</p>
            <div className="nom-choice">
              <button type="button" className="nom-btn" onClick={share}>Share</button>
              <button type="button" className="nom-btn nom-btn-quiet" disabled={mailed || busy} onClick={() => void markMailed()}>
                {mailed ? "Marked as mailed" : "Mark as mailed"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

const PAY_BREEDS = ["Quarter Horse", "Thoroughbred", "Other"] as const;

const PAY_SEXES: { id: HorseSex; label: string }[] = [
  { id: "colt", label: "Colt" },
  { id: "filly", label: "Filly" },
  { id: "mare", label: "Mare" },
  { id: "stallion", label: "Stallion" },
  { id: "gelding", label: "Gelding" },
];

/** Same save as My horses: POST /api/community/horses. The kit reads sire, dam, sex, and foal year from that horse. */
async function saveInventoryHorse(horse: NewPayHorse) {
  const created = await community.createHorse({
    name: horse.name,
    breed: horse.breed,
    sex: horse.sex,
    foaledYear: horse.foaledYear,
    color: "",
    sire: horse.sire,
    dam: horse.dam,
    status: "racing",
    trainer: "",
    location: "",
    description: "",
    visibility: "inherit",
  });
  return { id: created.horse.id, name: created.horse.name || horse.name };
}

type NewPayHorse = {
  name: string;
  breed: string;
  sex: HorseSex;
  foaledYear: number;
  sire: string;
  dam: string;
};

/** Facts the official PDF reads from the horse, not from the account. */
const HORSE_PRINT_KEYS = ["horseName", "sire", "dam", "sex", "foalYear", "color"] as const;
const PAY_STATUSES: HorseStatus[] = ["racing", "training", "resting", "injured", "retired", "for_sale", "breeding"];
const PAY_VISIBILITY: HorseVisibility[] = ["inherit", "members", "followers", "private"];
const PAY_SEX_IDS: HorseSex[] = ["", "colt", "filly", "mare", "stallion", "gelding", "ridgling"];

function reviewedText(facts: Record<string, string>, key: string) {
  return (facts[key] ?? "").trim();
}

function horsePrintChanged(loaded: Record<string, string>, facts: Record<string, string>) {
  return HORSE_PRINT_KEYS.some((key) => reviewedText(loaded, key) !== reviewedText(facts, key));
}

function sexForSave(value: string): HorseSex {
  const raw = value.trim().toLowerCase();
  if ((PAY_SEX_IDS as string[]).includes(raw)) return raw as HorseSex;
  throw new ApiError(400, "Sex is colt, filly, mare, stallion, gelding, or ridgling.", "invalid");
}

function yearForSave(value: string): number | null {
  const text = value.trim();
  if (!text) return null;
  if (!/^\d{4}$/.test(text)) throw new ApiError(400, "Foal year is a 4-digit year.", "invalid");
  return Number(text);
}

/**
 * The kit PDF is rebuilt from the horse. Review edits to the horse's name, sire, dam, sex,
 * foal year, and color are saved with the existing horse update before that PDF is built.
 * Owner, address, phone, and email print from the account, and registration is not on this save.
 */
async function applyConfirmedHorse(horseId: string, loaded: Record<string, string>, facts: Record<string, string>) {
  if (!horsePrintChanged(loaded, facts)) return;
  const { horse } = await community.horse(horseId);
  const name = ("horseName" in facts ? facts.horseName : horse.name).trim();
  if (!name) throw new ApiError(400, "Enter the horse's name.", "invalid");
  const breed = horse.breed.trim();
  if (!breed) throw new ApiError(400, "This horse needs a breed before the form can be printed.", "invalid");
  const sex = "sex" in facts ? sexForSave(facts.sex) : horse.sex;
  const foaledYear = "foalYear" in facts ? yearForSave(facts.foalYear) : horse.foaledYear;
  const sire = ("sire" in facts ? facts.sire : horse.sire).trim();
  const dam = ("dam" in facts ? facts.dam : horse.dam).trim();
  const color = ("color" in facts ? facts.color : horse.color).trim();
  const status = (PAY_STATUSES as string[]).includes(horse.status) ? horse.status : "racing";
  const visibility = horse.visibility && (PAY_VISIBILITY as string[]).includes(horse.visibility) ? horse.visibility : "inherit";
  const saved = await community.updateHorse(horseId, {
    name,
    breed,
    sex,
    foaledYear,
    color,
    sire,
    dam,
    status,
    trainer: horse.trainer ?? "",
    location: horse.location ?? "",
    description: horse.description ?? "",
    visibility,
  });
  if (saved.pending || !saved.horse) {
    throw new ApiError(409, "Those details are waiting for another owner to approve them, so the form wasn't printed.", "pending");
  }
  const wrote = saved.horse;
  const applied = wrote.name.trim() === name
    && wrote.sire.trim() === sire
    && wrote.dam.trim() === dam
    && wrote.sex === sex
    && (wrote.foaledYear ?? null) === foaledYear
    && (!("color" in facts) || wrote.color.trim() === color);
  if (!applied) {
    throw new ApiError(409, "Those details couldn't be saved on the horse, so the form wasn't printed.", "not_applied");
  }
}

function AddPayHorse({
  busy,
  onCancel,
  onSave,
}: {
  busy: boolean;
  onCancel: () => void;
  onSave: (horse: NewPayHorse) => void;
}) {
  const [name, setName] = useState("");
  const [breed, setBreed] = useState("");
  const [sex, setSex] = useState<HorseSex>("");
  const [year, setYear] = useState("");
  const [sire, setSire] = useState("");
  const [dam, setDam] = useState("");
  const thisYear = new Date().getFullYear();
  const yearNumber = Number(year);
  const yearOk = /^\d{4}$/.test(year) && yearNumber >= 1970 && yearNumber <= thisYear + 1;
  const ready = !!name.trim() && !!breed && !!sex && yearOk;
  return (
    <form
      className="nom-add"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onSave({ name: name.trim(), breed, sex, foaledYear: yearNumber, sire: sire.trim(), dam: dam.trim() });
      }}
    >
      <h2>Add a horse</h2>
      <p className="nom-meta">Saved to My horses, then added to this payment.</p>
      <label className="nom-field">
        <span>Name</span>
        <input value={name} maxLength={80} required autoComplete="off" onChange={(event) => setName(event.target.value)} />
      </label>
      <div className="nom-chips" role="group" aria-label="Breed">
        {PAY_BREEDS.map((item) => (
          <button key={item} type="button" className="nom-chip" aria-pressed={breed === item} onClick={() => setBreed(item)}>
            {item}
          </button>
        ))}
      </div>
      <div className="nom-chips" role="group" aria-label="Sex">
        {PAY_SEXES.map((item) => (
          <button key={item.id} type="button" className="nom-chip" aria-pressed={sex === item.id} onClick={() => setSex(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      <label className="nom-field">
        <span>Foal year</span>
        <input value={year} inputMode="numeric" maxLength={4} required autoComplete="off" onChange={(event) => setYear(event.target.value.replace(/\D/g, "").slice(0, 4))} />
      </label>
      {year.length > 0 && !yearOk ? <p className="nom-error" role="alert">Foal year is a 4-digit year.</p> : null}
      <label className="nom-field">
        <span>Sire</span>
        <input value={sire} maxLength={80} placeholder="Optional" autoComplete="off" onChange={(event) => setSire(event.target.value)} />
      </label>
      <label className="nom-field">
        <span>Dam</span>
        <input value={dam} maxLength={80} placeholder="Optional" autoComplete="off" onChange={(event) => setDam(event.target.value)} />
      </label>
      <div className="nom-horse-actions">
        <button type="submit" className="nom-btn nom-continue" disabled={!ready || busy}>
          {busy ? "Saving…" : "Save and pay"}
        </button>
        <button type="button" className="nom-btn nom-btn-quiet" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function DeadlineValue({ label, dueOn }: { label: string | null; dueOn: string | null }) {
  return (
    <>
      {label || "Payment"}
      {dueOn ? <span className="nom-kit-date">{` · ${dueOn}`}</span> : null}
    </>
  );
}

function Stepper({ index }: { index: number }) {
  return (
    <ol className="nom-steps" aria-label="Pay steps">
      {STEPS.map((name, place) => {
        const done = place < index;
        const current = place === index;
        const label = `${name[0].toUpperCase()}${name.slice(1)}`;
        return (
          <li key={name} className={current ? "is-current" : done ? "is-done" : undefined} aria-current={current ? "step" : undefined}>
            <span className="nom-step-mark" aria-hidden="true">{done ? "✓" : place + 1}</span>
            <span className="nom-step-name">{label}{done ? <span className="nom-sr"> completed</span> : null}</span>
          </li>
        );
      })}
    </ol>
  );
}

export default function PayFlow() {
  const flags = useFeatures();
  if (!flags.nominationMultiHorse) return <SingleHorsePay />;
  return <MultiHorsePay />;
}

function FormPreview({ facts }: { facts: Record<string, string> }) {
  const rows = Object.entries(facts).slice(0, 6);
  return (
    <div className="nom-form-page" aria-hidden="true">
      {rows.map(([key, value], index) => (
        <span key={key} className="nom-form-spot" style={{ left: "8%", top: `${18 + index * 12}%` }}>{value}</span>
      ))}
    </div>
  );
}
