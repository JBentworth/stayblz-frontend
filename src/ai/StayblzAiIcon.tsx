import { useId } from "react";

/**
 * Stayblz AI mark: a frosted rounded square, a four-point sparkle, a small plus, and an open dot.
 * The stroke follows the teal-to-blue accent. It is not a flat green badge.
 */
export default function StayblzAiIcon({ size = 34 }: { size?: number }) {
  const raw = useId().replace(/:/g, "");
  const gradient = `stayblz-ai-${raw}`;
  return (
    <svg className="stayblz-ai-icon" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gradient} x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="var(--gx-accent, #0d9f74)" />
          <stop offset="1" stopColor="var(--gx-accent-2, #3b6cf6)" />
        </linearGradient>
      </defs>
      <rect className="stayblz-ai-frame" x="1.25" y="1.25" width="29.5" height="29.5" rx="11" />
      <g fill="none" stroke={`url(#${gradient})`} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 8.2 17.15 14.2 23.2 16 17.15 17.8 16 23.8 14.85 17.8 8.8 16 14.85 14.2Z" />
        <path d="M24.1 6.6v2.8M22.7 8h2.8" />
        <circle cx="8.4" cy="23.7" r="1.15" />
      </g>
    </svg>
  );
}
