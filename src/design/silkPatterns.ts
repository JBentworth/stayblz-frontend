// The jockeys' silks drawn by Silks.tsx: traditional racing patterns in a small set of dyes. They are our own
// combinations, for decoration only. They are not any owner's registered colours and Stayblz doesn't register any.

export const DYES = {
  red: "#c4342b",
  white: "#f4f1e8",
  royal: "#2650a8",
  yellow: "#efbf32",
  green: "#1b8a60",
  black: "#1b1e20",
  orange: "#e2762c",
  pink: "#eda3b6",
  turquoise: "#46b0ab",
  purple: "#6a479e",
  navy: "#1d2d54",
  sky: "#90bfe3",
  maroon: "#7c2036",
  brown: "#6d4630",
} as const;
export type Dye = keyof typeof DYES;

const star = (x: number, y: number, r: number) => {
  const points = Array.from({ length: 10 }, (_, i) => {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const reach = i % 2 ? r * 0.42 : r;
    return `${(x + reach * Math.cos(angle)).toFixed(1)} ${(y + reach * Math.sin(angle)).toFixed(1)}`;
  });
  return `M${points.join("L")}Z`;
};
const diamond = (x: number, y: number, w: number, h: number) => `M${x} ${y - h}L${x + w} ${y}L${x} ${y + h}L${x - w} ${y}Z`;
const spot = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const repeat = (draw: (x: number, y: number) => string, xs: number[], ys: number[]) => ys.flatMap((y) => xs.map((x) => draw(x, y))).join("");

/** Drawn over the jacket's body (x 36–84, y 37–122). */
export const BODY = {
  hoops: "M0 52h120v11H0zM0 74h120v11H0zM0 96h120v11H0z",
  hoop: "M0 70h120v16H0z",
  sash: "M38 40L52 34L86 104L72 116Z",
  sashes: "M38 40L50 34L86 104L74 116ZM82 40L70 34L34 104L46 116Z",
  diamonds: repeat((x, y) => diamond(x, y, 6, 9), [36, 48, 60, 72, 84], [50, 68, 86, 104]),
  diamond: diamond(60, 76, 18, 24),
  halves: "M60 0h60v130H60z",
  quarters: "M60 0h60v78H60zM0 78h60v60H0z",
  chevron: "M30 58L60 78L90 58V74L60 94L30 74Z",
  chevrons: "M30 44L60 62L90 44V54L60 72L30 54ZM30 68L60 86L90 68V78L60 96L30 78ZM30 92L60 110L90 92V102L60 120L30 102Z",
  stars: repeat((x, y) => star(x, y, 6), [45, 60, 75], [56, 74, 92]),
  star: star(60, 76, 17),
  stripes: "M39 30h7v90h-7zM56.5 30h7v90h-7zM74 30h7v90h-7z",
  cross: "M53 30h14v90H53zM30 66h60v14H30z",
  spots: repeat((x, y) => spot(x, y, 4), [44, 60, 76], [54, 70, 86, 102]),
  braces: "M45 30h7v90h-7zM68 30h7v90h-7z",
  disc: spot(60, 75, 14),
  check: Array.from({ length: 42 }, (_, n) => [n % 6, Math.floor(n / 6)])
    .filter(([i, j]) => (i + j) % 2 === 0)
    .map(([i, j]) => `M${27 + i * 11} ${39 + j * 11}h11v11h-11z`)
    .join(""),
  epaulets: "M36 30H52L48 53L34 58ZM84 30H68L72 53L86 58Z",
  triangle: "M42 60H78L60 98Z",
} as const;
/** Drawn over both sleeves. */
export const SLEEVES = {
  "": "",
  hoops: "M0 52h36v9H0zM0 72h36v9H0zM84 52h36v9H84zM84 72h36v9H84z",
  band: "M0 66h38v11H0zM82 66h38v11H82z",
  spots: [26, 23, 21].map((x, i) => spot(x, 60 + i * 15, 3.5) + spot(120 - x, 60 + i * 15, 3.5)).join(""),
} as const;
export const CAPS = {
  "": "",
  quarter: "M60 0h30v30H60z",
  star: star(60, 16, 6),
  spots: spot(53, 18, 2.6) + spot(60, 12, 2.6) + spot(67, 18, 2.6),
} as const;

