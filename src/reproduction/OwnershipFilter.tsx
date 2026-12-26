import type { OwnershipFilter as Filter } from "./ownership";

const OPTIONS: { id: Filter; label: string }[] = [
  { id: "all", label: "All Mares" },
  { id: "stable", label: "Our Mares" },
  { id: "client", label: "Client Mares" },
];

export default function OwnershipFilter({
  value,
  onChange,
}: {
  value: Filter;
  onChange: (next: Filter) => void;
}) {
  return (
    <div className="rp-own-filter" role="tablist" aria-label="Mare ownership">
      {OPTIONS.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={value === item.id}
          className={`rp-tab${value === item.id ? " is-on" : ""}`}
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
