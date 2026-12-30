import StallionPicker from "./StallionPicker";
import DonorMarePicker from "./DonorMarePicker";
import { showDay } from "./format";
import {
  dueFromRecipDate,
  type DonorMareChoice,
  type RecipCrossDraft,
  type RecipDateKind,
} from "./foalingRecipRules";

const DATE_CHOICES: Array<{ id: RecipDateKind; label: string; hint: string }> = [
  { id: "due", label: "Due date", hint: "I know when she is due" },
  { id: "bred", label: "Breeding date", hint: "I know when the donor was bred" },
  { id: "transfer", label: "Transfer date", hint: "I know when the embryo went in" },
];

export default function FoalingRecipFields({
  draft,
  donorMares,
  excludeHorseId,
  onChange,
}: {
  draft: RecipCrossDraft;
  donorMares: DonorMareChoice[];
  excludeHorseId?: string | null;
  onChange: (next: RecipCrossDraft) => void;
}) {
  const due = dueFromRecipDate(draft.dateKind, draft.dateValue);
  const dateLabel =
    draft.dateKind === "due" ? "Due date" : draft.dateKind === "bred" ? "Breeding date" : "Transfer date";

  return (
    <div className="fb-recip-fields">
      <p className="fb-help">Tell us which foal she is carrying. Type any sire or donor name.</p>
      <StallionPicker
        id="fb-recip-sire"
        label="Sire"
        stallionId={draft.stallionId}
        stallionName={draft.sireName}
        onChange={({ stallionId, stallionName }) => onChange({ ...draft, stallionId, sireName: stallionName })}
      />
      <DonorMarePicker
        id="fb-recip-donor"
        donorHorseId={draft.donorHorseId}
        donorMareName={draft.donorMareName}
        mares={donorMares}
        excludeHorseId={excludeHorseId}
        onChange={({ donorHorseId, donorMareName }) => onChange({ ...draft, donorHorseId, donorMareName })}
      />
      <div className="rp-field">
        <span className="fb-recip-date-label" id="fb-recip-date-kind">Which date do you know?</span>
        <div className="fb-choice" role="group" aria-labelledby="fb-recip-date-kind">
          {DATE_CHOICES.map((choice) => (
            <button
              key={choice.id}
              type="button"
              className={`rp-btn${draft.dateKind === choice.id ? " is-primary" : ""}`}
              onClick={() => onChange({ ...draft, dateKind: choice.id })}
            >
              {choice.label}
              <small>{choice.hint}</small>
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
      <div className="rp-field">
        <label htmlFor="fb-recip-clinic">ET clinic (optional)</label>
        <input
          id="fb-recip-clinic"
          value={draft.providerName}
          onChange={(e) => onChange({ ...draft, providerName: e.target.value })}
          placeholder="Clinic that did the transfer"
        />
      </div>
    </div>
  );
}
