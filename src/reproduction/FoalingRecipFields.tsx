import StallionPicker from "./StallionPicker";
import DonorMarePicker from "./DonorMarePicker";
import { showDay } from "./format";
import {
  dueFromRecipDate,
  type DonorMareChoice,
  type RecipCrossDraft,
  type RecipDateKind,
} from "./foalingRecipRules";

const DATE_CHOICES: Array<{ id: RecipDateKind; label: string }> = [
  { id: "due", label: "Due" },
  { id: "bred", label: "Bred" },
  { id: "transfer", label: "Transferred" },
];

export default function FoalingRecipFields({
  draft,
  donorMares,
  excludeHorseId,
  showClinic = true,
  onChange,
}: {
  draft: RecipCrossDraft;
  donorMares: DonorMareChoice[];
  excludeHorseId?: string | null;
  showClinic?: boolean;
  onChange: (next: RecipCrossDraft) => void;
}) {
  const due = dueFromRecipDate(draft.dateKind, draft.dateValue);
  const dateLabel =
    draft.dateKind === "due" ? "Due date" : draft.dateKind === "bred" ? "Breeding date" : "Transfer date";

  return (
    <div className="fb-recip-fields">
      <StallionPicker
        id="fb-recip-sire"
        label="Sire"
        stallionId={draft.stallionId}
        stallionName={draft.sireName}
        hideHint
        onChange={({ stallionId, stallionName }) => onChange({ ...draft, stallionId, sireName: stallionName })}
      />
      <DonorMarePicker
        id="fb-recip-donor"
        donorHorseId={draft.donorHorseId}
        donorMareName={draft.donorMareName}
        mares={donorMares}
        excludeHorseId={excludeHorseId}
        hideHint
        onChange={({ donorHorseId, donorMareName }) => onChange({ ...draft, donorHorseId, donorMareName })}
      />
      <div className="rp-field">
        <span className="fb-recip-date-label" id="fb-recip-date-kind">Which date do you know?</span>
        <div className="fb-recip-dates" role="group" aria-labelledby="fb-recip-date-kind">
          {DATE_CHOICES.map((choice) => (
            <button
              key={choice.id}
              type="button"
              className={`rp-chip${draft.dateKind === choice.id ? " is-on" : ""}`}
              onClick={() => onChange({ ...draft, dateKind: choice.id })}
            >
              {choice.label}
            </button>
          ))}
        </div>
      </div>
      <div className="rp-field">
        <label htmlFor="fb-recip-date">{dateLabel}</label>
        <input
          id="fb-recip-date"
          type="date"
          value={draft.dateValue}
          onChange={(e) => onChange({ ...draft, dateValue: e.target.value })}
        />
      </div>
      {due && draft.dateKind !== "due" ? <p className="fb-preview">Due about {showDay(due)}.</p> : null}
      {showClinic ? (
        <div className="rp-field">
          <label htmlFor="fb-recip-clinic">ET clinic (optional)</label>
          <input
            id="fb-recip-clinic"
            value={draft.providerName}
            onChange={(e) => onChange({ ...draft, providerName: e.target.value })}
            placeholder="Clinic that did the transfer"
          />
        </div>
      ) : null}
    </div>
  );
}
