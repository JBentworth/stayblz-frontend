import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { StayblzLoading } from "../StartupLoader";

type WorkoutRow = { id: string; name: string; track: string; time: string; distance: string };

function rowsOf(body: unknown, limit: number): WorkoutRow[] {
  const raw = body && typeof body === "object" ? (body as { records?: unknown }) : {};
  const list = Array.isArray(raw.records) ? raw.records : Array.isArray(body) ? body : [];
  return list
    .map((item) => {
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
      };
    })
    .filter((item): item is WorkoutRow => item !== null)
    .slice(0, limit);
}

export default function WorkoutPeek({ limit = 4, crest = false }: { limit?: number; crest?: boolean }) {
  const [rows, setRows] = useState<WorkoutRow[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    api
      .get<unknown>("/api/racing/published/workouts", { signal: controller.signal })
      .then((body) => {
        if (!controller.signal.aborted) setRows(rowsOf(body, limit));
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRows([]);
          setError("Workouts couldn't be loaded.");
        }
      });
    return () => controller.abort();
  }, [limit]);

  if (rows === null) {
    return crest ? <StayblzLoading label="Loading workouts…" /> : (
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
            <small>{[row.track, row.time, row.distance].filter(Boolean).join(" · ")}</small>
          </Link>
        </li>
      ))}
    </ul>
  );
}
