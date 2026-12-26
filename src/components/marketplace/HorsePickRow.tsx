import type { PrefillHorse } from "./catalogPrefill";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";

export default function HorsePickRow({
  horses,
  busy,
  selectedId,
  onPick,
}: {
  horses: PrefillHorse[];
  busy: boolean;
  selectedId: string;
  onPick: (horse: PrefillHorse) => void;
}) {
  if (!horses.length) {
    return <p className="mc-note">No horses are in My Horses yet. You can still type the listing details.</p>;
  }
  return (
    <div className="mc-horse-pick" role="list" aria-label="Pick from My Horses">
      {horses.map((horse) => (
        <div role="listitem" key={horse.id}>
          <button
            type="button"
            className={`mc-horse-chip${selectedId === horse.id ? " is-on" : ""}`}
            disabled={busy}
            onClick={() => onPick(horse)}
          >
            <strong>{horse.name}</strong>
            <HorsePedigreeLine horse={horse} />
            <small>{[horse.breed, horse.sex, horse.color].filter(Boolean).join(" · ")}</small>
          </button>
        </div>
      ))}
    </div>
  );
}
