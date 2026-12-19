import { lazy, Suspense, useState } from "react";
import { useConfirm } from "../ui/Confirm";

// Race-data search (Stayblz Data's FormFav code) loads only when the dialog opens.
const LinkRacingHorseDialog = lazy(() => import("../virtual/LinkRacingHorseDialog"));
import { community, type HorseDetail } from "./api";
import type { IndexCode } from "../stayblz-data/formfavApi";

function breedKind(breed: string): "quarter" | "thoroughbred" | "harness" | "other" {
  const key = breed.trim().toLowerCase().replace(/[\s_-]+/g, " ");
  if (key === "qh" || key.includes("quarter")) return "quarter";
  if (key === "tb" || key.includes("thorough")) return "thoroughbred";
  if (key.includes("standard") || key.includes("harness")) return "harness";
  return "other";
}

/** The race-data label follows the horse's breed. Gallops is not itself a breed. */
export function raceDataLabel(breed: string): string {
  const kind = breedKind(breed);
  if (kind === "quarter") return "Quarter Horses";
  if (kind === "thoroughbred") return "Thoroughbreds";
  if (kind === "harness") return "Harness";
  return breed.trim() || "Race data";
}

/** Which race-data list this horse may be linked to. A Quarter Horse is not sent to Thoroughbred-only results. */
export function raceDataCodes(breed: string): IndexCode[] {
  const kind = breedKind(breed);
  if (kind === "harness") return ["harness"];
  if (kind === "quarter") return ["gallops"];
  if (kind === "thoroughbred") return ["gallops"];
  return ["gallops", "harness"];
}

/**
 * A horse profile's race-data card. Owner: link the horse to the racing horse it is (US/Canada race cards; one owner
 * per racing horse), turn its alerts on/off, unlink. Others: who linked it, so it reads as the owner's claim, not a
 * verified one.
 */
export default function RaceDataLink({ horse, onChange }: { horse: HorseDetail; onChange: (h: HorseDetail) => void }) {
  const confirm = useConfirm();
  const [linking, setLinking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const link = horse.raceData ?? null;
  // Only the lead owner links and unlinks race data; co-owners see the link and get its alerts too.
  const lead = horse.mine && horse.role !== "coowner";
  if (!lead && !link) return null;

  async function unlink() {
    const ok = await confirm({
      title: `Unlink ${horse.name} from race data?`,
      message: "Its details and race records stay, but they stop updating and there are no more race alerts.",
      confirmLabel: "Unlink",
    });
    if (!ok) return;
    setBusy(true);
    setError("");
    try {
      const r = await community.unlinkRaceData(horse.id);
      onChange(r.horse);
      setNotice("Unlinked from race data.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "This horse couldn't be unlinked.");
    } finally {
      setBusy(false);
    }
  }

  async function alerts(on: boolean) {
    setBusy(true);
    setError("");
    try {
      const r = await community.setRaceAlerts(horse.id, on);
      onChange({ ...horse, raceData: link && { ...link, alertsOn: r.alertsOn } });
      setNotice(r.alertsOn ? "Race alerts on." : "Race alerts off.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Your alert setting couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="cm-card gx-glass cm-race-data" aria-labelledby="cm-race-data">
      <div className="cm-card-head">
        <h2 id="cm-race-data">Race data</h2>
        {link && <small className="cm-muted">Stayblz Racing Data</small>}
      </div>
      {!link ? (
        <>
          <p className="cm-muted">
            Is {horse.name} racing in the US or Canada? Link it to its race-data horse: its details and race records then update
            from the race cards, and you get alerts when it's entered, scratched or has run.
          </p>
          <button type="button" className="cm-btn cm-btn-primary" onClick={() => setLinking(true)}>
            Link to a racing horse
          </button>
        </>
      ) : (
        <>
          <p>
            {lead ? "Linked to " : horse.mine ? "Race data linked by the lead owner: " : "Race data linked by the owner: "}
            <strong>{link.name}</strong> · {raceDataLabel(horse.breed)}
          </p>
          {lead && (
            <>
              <p className="cm-muted">
                Breed, year foaled, sex, sire, dam and trainer update from race data, and each result is added to the performance
                history. Updates about every 30 minutes.
              </p>
              <label className="cm-check">
                <input type="checkbox" checked={link.alertsOn !== false} disabled={busy} onChange={(e) => void alerts(e.target.checked)} />
                <span>Alert me when it's entered, scratched, changes jockey or trainer, or has run</span>
              </label>
              <button type="button" className="cm-btn" disabled={busy} onClick={() => void unlink()}>
                Unlink race data
              </button>
            </>
          )}
        </>
      )}
      {notice && (
        <p className="cm-muted" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="cm-error" role="alert">
          {error}
        </p>
      )}
      <Suspense fallback={null}>
        {linking && (
          <LinkRacingHorseDialog
            horseName={horse.name}
            codes={raceDataCodes(horse.breed)}
            breedLabel={raceDataLabel(horse.breed)}
            note="Pick the racing horse this is. Each racing horse can be linked by one owner only. Breed, year foaled, sex, sire, dam and trainer then come from race data."
            onClose={() => setLinking(false)}
            onPick={async (target) => {
              const r = await community.linkRaceData(horse.id, target);
              setLinking(false);
              onChange(r.horse);
              setNotice(`Linked to ${target.name}.`);
            }}
          />
        )}
      </Suspense>
    </section>
  );
}
