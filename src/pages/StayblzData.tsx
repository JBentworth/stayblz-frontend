import { lazy, Suspense, useEffect } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Icon, Skeletons } from "../components/community/ui";
import FormFav from "../components/stayblz-data/FormFav";
import "../components/stayblz-data/stayblz-data.css";

const ResultsView = lazy(() => import("../components/stayblz-data/ResultsView"));

type Tab = "meeting" | "horses" | "stats";
type Mode = "entries" | "results";

function keptQuery(params: URLSearchParams) {
  const next = new URLSearchParams(params);
  next.delete("view");
  next.delete("ff");
  const query = next.toString();
  return query ? `?${query}` : "";
}

/**
 * Stayblz Data: /stayblz-data/entries and /stayblz-data/results are the racing destinations.
 * Horses and Stats stay on the entries page. Older /stayblz-data links still open.
 */
export default function StayblzData() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const raw = params.get("tab");
  const tab: Tab = raw === "horses" ? "horses" : raw === "stats" || params.get("ff") === "stats" ? "stats" : "meeting";
  const mode: Mode = pathname.startsWith("/stayblz-data/results") || params.get("view") === "results" ? "results" : "entries";

  useEffect(() => {
    if (pathname !== "/stayblz-data") return;
    const next = new URLSearchParams(params);
    const results = next.get("view") === "results";
    next.delete("view");
    next.delete("ff");
    const query = next.toString();
    navigate(`${results ? "/stayblz-data/results" : "/stayblz-data/entries"}${query ? `?${query}` : ""}`, { replace: true });
  }, [pathname, params, navigate]);

  const show = (next: Tab) => {
    const p = new URLSearchParams(params);
    p.delete("ff");
    p.delete("view");
    if (next === "meeting") p.delete("tab");
    else {
      p.set("tab", next);
      p.delete("day");
      p.delete("date");
      p.delete("track");
      p.delete("meeting");
      p.delete("race");
    }
    navigate(`/stayblz-data/entries${p.toString() ? `?${p}` : ""}`);
  };

  const showMode = (next: Mode) => {
    navigate(`${next === "results" ? "/stayblz-data/results" : "/stayblz-data/entries"}${keptQuery(params)}`);
  };

  if (pathname === "/stayblz-data") return <Skeletons kind="card" count={6} />;

  return (
    <div className={`cm sd${mode === "results" ? " is-results" : ""}`}>
      <header className="cm-hero gx-glass">
        <div className="cm-hero-main">
          <span className="cm-kicker">
            <span className="cm-pulse" aria-hidden="true" /> Explore
          </span>
          <h1>
            {mode === "results" ? "Results" : "Entries"}
            <span>.</span>
          </h1>
          <p>
            Racing in the United States and Canada: meetings, race form, results and model predictions, every horse A–Z, and jockey
            and trainer stats. Stayblz Racing Data.
          </p>
        </div>
        {mode === "entries" ? (
          <nav className="cm-seg cm-hero-tabs" aria-label="Entries sections">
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
        ) : null}
      </header>

      {tab === "meeting" || mode === "results" ? (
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
        {mode === "results" ? <ResultsView /> : <FormFav view={tab === "meeting" ? "meetings" : tab} />}
      </Suspense>
    </div>
  );
}
