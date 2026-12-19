export default function MissingChips({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="ai-missing" aria-label="Not checked">
      {items.map((item) => (
        <span key={item} className="ai-pill">
          {item}
        </span>
      ))}
    </div>
  );
}
