import { useEffect, useState } from "react";
import { community, type HorseDetail } from "../components/community/api";
import PublicFactsFill from "./PublicFactsFill";

/** Loads the owner's horse, then offers Fill from public info. */
export default function PublicFactsFillLoader({
  horseId,
  onSaved,
}: {
  horseId: string;
  onSaved?: (horse: HorseDetail) => void;
}) {
  const [horse, setHorse] = useState<HorseDetail | null>(null);
  useEffect(() => {
    let live = true;
    community
      .horse(horseId)
      .then((body) => {
        if (live && body.horse.mine) setHorse(body.horse);
      })
      .catch(() => {
        if (live) setHorse(null);
      });
    return () => {
      live = false;
    };
  }, [horseId]);
  if (!horse) return null;
  return (
    <PublicFactsFill
      horse={horse}
      onSaved={(next) => {
        setHorse(next);
        onSaved?.(next);
      }}
    />
  );
}
