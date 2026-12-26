import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../../auth";
import { api } from "../../api";
import { useFeatures } from "../../features/flags";
import { accountDraftKey, clearDraft } from "../ui/useDraft";
import { stallionsApi } from "./api";
import MareFields, { emptyMare } from "./MareFields";
import MarePicker, { dedupePickerMares, fromInventory, fromSaved, type InventoryMare, type PickerMare } from "./MarePicker";
import MatingReportView from "./MatingReportView";
import { directoryPath, directoryTitle, isKnownBreed } from "./breeds";
import { breedLabel, feeText, regionLabel, takesRequests } from "./options";
import { PhotoCredit, sourcedStallionPhoto } from "./listing";
import { StallionPhoto } from "./StallionCard";
import StallionPricingDisclaimer from "./StallionPricingDisclaimer";
import StallionsNav, { StallionsDisclaimer } from "./StallionsNav";
import type { MareDraft, Match, MatingReport, SavedMare, StallionProfile } from "./types";

const LEVEL = { danger: "Genetic risk", test: "Test first", warn: "Carrier", clear: "" } as const;

function breedKey(value: string) {
  const text = value.trim().toLowerCase();
  if (text.includes("quarter")) return "quarter_horse";
  if (text.includes("thorough")) return "thoroughbred";
  if (text.includes("standard")) return "standardbred";
  if (text.includes("arab")) return "arabian";
  if (text.includes("paint")) return "paint";
  if (text.includes("appaloosa")) return "appaloosa";
  if (text.includes("warm")) return "warmblood";
  const key = text.replace(/[\s-]+/g, "_");
  return key || "thoroughbred";
}

/** TB × QH is an Appendix case. Any other mismatch only needs a registry check. */
function breedWarning(stallionBreed: string, mareBreed: string): "appendix" | "other" | null {
  const stallion = breedKey(stallionBreed);
  const mare = breedKey(mareBreed);
  if (!stallion || !mare || stallion === mare) return null;
  const pair = [stallion, mare].sort().join("|");
  return pair === "quarter_horse|thoroughbred" ? "appendix" : "other";
}

/**
 * The mating check. With ?stallion=<id>: the full check of that stallion with your mare. Without: your mare against
 * every listed stallion (closest relations and genetic risks first), then a full check of any of them.
 */
