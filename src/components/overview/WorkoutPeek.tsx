import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";

type WorkoutRow = { id: string; name: string; track: string; time: string; distance: string; sire?: string; dam?: string; damSire?: string };

function rowsOf(body: unknown): WorkoutRow[] {
  const raw = body && typeof body === "object" ? (body as { records?: unknown }) : {};
  const list = Array.isArray(raw.records) ? raw.records : Array.isArray(body) ? body : [];
  return list
    .map((item): WorkoutRow | null => {
      const row = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
      const id = String(row.id ?? "");
      const name = String(row.name ?? row.horseName ?? "");
      if (!id || !name) return null;
      return {
        id,
        name,
        track: String(row.track ?? ""),
        time: String(row.time ?? ""),
        distance: String(row.distance ?? ""),
        sire: String(row.sire ?? row.sireName ?? ""),
        dam: String(row.dam ?? row.damName ?? ""),
        damSire: String(row.damSire ?? row.dam_sire ?? row.broodmareSire ?? ""),
      };
    })
    .filter((item): item is WorkoutRow => item !== null)
    .slice(0, 4);
}

export default function WorkoutPeek() {
  const [rows, setRows] = useState<WorkoutRow[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    api
      .get<unknown>("/api/racing/published/workouts", { signal: controller.signal, background: true })
      .then((body) => {
        if (!controller.signal.aborted) setRows(rowsOf(body));
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRows([]);
          setError("Workouts couldn't be loaded.");
        }
      });
    return () => controller.abort();
  }, []);

  if (rows === null) {
    return (
      <p className="gd-empty" role="status">
        Loading workouts…
      </p>
    );
  }
  if (error) {
    return (
      <div className="gd-empty">
        <p>{error}</p>
        <Link className="gd-btn" to="/racing-records/workouts">
          Open workouts
        </Link>
      </div>
    );
  }
  if (!rows.length) {
    return (
      <div className="gd-empty">
        <p>No published workouts are listed yet.</p>
        <Link className="gd-btn" to="/workouts">
          Open workouts
        </Link>
      </div>
    );
  }
  return (
    <ul className="gd-focus-list">
      {rows.map((row) => (
        <li key={row.id}>
          <Link to="/racing-records/workouts">
            <strong>{row.name}</strong>
            <HorsePedigreeLine horse={row} />
            <small>{[row.track, row.time, row.distance].filter(Boolean).join(" · ")}</small>
          </Link>
        </li>
      ))}
    </ul>
  );
}
