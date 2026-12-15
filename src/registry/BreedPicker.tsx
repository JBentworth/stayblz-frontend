import { useState } from "react";
import { community, errorText, type Horse } from "../components/community/api";
import { lockedBreed } from "../care/api";
import { useFeatures } from "../features/flags";
import BreedConfirm from "./BreedConfirm";

export type BreedPatch = Pick<Horse, "breed" | "breedConfirmed" | "breedConfirmationNeeded" | "breedConfirmStatus" | "breedConfirmReason">;

const CHOICES = [
  { id: "quarter_horse", label: "Quarter Horse", value: "Quarter Horse" },
  { id: "thoroughbred", label: "Thoroughbred", value: "Thoroughbred" },
  { id: "other", label: "Other", value: "" },
] as const;

type ChoiceId = (typeof CHOICES)[number]["id"] | "";

function currentChoice(breed: string): ChoiceId {
  const code = lockedBreed(breed);
  if (code) return code;
  return breed.trim() ? "other" : "";
}

export function breedIsLocked(horse: Pick<Horse, "breedConfirmed" | "breedConfirmStatus" | "registryDocumented">): boolean {
  return !!horse.breedConfirmed || horse.breedConfirmStatus === "confirmed" || !!horse.registryDocumented;
}

/** Quarter Horse, Thoroughbred, or another breed, saved on the horse in one tap. */
export default function BreedPicker({
  horse,
  onSaved,
  withConfirm = true,
}: {
  horse: Pick<Horse, "id" | "breed" | "breedConfirmed" | "breedConfirmationNeeded" | "breedConfirmStatus" | "breedConfirmReason" | "registryDocumented" | "catalog" | "registrationNumber">;
  onSaved: (patch: BreedPatch) => void;
  withConfirm?: boolean;
}) {
  const flags = useFeatures();
  const [choice, setChoice] = useState<ChoiceId>(() => currentChoice(horse.breed));
  const [other, setOther] = useState(() => (currentChoice(horse.breed) === "other" ? horse.breed : ""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [live, setLive] = useState(horse);
  if (breedIsLocked(horse)) return null;
  const named = live.breed.trim();
  const onRecord = !!horse.registryDocumented || !!horse.catalog || !!String(horse.registrationNumber ?? "").trim();
  if (named && !editing) {
    return (
      <div className="breed-picker">
        <p className="care-kicker">Breed</p>
        <div className="breed-set">
          <span className="breed-chip">{named}</span>
          <button type="button" className="cm-btn breed-edit" onClick={() => setEditing(true)}>Edit</button>
          {!onRecord && <p className="breed-status">Not yet confirmed by registry</p>}
        </div>
        {withConfirm && flags.breedConfirmation && lockedBreed(named) && (
          <BreedConfirm horse={live} />
        )}
      </div>
    );
  }

  async function save(breed: string, next: ChoiceId) {
    const name = breed.trim();
    if (!name || busy) return;
    setChoice(next);
    setBusy(true);
    setError("");
    try {
      const result = await community.setOwnerBreed(horse.id, name);
      const saved = result.horse?.breed?.trim() || name;
      const registry = lockedBreed(saved);
      const status = result.horse?.breedConfirmStatus ?? null;
      const confirmed = result.horse?.breedConfirmed === true || status === "confirmed";
      const patch: BreedPatch = {
        breed: saved,
        breedConfirmed: confirmed,
        breedConfirmationNeeded: result.horse?.breedConfirmationNeeded ?? (!!registry && !confirmed),
        breedConfirmStatus: status,
        breedConfirmReason: result.horse?.breedConfirmReason,
      };
      setLive({ ...horse, ...patch });
      onSaved(patch);
    } catch (e) {
      setError(errorText(e, "The breed couldn't be saved."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="breed-picker">
      <p className="care-kicker">Breed</p>
      <div className="cm-seg breed-seg" role="group" aria-label="Breed">
        {CHOICES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={choice === item.id}
            disabled={busy}
            onClick={() => {
              if (item.id === "other") {
                setChoice("other");
                return;
              }
              void save(item.value, item.id);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      {choice === "other" && (
        <label className="cm-field">
          <span>Other breed</span>
          <input
            value={other}
            maxLength={60}
            placeholder="Arabian, Paint, Appaloosa…"
            onChange={(e) => setOther(e.target.value)}
            onBlur={() => {
              if (other.trim() && other.trim() !== horse.breed.trim()) void save(other, "other");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void save(other, "other");
              }
            }}
          />
        </label>
      )}
      <p className="care-note">Quarter Horse files with AQHA. Thoroughbred files with The Jockey Club. You can change this until the registry confirms it.</p>
      {error && <p className="cm-error" role="alert">{error}</p>}
      {busy && <p role="status">Saving the breed…</p>}
      {withConfirm && flags.breedConfirmation && lockedBreed(live.breed) && (
        <BreedConfirm horse={live} />
      )}
    </div>
  );
}
