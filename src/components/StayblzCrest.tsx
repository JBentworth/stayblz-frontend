/** Stayblz horse crest, the same mark as the startup screen and header logo. */
export default function StayblzCrest({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M24 3 42 10v15c0 10-10 17-18 20C16 42 6 35 6 25V10L24 3Z" stroke="currentColor" strokeWidth="1.4" />
      <path d="M15 34c1-8 6-9 8-14l-7 3-2-3 8-7 1-5 5 5c7 4 9 12 8 21H15Z" fill="currentColor" />
      <path className="sb-crest-cut" d="m25 14 5 4-4 3M13 38h23" strokeWidth="1.5" />
      <circle className="sb-crest-cut" cx="24.5" cy="16.5" r="1" />
    </svg>
  );
}