export interface SilkDesign {
  pattern: keyof typeof BODY;
  body: Dye;
  mark: Dye;
  sleeves: Dye;
  sleevePattern: keyof typeof SLEEVES;
  cap: Dye;
  capPattern: keyof typeof CAPS;
}
const silk = (
  pattern: keyof typeof BODY,
  body: Dye,
  mark: Dye,
  sleeves: Dye,
  sleevePattern: keyof typeof SLEEVES,
  cap: Dye,
  capPattern: keyof typeof CAPS = "",
): SilkDesign => ({ pattern, body, mark, sleeves, sleevePattern, cap, capPattern });

/** Chosen by hand, and ordered so neighbours on the wall don't repeat a colour or a pattern. */
export const SILKS: SilkDesign[] = [
  silk("hoops", "white", "red", "white", "hoops", "red"),
  silk("sash", "navy", "yellow", "navy", "", "yellow"),
  silk("diamonds", "yellow", "black", "black", "", "yellow", "quarter"),
  silk("halves", "sky", "white", "sky", "", "white", "quarter"),
  silk("chevron", "pink", "maroon", "pink", "band", "maroon"),
  silk("stars", "royal", "white", "white", "", "royal", "star"),
  silk("stripes", "orange", "navy", "navy", "", "orange", "quarter"),
  silk("cross", "sky", "maroon", "sky", "", "maroon"),
  silk("quarters", "red", "yellow", "red", "", "yellow", "quarter"),
  silk("spots", "turquoise", "white", "turquoise", "spots", "white", "spots"),
  silk("braces", "purple", "yellow", "purple", "band", "yellow"),
  silk("disc", "white", "green", "green", "", "white", "quarter"),
  silk("check", "black", "white", "black", "", "red"),
  silk("epaulets", "maroon", "sky", "maroon", "", "sky"),
  silk("hoop", "yellow", "royal", "yellow", "band", "royal"),
  silk("diamond", "white", "purple", "white", "band", "purple"),
  silk("sashes", "pink", "black", "pink", "", "black", "quarter"),
  silk("chevrons", "royal", "orange", "royal", "", "orange"),
  silk("star", "red", "white", "red", "band", "white", "star"),
  silk("triangle", "brown", "turquoise", "turquoise", "", "brown"),
  silk("hoops", "sky", "navy", "navy", "", "sky", "quarter"),
  silk("stripes", "white", "red", "white", "", "red"),
  silk("halves", "orange", "black", "black", "", "orange"),
  silk("diamonds", "purple", "pink", "purple", "", "pink", "quarter"),
  silk("disc", "navy", "orange", "navy", "band", "orange"),
  silk("check", "yellow", "red", "red", "", "yellow"),
  silk("sash", "white", "turquoise", "turquoise", "", "white", "spots"),
  silk("cross", "maroon", "yellow", "yellow", "", "maroon"),
  silk("epaulets", "pink", "royal", "pink", "band", "royal"),
  silk("quarters", "white", "black", "white", "", "black", "quarter"),
  silk("spots", "red", "white", "white", "spots", "red"),
  silk("chevron", "yellow", "purple", "yellow", "", "purple"),
  silk("hoop", "turquoise", "maroon", "turquoise", "", "maroon"),
  silk("stars", "black", "yellow", "yellow", "", "black", "star"),
  silk("braces", "sky", "red", "sky", "", "red"),
  silk("triangle", "royal", "yellow", "yellow", "", "royal"),
];

/** The same name always gets the same silk. */
export function silkForName(name: string): SilkDesign {
  let hash = 7;
  for (const letter of name.trim().toLowerCase()) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  return SILKS[hash % SILKS.length];
}
