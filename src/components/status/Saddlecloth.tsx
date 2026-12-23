import type { StatusKind } from "./StatusPage";

/** Cloth and number colours, from the program-number cloths a race crowd knows (4 yellow, 3 blue, 5 green, 6 black…). */
const CLOTH: Record<StatusKind, [cloth: string, number: string]> = {
  "not-found": ["#efbf32", "#1b1e20"],
  restricted: ["#2650a8", "#ffffff"],
  outdated: ["#157a53", "#ffffff"],
  done: ["#157a53", "#ffffff"],
  offline: ["#1b1e20", "#efbf32"],
  server: ["#c4342b", "#ffffff"],
  error: ["#c4342b", "#ffffff"],
  unavailable: ["#90bfe3", "#1d2d54"],
  notice: ["#efbf32", "#1b1e20"],
};

/** The page's code on a saddlecloth, as a horse would carry it. Decoration: the title says the same in words. */
export default function Saddlecloth({ kind, code }: { kind: StatusKind; code: string }) {
  const [cloth, number] = CLOTH[kind];
  const size = code.length <= 3 ? 86 : code.length <= 5 ? 62 : 50;
  return (
    <svg className="status-cloth" viewBox="0 0 200 134" aria-hidden="true" focusable="false">
      <path d="M16 6H184Q189 6 189.5 11L196 108Q196.5 114 191 115.5Q150 127 100 127Q50 127 9 115.5Q3.5 114 4 108L10.5 11Q11 6 16 6Z" fill={cloth} stroke="#ffffff24" />
      <path d="M22 16H178L184.5 104Q148 116 100 116Q52 116 15.5 104Z" fill="none" stroke={number} strokeWidth="2.5" />
      <text x="100" y={67 + size * 0.35} fill={number} fontSize={size} textAnchor="middle">
        {code}
      </text>
    </svg>
  );
}
