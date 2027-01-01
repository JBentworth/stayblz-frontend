import { useState } from "react";
import type { ClaimEntry } from "./parse";
import { profileHref } from "./parse";
import TrainerCard from "./TrainerCard";
import { claimHorseFromEntry, inlineTrackStat } from "./trainerCardRules";

export default function TrainerLine({
  entry,
  onNeedTrainer,
}: {
  entry: ClaimEntry;
  onNeedTrainer?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const name = entry.trainer.trim();
  if (!name) return null;
  const stat = inlineTrackStat(entry.trainerTrackStats);
  const horse = claimHorseFromEntry({ ...entry, profilePath: profileHref(entry) });
  return (
    <div className="cg-trainer-line">
      <span className="cg-trainer-kicker">Trainer</span>
      <button
        type="button"
        className="cg-trainer-name"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        {name}
      </button>
      {stat ? <span className="cg-trainer-stat">{stat}</span> : null}
      {entry.trainerStayblzMatched ? <span className="cg-trainer-stayblz">Stayblz</span> : null}
      {open ? (
        <TrainerCard
          trainer={name}
          track={entry.track}
          horse={horse}
          fallbackStats={entry.trainerTrackStats}
          fallbackStayblz={entry.trainerStayblz}
          onClose={() => setOpen(false)}
          onNeedTrainer={onNeedTrainer}
        />
      ) : null}
    </div>
  );
}
