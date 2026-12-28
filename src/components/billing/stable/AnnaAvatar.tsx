/** Anna's mark: a warm barn-office portrait circle used on chat, confirm cards, and prompts. */
export default function AnnaAvatar({ size = 40 }: { size?: number }) {
  return (
    <span className="anna-avatar" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 40 40" width={size} height={size} focusable="false">
        <circle cx="20" cy="20" r="20" fill="#1d3a2c" />
        <circle cx="20" cy="16" r="7" fill="#f3d2b3" />
        <path d="M8 34c2.4-7 7-10 12-10s9.6 3 12 10" fill="#c9a27a" />
        <path d="M12 14c1.5-6 14.5-6 16 0" fill="#3b2416" />
      </svg>
    </span>
  );
}