export default function MatingPage({ signedIn }: { signedIn: boolean }) {
  const { user } = useAuth();
  const flags = useFeatures();
  const [params, setParams] = useSearchParams();
  const stallionId = params.get("stallion") ?? "";
  const scopedBreed = isKnownBreed(params.get("breed") ?? "") ? params.get("breed")! : "";
  const [stallion, setStallion] = useState<StallionProfile | null>(null);
  const [stallionError, setStallionError] = useState("");
  const [mares, setMares] = useState<SavedMare[] | null>(null);
  const [inventory, setInventory] = useState<InventoryMare[] | null>(null);
  const [picked, setPicked] = useState("");
  const [source, setSource] = useState<string>("typed");
  const [mare, setMare] = useState<MareDraft>(emptyMare);
  const [pickerAsk, setPickerAsk] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<MatingReport | null>(null);
  const [matches, setMatches] = useState<{ list: Match[]; total: number; mareName: string } | null>(null);
  const [sort, setSort] = useState("inbreeding");
  const [sameBreed, setSameBreed] = useState(true);
  const [saveNote, setSaveNote] = useState("");
  // "Full check" from the list runs the check as soon as that stallion has loaded.
  const autoRun = useRef(false);

  useEffect(() => {
    clearDraft(signedIn ? accountDraftKey(user?.id, "stallions.mating-mare") : null);
  }, [signedIn, user?.id]);

  useEffect(() => {
    setReport(null);
    setStallion(null);
    setStallionError("");
    if (!stallionId) return;
    const c = new AbortController();
    stallionsApi
      .profile(stallionId, { signal: c.signal })
      .then((s) => {
        if (c.signal.aborted) return;
        setStallion(s);
        if (autoRun.current) {
          autoRun.current = false;
          void run();
        }
      })
      .catch((e) => !c.signal.aborted && setStallionError(e instanceof Error ? e.message : "This stallion couldn't be loaded."));
    return () => c.abort();
  }, [stallionId]);

  // A breed directory opens this check already inside that breed, unless a mare is already typed in.
  useEffect(() => {
    if (!scopedBreed) return;
    setMare((current) => {
      if (current.name.trim() || current.pedigree.s || current.pedigree.d || current.breed === scopedBreed) return current;
      return { ...current, breed: scopedBreed };
    });
  }, [scopedBreed, setMare]);

  useEffect(() => {
    if (!signedIn) return;
    stallionsApi
      .mares()
      .then((list) => {
        setMares(list);
        if (!flags.matingMareInventory && list.length && !mare.name && !Object.keys(mare.pedigree).length) setSource(list[0].id);
      })
      .catch(() => setMares([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, flags.matingMareInventory]);

  useEffect(() => {
    if (!signedIn || !flags.matingMareInventory) {
      setInventory([]);
      return;
    }
    let live = true;
    api
      .get<{ mares?: InventoryMare[] }>("/api/my-horses/mares")
      .then((body) => live && setInventory(body.mares ?? []))
      .catch(() => live && setInventory([]));
    return () => {
      live = false;
    };
  }, [signedIn, flags.matingMareInventory]);

  const pickerMares = useMemo(
    () => dedupePickerMares([...(inventory ?? []).map(fromInventory), ...(mares ?? []).map(fromSaved)]),
    [inventory, mares],
  );

  const breedNote = stallion ? breedWarning(stallion.breed, mare.breed) : null;
  const body = () => (source !== "typed" ? { mareId: source } : { mare });
  const ready = source !== "typed" || !!(mare.pedigree.s || mare.pedigree.d);

  async function run() {
    if (!ready) {
      setError("Add at least her sire or dam.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (stallionId) {
        setReport(await stallionsApi.mating(stallionId, body()));
        setMatches(null);
      } else {
        const r = await stallionsApi.matches({ ...body(), sort, sameBreed });
        setMatches({ list: r.matches, total: r.total, mareName: r.mare.name });
        setReport(null);
      }
      window.setTimeout(() => document.getElementById("st-result")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    } catch (e) {
      setReport(null);
      setMatches(null);
      setError(e instanceof Error ? e.message : "The check couldn't be run. Try again.");
    } finally {
      setBusy(false);
    }
  }

  // Re-sort / re-filter the list straight away once it's shown.
  useEffect(() => {
    if (matches && !stallionId) void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sort, sameBreed]);

  function startAgain() {
    setPicked("");
    setSource("typed");
    setMare(emptyMare());
    setReport(null);
    setMatches(null);
    setError("");
    setSaveNote("");
  }

  async function saveMare() {
    setSaveNote("");
    try {
      const saved = await stallionsApi.addMare(mare);
      setMares((m) => [...(m ?? []), saved].sort((a, b) => a.name.localeCompare(b.name)));
      setSource(saved.id);
      setMare(emptyMare());
      setPicked("");
      setSaveNote(`${saved.name} is saved under My mares.`);
    } catch (e) {
      setSaveNote(e instanceof Error ? e.message : "She couldn't be saved.");
    }
  }

  return (
    <div className="st-page">
      <StallionsNav
        signedIn={signedIn}
        breed={scopedBreed || (stallion && isKnownBreed(stallion.breed) ? stallion.breed : undefined)}
        title="Mating check"
        lead="See what a foal from your mare and a stallion would carry: shared ancestors, inbreeding, genetic test results, and how the cross has run."
      />

      <section className="st-panel gx-glass st-mating-setup">
        <div className="st-step">
          <h2>1. The stallion</h2>
          {stallionId ? (
            stallion ? (
              <div className="st-picked">
                <div>
                  <StallionPhoto stallion={stallion} className="st-picked-photo" />
                  {sourcedStallionPhoto(stallion) && <PhotoCredit photo={sourcedStallionPhoto(stallion)!} />}
                </div>
                <div>
                  <strong>
                    <Link to={`/stallions/${stallion.id}`}>{stallion.name}</Link>
                  </strong>
                  <small>
                    {feeText(stallion)} · {regionLabel(stallion.region)}
                  </small>
                  <StallionPricingDisclaimer />
                </div>
                <button type="button" className="st-link" onClick={() => setParams({}, { replace: true })}>
                  Check every stallion instead
                </button>
              </div>
            ) : stallionError ? (
              <p className="st-alert is-error" role="alert">
                {stallionError}{" "}
                <button type="button" className="st-link" onClick={() => setParams({}, { replace: true })}>
                  Check every stallion instead
                </button>
              </p>
            ) : (
              <p className="st-muted">Loading the stallion…</p>
            )
          ) : (
            <p className="st-muted">
              {scopedBreed ? `${directoryTitle(scopedBreed)} only.` : "Every listed stallion."}{" "}
              <Link to={scopedBreed ? directoryPath(scopedBreed) : "/stallions"}>Pick one in the directory</Link> for a full check, or run this and choose from the list.
              {scopedBreed && (
                <>
                  {" "}
                  <button
                    type="button"
                    className="st-link"
                    onClick={() => {
                      setSameBreed(false);
                      const next = new URLSearchParams(params);
                      next.delete("breed");
                      setParams(next, { replace: true });
                    }}
                  >
                    Include every breed
                  </button>
                </>
              )}
            </p>
          )}
        </div>

        <div className="st-step">
          <h2>2. Your mare</h2>
          {signedIn && flags.matingMareInventory && inventory !== null && (
            <MarePicker
              mares={pickerMares}
              selected={picked}
              stallionBreed={stallion?.breed ?? ""}
              openToken={pickerAsk}
              onSelect={(item: PickerMare) => {
                const pedigree = { ...item.pedigree };
                if (item.sire) pedigree.s = item.sire;
                if (item.dam) pedigree.d = item.dam;
                if (item.damSire) pedigree.ds = item.damSire;
                setPicked(item.id);
                setSource("typed");
                setMare({
                  name: item.name,
                  breed: breedKey(item.breed),
                  foaled: item.foaled,
                  registration: item.kind === "inventory" ? "" : "",
                  pedigree,
                  genetics: item.genetics,
                  racingHorseId: null,
                });
                setError("");
              }}
              onType={() => {
                setPicked("typed");
                setSource("typed");
                setMare(emptyMare());
              }}
            />
          )}
          {signedIn && !flags.matingMareInventory && mares && mares.length > 0 && (
            <label className="st-field">
              <span>Mare</span>
              <select value={source} onChange={(e) => setSource(e.target.value)}>
                {mares.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                    {m.pedigree.s ? ` (by ${m.pedigree.s})` : ""}
                  </option>
                ))}
                <option value="typed">Type in another mare</option>
              </select>
            </label>
          )}
          {breedNote === "appendix" && (
            <p className="st-breed-note" role="status">
              The Jockey Club won't register this foal. AQHA may register it in its Appendix program. Check AQHA's{" "}
              <a href="https://www.aqha.com" target="_blank" rel="noreferrer">Appendix rules</a> before breeding.
            </p>
          )}
          {breedNote === "other" && (
            <p className="st-breed-note" role="status">
              Different breeds: check each registry's rules before breeding.
            </p>
          )}
          {(mare.name || report || matches) && (
            <p className="st-muted">
              <button type="button" className="st-link" onClick={startAgain}>Check another mare</button>
            </p>
          )}
          {source === "typed" && (
            <>
              <MareFields
                value={mare}
                onChange={setMare}
                disabled={busy}
                idPrefix="mating-mare"
                onChooseFromStayblz={signedIn && flags.matingMareInventory ? () => setPickerAsk((n) => n + 1) : undefined}
              />
              {signedIn ? (
                <p className="st-muted">
                  <button type="button" className="st-link" disabled={!mare.name.trim()} onClick={() => void saveMare()}>
                    Save her to My mares
                  </button>{" "}
                  to check her again later.
                </p>
              ) : (
                <p className="st-muted">
                  <Link to="/signup">Create a free account</Link> to save your mares and ask owners about a breeding.
                </p>
              )}
              {saveNote && <p className="st-muted" role="status">{saveNote}</p>}
            </>
          )}
        </div>

        {error === "Add at least her sire or dam." ? (
          <p className="st-soft-note" role="status">{error}</p>
        ) : error ? (
          <p className="st-alert is-error" role="alert">{error}</p>
        ) : null}
        <div className="st-actions">
          <button type="button" className="st-check-btn" disabled={busy || (!!stallionId && !stallion)} onClick={() => void run()}>
            {busy ? "Checking…" : stallionId ? "Check this mating" : scopedBreed && sameBreed ? `Check her against ${breedLabel(mare.breed && isKnownBreed(mare.breed) ? mare.breed : scopedBreed)} stallions` : "Check her against every stallion"}
          </button>
        </div>
        {busy && <p role="status">Checking this mare…</p>}
      </section>

      <div id="st-result" />
      {report && (
        <section className={`st-panel gx-glass st-result${busy ? " is-checking" : ""}`} aria-label="Mating check results" aria-busy={busy}>
          <h2 className="st-panel-title">
            {report.stallion.name} × {report.mare.name}
          </h2>
          <MatingReportView report={report} />
          {stallion && takesRequests(stallion) && (
            <div className="st-actions">
              <Link to={`/stallions/${stallion.id}?ask=1`} className="btn btn-primary">
                Ask about breeding to {stallion.name}
              </Link>
            </div>
          )}
        </section>
      )}

      {matches && (
        <section className={`st-panel gx-glass st-result${busy ? " is-checking" : ""}`} aria-label="Every stallion for this mare" aria-busy={busy}>
          <StallionPricingDisclaimer variant="banner" />
          <div className="st-panel-head">
            <h2 className="st-panel-title">
              {matches.mareName} with {matches.total} {matches.total === 1 ? "stallion" : "stallions"}
            </h2>
            <div className="st-inline-controls">
              <label className="st-field st-inline">
                <span>Sort</span>
                <select value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="inbreeding">Least related first</option>
                  <option value="cross">Most runners from the cross</option>
                  <option value="fee">Fee: low to high</option>
                </select>
              </label>
              <label className="st-check">
                <input type="checkbox" checked={sameBreed} onChange={(e) => setSameBreed(e.target.checked)} />
                Same breed only
              </label>
            </div>
          </div>
          {!matches.list.length ? (
            <p className="st-muted">No stallions to check{sameBreed ? " in her breed" : ""} yet.</p>
          ) : (
            <div className="st-table-wrap">
              <table className="st-table st-matches">
                <thead>
                  <tr>
                    <th scope="col">Stallion</th>
                    <th scope="col" className="is-num">Inbreeding</th>
                    <th scope="col">Shared ancestors</th>
                    <th scope="col">Genetics</th>
                    <th scope="col" className="is-num" title="Runners from this stallion out of mares by her sire, in Stayblz racing data">This cross ran</th>
                    <th scope="col">Fee</th>
                    <th scope="col"><span className="st-sr">Full check</span></th>
                  </tr>
                </thead>
                <tbody>
                  {matches.list.map((m) => (
                    <tr key={m.stallion.id}>
                      <th scope="row">
                        <Link to={`/stallions/${m.stallion.id}`}>{m.stallion.name}</Link>
                        <small>{m.stallion.sire ? ` by ${m.stallion.sire}` : ""}</small>
                      </th>
                      <td className="is-num">{m.inbreeding.toFixed(m.inbreeding > 0 && m.inbreeding < 1 ? 2 : 1)}%</td>
                      <td>{m.shared.length ? m.shared.map((a) => `${a.name} ${a.notation}`).join(", ") + (m.sharedCount > 3 ? ` +${m.sharedCount - 3}` : "") : "None"}</td>
                      <td>
                        {m.genetics ? (
                          <span className={`st-tag is-${m.genetics.level === "danger" ? "danger" : "warn"}`} title={m.genetics.tests.join(", ")}>
                            {LEVEL[m.genetics.level]}: {m.genetics.tests.join(", ")}
                          </span>
                        ) : (
                          "–"
                        )}
                      </td>
                      <td className="is-num">{m.cross ? `${m.cross.runners} (${m.cross.winners} won)` : "–"}</td>
                      <td>{feeText(m.stallion)}</td>
                      <td>
                        <button type="button" className="st-link" onClick={() => {
                            autoRun.current = true;
                            setParams(scopedBreed ? { stallion: m.stallion.id, breed: scopedBreed } : { stallion: m.stallion.id });
                          }}>
                          Full check
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <StallionsDisclaimer />
    </div>
  );
}
