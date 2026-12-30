import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { resolveChallengeBreed, writeStoredChallengeBreed } from "./breed";
import type { ChallengeBreed } from "./types";

/** Persist the QH/TB program in `?breed=` and localStorage. A locked breed wins and cannot be toggled. */
export function useChallengeBreed(lockedBreed?: ChallengeBreed | null) {
  const [params, setParams] = useSearchParams();
  const urlBreed = params.get("breed");
  const [breed, setBreedState] = useState<ChallengeBreed>(() => lockedBreed ?? resolveChallengeBreed(urlBreed));
  const locked = lockedBreed === "QH" || lockedBreed === "TB";
  const active = locked ? lockedBreed : breed;

  useEffect(() => {
    const next = lockedBreed ?? resolveChallengeBreed(urlBreed);
    setBreedState(next);
    writeStoredChallengeBreed(next);
    if ((urlBreed ?? "").toUpperCase() !== next) {
      const copy = new URLSearchParams(params);
      copy.set("breed", next);
      setParams(copy, { replace: true });
    }
  }, [lockedBreed, params, setParams, urlBreed]);

  const setBreed = (next: ChallengeBreed) => {
    if (locked) return;
    writeStoredChallengeBreed(next);
    setBreedState(next);
    const copy = new URLSearchParams(params);
    copy.set("breed", next);
    setParams(copy, { replace: true });
  };

  return { breed: active, setBreed, locked };
}
