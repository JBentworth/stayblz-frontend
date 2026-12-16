import { towelLabel, towelNumber } from "./saddleTowelUtils";

/** Rounded program badge. Colors are the pastel saddle-cloth tokens (--gx-towel-1 … 20). */
export default function SaddleTowel({ program }: { program: string | number | null | undefined }) {
  const n = towelNumber(program);
  const label = towelLabel(program);
  return (
    <span className={n ? `gx-towel is-${n}` : "gx-towel is-neutral"} aria-label={`Program ${label}`}>
      {label}
    </span>
  );
}
