import type { RegAngle } from "./registrationPhotoStore";

type Angle = RegAngle | "three-quarter";

const STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.25,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

/** Hairline registration-view marks. Same stroke on every angle, light and dark. */
export default function PhotoAngleIcon({ angle }: { angle: Angle }) {
  return (
    <svg className="reg-angle-icon" viewBox="0 0 48 48" aria-hidden="true">
      <rect x="5.5" y="5.5" width="37" height="37" rx="8" {...STROKE} />
      {angle === "front" && <FrontMark />}
      {angle === "rear" && <RearMark />}
      {angle === "left" && <SideMark />}
      {angle === "right" && <SideMark flip />}
      {angle === "three-quarter" && <ThreeQuarterMark />}
    </svg>
  );
}

function FrontMark() {
  return (
    <g {...STROKE}>
      <path d="M19.2 17.4 20.4 13.2 22.6 17" />
      <path d="M28.8 17.4 27.6 13.2 25.4 17" />
      <path d="M19.4 17.8c.2 4.8 1.8 7.6 4.6 7.6s4.4-2.8 4.6-7.6" />
      <path d="M21.2 25.8h5.6" />
      <path d="M20.4 26.2c.2 2.2 1.4 3.4 3.6 3.4s3.4-1.2 3.6-3.4" />
      <path d="M21.6 29.8v5.6" />
      <path d="M26.4 29.8v5.6" />
    </g>
  );
}

function RearMark() {
  return (
    <g {...STROKE}>
      <path d="M24 13.6c1.8 1.6 2.2 3.6 1.2 5.6" />
      <path d="M17.4 23.2c0-3.2 2.8-5.4 6.6-5.4s6.6 2.2 6.6 5.4c0 3.4-2.8 5.8-6.6 5.8s-6.6-2.4-6.6-5.8z" />
      <path d="M20.2 28.8v6.6" />
      <path d="M27.8 28.8v6.6" />
    </g>
  );
}

function SideMark({ flip }: { flip?: boolean }) {
  return (
    <g {...STROKE} transform={flip ? "translate(48 0) scale(-1 1)" : undefined}>
      <path d="M30.8 16.6c-1.2-1.8-3.2-2.4-4.8-1.4" />
      <path d="M26.6 14.4 27.4 12.2 29 14.6" />
      <path d="M26.2 16.2c-1.6 1.2-2.4 3-2.2 4.8" />
      <path d="M24.2 21.2H16.4c-1.4 0-2.4 1.1-2.4 2.5v2.8h16.8" />
      <path d="M30.8 26.5c1.2-1.4 1.6-3.2 1.1-4.8" />
      <path d="M14 22.4c-1.5.5-2.3 1.8-2.1 3.3" />
      <path d="M16.2 26.5v6.4" />
      <path d="M20.4 26.5v6.4" />
      <path d="M25.6 26.5v6.4" />
      <path d="M29.4 26.5v6.4" />
    </g>
  );
}

function ThreeQuarterMark() {
  return (
    <g {...STROKE}>
      <path d="M18.4 17.6 19.6 13.6 21.6 17.2" />
      <path d="M27.2 16.8 28.8 13.4 30.4 17.2" />
      <path d="M18.6 18c.4 4.4 2.2 7 5.4 7.6 3.4.6 6.4-1.4 7.4-4.8" />
      <path d="M21.2 26.4c1.8 1.4 4.4 1.6 6.4.4" />
      <path d="M21.6 28.6v6.2" />
      <path d="M27.4 28.8v6" />
    </g>
  );
}
