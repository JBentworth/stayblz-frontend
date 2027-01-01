import { useState } from "react";
import { Link } from "react-router-dom";
import { foalingBarLabel, foalingListPath } from "./foalingCopy";
import type { MareWatch } from "./types";

function showDay(value: string | null) {
  if (!value) return "Not set";
  const day = value.slice(0, 10);
  const date = new Date(`${day}T12:00:00`);
  if (Number.isNaN(date.getTime())) return day;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function FoalingBar({
  mare,
  cameraName,
  mode,
  foalingListEmpty,
  canManage,
  compact = false,
  onAssign,
  onLogSign,
  onMarkFoaled,
}: {
  mare: MareWatch | null;
  cameraName: string;
  mode: string;
  foalingListEmpty: boolean;
  canManage: boolean;
  compact?: boolean;
  onAssign?: () => void;
  onLogSign?: () => void;
  onMarkFoaled?: () => void;
}) {
  const [open, setOpen] = useState(false);
  if (mode !== "foaling" && !mare?.mareName) return null;
  const label = foalingBarLabel(mare, cameraName, mode, foalingListEmpty);
  const assigned = Boolean(mare?.mareName);

  return (
    <div className={`bw-foal-bar${compact ? " is-compact" : ""}${open ? " is-open" : ""}`} data-testid="barn-watch-foaling-bar">
      <button type="button" className="bw-foal-bar-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <span>{label}</span>
        <span className="bw-foal-bar-caret">{open ? "Hide" : "Foaling"}</span>
      </button>
      {open ? (
        <div className="bw-foal-card">
          {assigned && mare ? (
            <>
              <p>
                Cover {showDay(mare.coverDate)} · Due {showDay(mare.dueDate)}
                {mare.dueWindowStart && mare.dueWindowEnd ? ` · Window ${showDay(mare.dueWindowStart)}–${showDay(mare.dueWindowEnd)}` : ""}
              </p>
              <p>Stallion {mare.stallionName || "not set"}</p>
              {mare.previousFoalings.length ? (
                <ul>
                  {mare.previousFoalings.map((row, index) => (
                    <li key={`${row.foaledAt ?? "foal"}-${index}`}>
                      Previous foaling {showDay(row.foaledAt)} {row.foalSex || ""} {row.foalColor || ""}
                      {row.gestationDays != null ? ` · ${row.gestationDays} days` : ""}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="bw-muted">No previous foaling on this mare's record.</p>
              )}
              <p>
                Signs: {mare.signs?.waxing ? "waxing" : "no waxing"}
                {mare.signs?.baggingUp ? " · bagging up" : ""}
                {mare.signs?.udderScore != null ? ` · udder ${mare.signs.udderScore}` : ""}
                {mare.signs?.tailheadRelaxation != null ? ` · tail ${mare.signs.tailheadRelaxation}` : ""}
                {mare.signs?.milkCalciumPpm != null ? ` · Ca ${mare.signs.milkCalciumPpm}` : ""}
                {mare.signs?.milkPh != null ? ` · pH ${mare.signs.milkPh}` : ""}
              </p>
              <div className="bw-foal-actions">
                {canManage ? (
                  <button type="button" className="bw-btn" onClick={onLogSign}>
                    Log a sign
                  </button>
                ) : null}
                {canManage ? (
                  <button type="button" className="bw-btn-quiet" onClick={onMarkFoaled}>
                    Mark foaled
                  </button>
                ) : null}
                <Link className="bw-btn-quiet" to={foalingListPath(mare)}>
                  Open foaling record
                </Link>
                {canManage && onAssign ? (
                  <button type="button" className="bw-btn-quiet" onClick={onAssign}>
                    Assign mare
                  </button>
                ) : null}
              </div>
            </>
          ) : (
            <div className="bw-foal-actions">
              <Link className="bw-btn" to="/workspace/reproduction?tab=foaling">
                {foalingListEmpty ? "Add a mare to your foaling list" : "Assign a mare from your foaling list"}
              </Link>
              {canManage && onAssign ? (
                <button type="button" className="bw-btn-quiet" onClick={onAssign}>
                  Assign mare
                </button>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
