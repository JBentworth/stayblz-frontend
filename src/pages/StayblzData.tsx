import { lazy, Suspense, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Icon, Skeletons } from "../components/community/ui";
import "../components/stayblz-data/stayblz-data.css";

const FormFav = lazy(() => import("../components/stayblz-data/FormFav"));

type Tab = "meeting" | "horses" | "stats";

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

  // Between tablet widths the Ask button sits on the right edge of a full-width card.
  // Hide it only while it would cover a control or text. The page itself stays full width.
  useEffect(() => {
    let frame = 0;
    const sync = () => {
      frame = 0;
      const ask = document.querySelector<HTMLElement>(".ai-ask");
      if (!ask) return;
      const width = window.innerWidth;
      if (width < 600 || width > 980) {
        ask.classList.remove("is-clear");
        return;
      }
      // Measure the laid-out button even while it is hidden, so a check does not flash it back on.
      const box = ask.getBoundingClientRect();
      const nodes = document.querySelectorAll<HTMLElement>(".cm.sd button, .cm.sd a, .cm.sd input, .cm.sd .sd-winner, .cm.sd .sd-time, .cm.sd .sd-title, .cm.sd .sd-facts");
      let hit = false;
      for (const node of nodes) {
        const rect = node.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        if (box.left < rect.right && box.right > rect.left && box.top < rect.bottom && box.bottom > rect.top) {
          hit = true;
          break;
        }
      }
      ask.classList.toggle("is-clear", hit);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(sync);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
      document.querySelector(".ai-ask")?.classList.remove("is-clear");
    };
  }, []);

  const show = (next: Tab) => {
    const p = new URLSearchParams(params);
    p.delete("ff");
    if (next === "meeting") p.delete("tab");
    else p.set("tab", next);
    setParams(p);
  };

  return (
    <div className="cm sd">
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

      <Suspense fallback={<Skeletons kind="card" count={6} />}>
        <FormFav view={tab === "meeting" ? "meetings" : tab} />
      </Suspense>
    </div>
  );
}
