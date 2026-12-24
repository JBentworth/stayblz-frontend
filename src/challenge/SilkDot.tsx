import type { JockeySilk } from "./types";

export default function SilkDot({ silk, size = 14 }: { silk: JockeySilk; size?: number }) {
  const background =
    silk.pattern === "halves"
      ? `linear-gradient(90deg, ${silk.primary} 50%, ${silk.secondary} 50%)`
      : silk.pattern === "stripes"
        ? `repeating-linear-gradient(90deg, ${silk.primary} 0 3px, ${silk.secondary} 3px 6px)`
        : silk.pattern === "hoops"
          ? `repeating-linear-gradient(180deg, ${silk.primary} 0 3px, ${silk.secondary} 3px 6px)`
          : silk.pattern === "sash"
            ? `linear-gradient(135deg, ${silk.primary} 42%, ${silk.secondary} 42% 58%, ${silk.primary} 58%)`
            : silk.primary;
  return (
    <span
      className="sq-silk"
      style={{ width: size, height: size, background }}
      title="Jockey silks"
      aria-hidden="true"
    />
  );
}
