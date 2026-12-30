import { useState } from "react";
import {
  calendarDay,
  conceptionFollowsBreedDates,
  expectedFoalingFrom,
  expectedFoalingIsCustom,
  formatDay,
  latestDay,
} from "./dates";

export type PregnancyDateState = ReturnType<typeof usePregnancyDates>;

export function usePregnancyDates(seedConception = "", seedExpected = "") {
  const [conceptionDate, setConceptionDate] = useState(calendarDay(seedConception));
  const [expectedFoalingDate, setExpectedFoalingDate] = useState(
    calendarDay(seedExpected) || expectedFoalingFrom(seedConception),
  );
  const [openedConception, setOpenedConception] = useState(calendarDay(seedConception));
  const [openedExpected, setOpenedExpected] = useState(calendarDay(seedExpected));
  const [userEditedExpected, setUserEditedExpected] = useState(false);
  const [keptCustomAfterConceptionChange, setKeptCustomAfterConceptionChange] = useState(false);

  const calculatedDate = expectedFoalingFrom(conceptionDate);
  const custom = expectedFoalingIsCustom(conceptionDate, expectedFoalingDate);
  const savedMismatch = Boolean(
    openedExpected &&
      expectedFoalingIsCustom(openedConception, openedExpected) &&
      calendarDay(expectedFoalingDate) === openedExpected &&
      !userEditedExpected,
  );
  const conceptionChanged = custom && keptCustomAfterConceptionChange;

  const reset = (nextConception: string, nextExpected: string) => {
    const conception = calendarDay(nextConception);
    const expected = calendarDay(nextExpected) || expectedFoalingFrom(conception);
    setConceptionDate(conception);
    setExpectedFoalingDate(expected);
    setOpenedConception(conception);
    setOpenedExpected(calendarDay(nextExpected));
    setUserEditedExpected(false);
    setKeptCustomAfterConceptionChange(false);
  };

  const changeConception = (value: string) => {
    const next = calendarDay(value) || value;
    setConceptionDate(next);
    if (custom) setKeptCustomAfterConceptionChange(true);
    else setExpectedFoalingDate(expectedFoalingFrom(next));
  };

  const changeExpected = (value: string) => {
    setUserEditedExpected(true);
    setKeptCustomAfterConceptionChange(false);
    setExpectedFoalingDate(value);
  };

  const useCalculated = () => {
    setUserEditedExpected(false);
    setKeptCustomAfterConceptionChange(false);
    setExpectedFoalingDate(calculatedDate);
    setOpenedExpected(calculatedDate);
  };

  const followBreedDates = (previousDates: string[], nextDates: string[]) => {
    if (!conceptionFollowsBreedDates(conceptionDate, previousDates)) return;
    changeConception(latestDay(nextDates));
  };

  return {
    conceptionDate,
    expectedFoalingDate,
    calculatedDate,
    custom,
    savedMismatch,
    conceptionChanged,
    reset,
    changeConception,
    changeExpected,
    useCalculated,
    followBreedDates,
  };
}

export function PregnancyDateFields({
  conceptionId,
  expectedId,
  conceptionDate,
  expectedFoalingDate,
  calculatedDate,
  custom,
  savedMismatch,
  conceptionChanged,
  onConception,
  onExpected,
  onUseCalculated,
}: {
  conceptionId: string;
  expectedId: string;
  conceptionDate: string;
  expectedFoalingDate: string;
  calculatedDate: string;
  custom: boolean;
  savedMismatch: boolean;
  conceptionChanged: boolean;
  onConception: (value: string) => void;
  onExpected: (value: string) => void;
  onUseCalculated: () => void;
}) {
  const calculatedLabel = formatDay(calculatedDate);
  let hint = "";
  if (custom && conceptionChanged && calculatedLabel) {
    hint = `Custom date kept. Calculated foaling is now ${calculatedLabel}.`;
  } else if (custom && savedMismatch && calculatedLabel) {
    hint = `Saved date differs from conception plus 340 days (${calculatedLabel}).`;
  } else if (custom && calculatedLabel) {
    hint = `Custom date. Calculated foaling is ${calculatedLabel}.`;
  } else if (calculatedLabel) {
    hint = "Calculated as conception plus 340 days.";
  }

  return (
    <>
      <div className="rp-field">
        <label htmlFor={conceptionId}>Conception date</label>
        <input id={conceptionId} type="date" value={conceptionDate} onChange={(e) => onConception(e.target.value)} />
      </div>
      <div className="rp-field">
        <label htmlFor={expectedId}>Expected foaling date</label>
        <input id={expectedId} type="date" value={expectedFoalingDate} onChange={(e) => onExpected(e.target.value)} />
        {hint ? <p className="rp-date-hint">{hint}</p> : null}
        {custom && calculatedDate ? (
          <button type="button" className="rp-btn rp-date-reset" onClick={onUseCalculated}>
            Use calculated date
          </button>
        ) : null}
      </div>
    </>
  );
}
