import { useEffect, useState } from "react";
import { RunnerStatsView, type SheetCareer } from "./formfavDialogs";
import { formFav, type IndexCode } from "./formfavApi";

/** FormFav's career stats for a horse found by name (FormFav's search needs 3+ letters; US and Canada horses only). */
export function Career({
  name,
  code,
  hideEmpty = false,
  onFound,
  sheetCareer,
  hideSplits = false,
}: {
  name: string;
  code: IndexCode;
  hideEmpty?: boolean;
  onFound?: (found: boolean) => void;
  sheetCareer?: SheetCareer | null;
  hideSplits?: boolean;
}) {
  const [state, setState] = useState<{ id: number | null; done: boolean; error: string }>({ id: null, done: false, error: "" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    setState({ id: null, done: false, error: "" });
    if (name.trim().length < 3) {
      setState({ id: null, done: true, error: "" });
      return;
    }
    formFav
      .searchRunners(name.trim().slice(0, 100), code, ctrl.signal)
      .then((r) => {
        if (ctrl.signal.aborted) return;
        const home = r.results.filter((x) => x.id !== null && x.name?.toLowerCase() === name.toLowerCase() && /^(US|USA|CA|CAN)$/i.test(x.country ?? ""));
        const pick = home.sort((a, b) => (b.lastRaceDate ?? "").localeCompare(a.lastRaceDate ?? ""))[0];
        setState({ id: pick?.id ?? null, done: true, error: "" });
      })
      .catch((e) => !ctrl.signal.aborted && setState({ id: null, done: true, error: e instanceof Error ? e.message : "Stayblz Racing Data couldn't be reached." }));
    return () => ctrl.abort();
  }, [name, code, attempt]);
  useEffect(() => {
    if (!state.done) return;
    onFound?.(state.id !== null && !state.error);
  }, [onFound, state.done, state.error, state.id]);
  if (!state.done) return hideEmpty ? null : <p className="sd-muted" role="status">Looking up {name}…</p>;
  if (state.error)
    return hideEmpty ? null : (
      <p className="cm-error" role="alert">
        {state.error}{" "}
        <button type="button" className="cm-link" onClick={() => setAttempt((a) => a + 1)}>
          Try again
        </button>
      </p>
    );
  if (state.id === null) return hideEmpty ? null : <p className="sd-muted">Career record: Not on file</p>;
  return (
    <div className="sd-ff-career">
      <RunnerStatsView id={state.id} sheetCareer={sheetCareer} hideSplits={hideSplits} />
    </div>
  );
}
