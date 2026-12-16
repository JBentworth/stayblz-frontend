import { Link } from "react-router-dom";

/** My schedule, Calendar, and the Stakes directory. One tap between them. */
export default function NominationsViews({ current }: { current: "schedule" | "calendar" | "stakes" }) {
  const item = (id: "schedule" | "calendar" | "stakes", to: string, label: string) => (
    <Link className="nom-chip" to={to} aria-current={current === id ? "page" : undefined}>
      {label}
    </Link>
  );
  return (
    <div className="nom-chips" role="group" aria-label="Nominations">
      {item("schedule", "/nominations", "My schedule")}
      {item("calendar", "/nominations/calendar", "Calendar")}
      {item("stakes", "/nominations?view=stakes", "Stakes")}
    </div>
  );
}
