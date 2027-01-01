/**
 * US racing distances (boss, 2026-11-29: "yards and furlongs, not meters"). FormFav sends metres ("1609m"); people in
 * US racing read furlongs under a mile ("6f", "6½f"), miles from a mile up ("1m", "1 1/16m", "1m 70y") and yards for
 * Quarter Horse sprints ("350y"). The backend writes saved race rows the same way (stayblz-backend lib/formFavLink.ts
 * `distanceLabel`, same rules) — change both together.
 */

/** Metres in half a furlong, which is also a sixteenth of a mile. */
const HALF_FURLONG = 100.584;
const YARD = 0.9144;
/**
 * Within this share of a standard US distance = that distance. FormFav rounds to whole metres, and its metric buckets
 * (1200 m, 1600 m…) sit 0.58% under 6f, 1m…; a 1,000-yard Quarter Horse race (1% off 4½f) stays in yards.
 */
const NEAR = 0.007;

/** 17 sixteenths → "1 1/16m", 16 → "1m". */
function miles(sixteenths: number): string {
  const whole = Math.floor(sixteenths / 16);
  let num = sixteenths % 16;
  let den = 16;
  while (num && num % 2 === 0) {
    num /= 2;
    den /= 2;
  }
  return num ? `${whole} ${num}/${den}m` : `${whole}m`;
}

const yardsText = (yards: number) => `${(Math.round(yards / 10) * 10).toLocaleString("en-US")}y`;

/** 1207 → "6f", 1308 → "6½f", 1710 → "1 1/16m", 1673 → "1m 70y", 320 → "350y". */
export function fromMetres(metres: number): string {
  if (!Number.isFinite(metres) || metres <= 0) return "";
  const yards = metres / YARD;
  if (yards < 875) return yardsText(yards);
  const halves = Math.round(metres / HALF_FURLONG);
  if (Math.abs(metres - halves * HALF_FURLONG) <= metres * NEAR) {
    return halves < 16 ? `${Math.floor(halves / 2)}${halves % 2 ? "½" : ""}f` : miles(halves);
  }
  // Not a standard distance: a mile and up = the distance below plus yards ("1m 70y"); shorter = yards ("1,000y").
  const below = Math.floor(metres / HALF_FURLONG);
  if (below < 16) return yardsText(yards);
  return `${miles(below)} ${Math.round((yards - below * 110) / 10) * 10}y`;
}

/** A metre figure: "1609", "1,609" or "1609.3"; 100 and up, so "1m" (a mile) or "16m" in "1 1/16m" are never metres. */
const FIGURE = String.raw`(\d[\d,]{2,6}(?:\.\d+)?)`;
const UNIT = String.raw`\s*m(?:etres?|eters?|trs?)?(?![a-z])`;
const RANGE = new RegExp(`${FIGURE}(?:${UNIT})?\\s*(?:-|–|—|to)\\s*${FIGURE}${UNIT}`, "gi");
const SINGLE = new RegExp(`${FIGURE}${UNIT}`, "gi");
const metres = (figure: string) => Number(figure.replace(/,/g, ""));

/**
 * "1609m", "1,609 m", "1609.3 metres", or an older saved "8f (1,609 m)" → "1m". Metres inside longer text are changed
 * too: "1000-1200m" → "5f–6f", "Sprint (<1200m)" → "Sprint (<6f)". Anything else (furlongs already, typed text) as it is.
 */
export function usDistance(text: string | null | undefined): string {
  const t = (typeof text === "string" ? text : text == null ? "" : String(text)).trim();
  const whole = new RegExp(`^(?:\\d+½?f\\s*\\()?\\s*${FIGURE}${UNIT}\\s*\\)?$`, "i").exec(t);
  if (whole) return fromMetres(metres(whole[1])) || t;
  return t
    .replace(RANGE, (all, a: string, b: string) => {
      const from = fromMetres(metres(a));
      const to = fromMetres(metres(b));
      return from && to ? `${from}–${to}` : all;
    })
    .replace(SINGLE, (all, a: string) => fromMetres(metres(a)) || all);
}

/** True when the text has a metre figure in it (usDistance would change it). */
export const hasMetres = (text: string | null | undefined) => new RegExp(`${FIGURE}${UNIT}`, "i").test(text ?? "");
