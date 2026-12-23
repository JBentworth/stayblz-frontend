import { createContext, useContext, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { BODY, CAPS, DYES, SILKS, SLEEVES, silkForName, type SilkDesign } from "./silkPatterns";
import "./silks.css";

const TORSO = "M43 42L53 37.5Q60 42 67 37.5L77 42Q83 45 84 52L82 118Q60 122 38 118L36 52Q37 45 43 42Z";
const ARMS =
  "M43 42Q32 45 27 56Q19 78 16 101Q22 105 29 104Q33 86 37.5 74L36 52ZM77 42Q88 45 93 56Q101 78 104 101Q98 105 91 104Q87 86 82.5 74L84 52Z";
const DOME = "M45 26Q45 8 60 8Q75 8 75 26Q60 21 45 26Z";
const PEAK = "M44 25.5Q60 19 76 25.5Q79 28.5 77.5 30Q60 23.5 42.5 30Q41 28.5 44 25.5Z";

/** One set of silks: cap and jacket. `null` = an empty hook. Always decoration. */
export function Silk({ design }: { design: SilkDesign | null }) {
  const id = `sk${useId().replace(/:/g, "")}`;
  return (
    <svg className="sk" viewBox="10 -10 100 136" aria-hidden="true" focusable="false">
      <path className="sk-hook" d={design ? "M60 -10V10" : "M60 -10V34M42 50Q60 26 78 50"} />
      {design && (
        <>
          <clipPath id={`${id}t`}>
            <path d={TORSO} />
          </clipPath>
          <clipPath id={`${id}a`}>
            <path d={ARMS} />
          </clipPath>
          <clipPath id={`${id}c`}>
            <path d={DOME} />
          </clipPath>
          <g clipPath={`url(#${id}a)`}>
            <path d="M0 0h120v130H0z" fill={DYES[design.sleeves]} />
            <path d={SLEEVES[design.sleevePattern]} fill={DYES[design.mark]} />
            <path d="M16 97l14 3-1 6-15-3zM104 97l-14 3 1 6 15-3z" fill={DYES[design.cap]} />
          </g>
          <g clipPath={`url(#${id}t)`}>
            <path d="M0 0h120v130H0z" fill={DYES[design.body]} />
            <path d={BODY[design.pattern]} fill={DYES[design.mark]} />
            <path className="sk-fold" d="M36 48Q41 80 38 120L34 120V48ZM84 48Q79 80 82 120L86 120V48ZM59.4 40h1.2v82h-1.2z" />
          </g>
          <path d="M53 37.5Q60 42 67 37.5L66 33.5Q60 37.5 54 33.5Z" fill={DYES[design.cap]} />
          <g clipPath={`url(#${id}c)`}>
            <path d="M0 0h120v40H0z" fill={DYES[design.cap]} />
            <path d={CAPS[design.capPattern]} fill={DYES[design.cap === design.body ? design.mark : design.body]} />
          </g>
          <path d={PEAK} fill={DYES[design.cap]} />
          <path d={PEAK} className="sk-fold" />
        </>
      )}
    </svg>
  );
}

/** The hook with a name tag: `null` = none, "" = still empty. Pages set it with `useNameTag`. */
export const NameTagContext = createContext<(name: string | null) => void>(() => undefined);
export function useNameTag(name: string | null) {
  const set = useContext(NameTagContext);
  useEffect(() => {
    set(name);
  }, [set, name]);
}

const COLUMNS = 5;
/** Third in the second row on a wide screen, and the middle of the single row on a phone. */
const NAMED = 7;
const PHONE = 15;

/**
 * The colours room: rows of jockeys' silks on their hooks, beside the log in form (a single row above it on phones).
 * Every visit starts at a different place, and now and then one set is swapped for another. It stops while someone is
 * typing, under reduced motion, in a hidden tab, and after a dozen swaps.
 */
export function SilksWall({ name, className = "" }: { name: string | null; className?: string }) {
  const wall = useRef<HTMLDivElement>(null);
  const [start] = useState(() => Math.floor(Math.random() * SILKS.length));
  const [count, setCount] = useState(COLUMNS * 6);
  const [swaps, setSwaps] = useState<Record<number, { design: SilkDesign; at: number }>>({});
  const [tag, setTag] = useState(name);
  // The tag follows the typing after a short pause, so the silk doesn't flicker with every letter.
  useEffect(() => {
    if (name === null || tag === null) return setTag(name);
    const timer = window.setTimeout(() => setTag(name), 260);
    return () => window.clearTimeout(timer);
  }, [name, tag]);

  useEffect(() => {
    const element = wall.current;
    if (!element || !("ResizeObserver" in window)) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!width || !height) return;
      // One place is as wide as a column and 1.1 times as high (silks.css: the drawing is 82% of it).
      setCount(height < 200 ? PHONE : Math.min(80, COLUMNS * Math.ceil(height / ((width / COLUMNS) * 1.1) + 0.3)));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let left = 12;
    const timer = window.setInterval(() => {
      const busy = document.activeElement?.matches("input, select, textarea");
      if (busy || document.visibilityState !== "visible") return;
      const place = Math.floor(Math.random() * count);
      if (place === NAMED) return;
      setSwaps((now) => ({ ...now, [place]: { design: SILKS[Math.floor(Math.random() * SILKS.length)], at: Date.now() } }));
      if (--left <= 0) window.clearInterval(timer);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [count]);

  return (
    <div className={`sk-wall ${className}`.trim()} ref={wall} aria-hidden="true">
      <div className="sk-rails" style={{ "--sk-columns": COLUMNS } as CSSProperties}>
        {Array.from({ length: count }, (_, i) => {
          const named = i === NAMED && tag !== null;
          const design = named ? (tag?.trim() ? silkForName(tag) : null) : (swaps[i]?.design ?? SILKS[(start + i) % SILKS.length]);
          return (
            <span className={`sk-place${named ? " is-named" : ""}`} key={i}>
              <span className={swaps[i] && !named ? "sk-hang is-new" : "sk-hang"} key={named ? "tag" : (swaps[i]?.at ?? 0)}>
                <Silk design={design} />
              </span>
              {named && <b className="sk-tag">{tag?.trim() || "Your name"}</b>}
            </span>
          );
        })}
      </div>
    </div>
  );
}
