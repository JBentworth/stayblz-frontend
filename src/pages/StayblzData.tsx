import { lazy, Suspense } from "react";
import { useSearchParams } from "react-router-dom";
import { Icon, Skeletons } from "../components/community/ui";
import FormFav from "../components/stayblz-data/FormFav";
import "../components/stayblz-data/stayblz-data.css";

const ResultsView = lazy(() => import("../components/stayblz-data/ResultsView"));

type Tab = "meeting" | "horses" | "stats";
type Mode = "entries" | "results";

/**
 * /stayblz-data (Explore → Stayblz Data): FormFav racing for the United States and Canada — Meeting (meetings, race
 * form, predictions, results), Horses (A–Z) and Stats (jockeys and trainers A–Z). components/stayblz-data/FormFav.tsx.
 * The Equibase Races / Horses tabs are hidden (components/stayblz-data/EquibaseTabs.tsx).
 */
export default function StayblzData() {
  const [params, setParams] = useSearchParams();
  // Older links: ?tab=formfav&ff=stats → Stats; ?tab=races / formfav → Meeting.
  const raw = params.get("tab");
  const tab: Tab = raw === "horses" ? "horses" : raw === "stats" || params.get("ff") === "stats" ? "stats" : "meeting";
  const mode: Mode = tab === "meeting" && params.get("view") === "results" ? "results" : "entries";

  const show = (next: Tab) => {
    const p = new URLSearchParams(params);
    p.delete("ff");
    if (next === "meeting") p.delete("tab");
    else {
      p.set("tab", next);
      p.delete("view");
      p.delete("day");
      p.delete("date");
      p.delete("track");
      p.delete("meeting");
      p.delete("race");
    }
    setParams(p);
  };

  const showMode = (next: Mode) => {
    const p = new URLSearchParams(params);
    p.delete("ff");
    p.delete("tab");
    p.delete("day");
    p.delete("date");
    p.delete("track");
    p.delete("meeting");
    p.delete("race");
    p.delete("from");
    p.delete("to");
    if (next === "results") p.set("view", "results");
    else p.delete("view");
    setParams(p);
  };

  return (
    <div className={`cm sd${mode === "results" ? " is-results" : ""}`}>
      <header className="cm-hero gx-glass">
        <div className="cm-hero-main">
          <span className="cm-kicker">
            <span className="cm-pulse" aria-hidden="true" /> Explore
          </span>
          <h1>
            Entries &amp; Results<span>.</span>
          </h1>
          <p>
            Racing in the United States and Canada: meetings, race form, results and model predictions, every horse A–Z, and jockey
            and trainer stats. Stayblz Racing Data.
          </p>
        </div>
        <nav className="cm-seg cm-hero-tabs" aria-label="Entries & Results sections">
          <button type="button" aria-pressed={tab === "meeting"} onClick={() => show("meeting")}>
            <Icon.Flag /> Meeting
          </button>
          <button type="button" aria-pressed={tab === "horses"} onClick={() => show("horses")}>
            <Icon.Horse /> Horses
          </button>
          <button type="button" aria-pressed={tab === "stats"} onClick={() => show("stats")}>
            <Icon.Search /> Stats
          </button>
        </nav>
      </header>

      {tab === "meeting" ? (
        <div className="sd-mode-switch cm-seg" role="group" aria-label="Entries or Results">
          <button type="button" aria-pressed={mode === "entries"} onClick={() => showMode("entries")}>
            Entries
          </button>
          <button type="button" aria-pressed={mode === "results"} onClick={() => showMode("results")}>
            Results
          </button>
        </div>
      ) : null}

      <Suspense fallback={<Skeletons kind="card" count={6} />}>
        {tab === "meeting" && mode === "results" ? <ResultsView /> : <FormFav view={tab === "meeting" ? "meetings" : tab} />}
      </Suspense>
    </div>
  );
}
