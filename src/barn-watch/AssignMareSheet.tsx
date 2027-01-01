import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../api";
import { assignCameraMare, listFoalingPicker } from "./api";
import WatchSheet from "./WatchSheet";
import type { BarnCamera, FoalingPickerMare, MareWatch } from "./types";

export default function AssignMareSheet({
  barnId,
  camera,
  onClose,
  onSaved,
}: {
  barnId: string;
  camera: BarnCamera;
  onClose: () => void;
  onSaved: (mare: MareWatch | null) => void;
}) {
  const [mares, setMares] = useState<FoalingPickerMare[]>([]);
  const [query, setQuery] = useState("");
  const [freeName, setFreeName] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [coverDate, setCoverDate] = useState("");
  const [stallionName, setStallionName] = useState("");
  const [picked, setPicked] = useState<FoalingPickerMare | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void listFoalingPicker(barnId, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setMares(rows);
      })
      .catch((caught) => {
        if (!controller.signal.aborted) setError(caught instanceof ApiError ? caught.message : "The foaling list could not be loaded.");
      });
    return () => controller.abort();
  }, [barnId]);

  const foalingList = mares.filter((row) => row.source === "foaling_list");
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return mares.filter((row) => !needle || row.mareName.toLowerCase().includes(needle));
  }, [mares, query]);

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const mare = await assignCameraMare(barnId, camera.id, {
        memberHorseId: picked?.memberHorseId ?? null,
        pregnancyId: picked?.pregnancyId ?? null,
        mareName: picked?.mareName || freeName,
        stallionName: picked?.stallionName || stallionName,
        coverDate: picked?.coverDate || coverDate,
        dueDate: picked?.dueDate || dueDate,
      });
      onSaved(mare);
      onClose();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The mare could not be assigned.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <WatchSheet
      kicker="Foaling"
      title={`Assign mare · ${camera.name}`}
      onClose={onClose}
      testId="barn-watch-assign-mare"
      footer={
        <button type="button" className="bw-btn" disabled={saving || (!picked && !freeName.trim())} onClick={() => void save()}>
          {saving ? "Saving…" : "Save mare"}
        </button>
      }
    >
      {foalingList.length === 0 ? (
        <p>
          No mares are on the foaling list yet.{" "}
          <Link to="/workspace/reproduction?tab=foaling">Add a mare to your foaling list</Link>
        </p>
      ) : (
        <p className="bw-muted">Foaling list mares are shown first.</p>
      )}
      <label className="bw-field">
        Search mares
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Truge" />
      </label>
      <ul className="bw-mare-picks">
        {shown.map((row) => (
          <li key={`${row.source}-${row.memberHorseId}`}>
            <button
              type="button"
              className={`bw-mare-pick${picked?.memberHorseId === row.memberHorseId ? " is-on" : ""}`}
              onClick={() => {
                setPicked(row);
                setFreeName("");
              }}
            >
              <strong>{row.mareName}</strong>
              <span>
                {row.source === "foaling_list" ? "Foaling list" : "Barn horse"}
                {row.dueDate ? ` · due ${row.dueDate}` : ""}
                {row.stallionName ? ` · ${row.stallionName}` : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <label className="bw-field">
        Mare not in Stayblz yet
        <input
          value={freeName}
          onChange={(event) => {
            setFreeName(event.target.value);
            setPicked(null);
          }}
          placeholder="Type her name"
        />
      </label>
      {!picked ? (
        <>
          <label className="bw-field">
            Cover date
            <input type="date" value={coverDate} onChange={(event) => setCoverDate(event.target.value)} />
          </label>
          <label className="bw-field">
            Due date
            <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
          </label>
          <label className="bw-field">
            Stallion
            <input value={stallionName} onChange={(event) => setStallionName(event.target.value)} />
          </label>
        </>
      ) : null}
      {error ? (
        <p className="bw-error-text" role="alert">
          {error}
        </p>
      ) : null}
    </WatchSheet>
  );
}
