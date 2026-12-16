import { useEffect, useState, type PointerEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError } from "../../api";
import { loadTemplate, saveTemplate } from "./api";
import type { FormTemplate, PayField } from "./contract";
import "../nominations.css";

const FACTS = ["horseName", "ownerName", "amount", "deadline", "sire"] as const;

/** Place fields on a flat form, or map names on a fillable form. */
export default function FormEditor() {
  const { raceId = "" } = useParams();
  const [template, setTemplate] = useState<FormTemplate | null>(null);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    let live = true;
    loadTemplate(raceId)
      .then((next) => {
        if (!live) return;
        setTemplate(next);
        setSelected(next.fields[0]?.id ?? "");
      })
      .catch((reason) => {
        if (live) setError(reason instanceof ApiError ? reason.message : "The form template couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [raceId]);

  function place(event: PointerEvent<HTMLDivElement>) {
    if (!template || template.kind !== "flat" || !selected) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.min(0.85, Math.max(0, (event.clientX - rect.left) / rect.width));
    const y = Math.min(0.9, Math.max(0, (event.clientY - rect.top) / rect.height));
    setTemplate({
      ...template,
      fields: template.fields.map((field) => (field.id === selected ? { ...field, x, y } : field)),
    });
  }

  function mapField(id: string, key: string) {
    setTemplate((current) =>
      current
        ? { ...current, fields: current.fields.map((field) => (field.id === id ? { ...field, key, label: key } : field)) }
        : current,
    );
  }

  async function save() {
    if (!template) return;
    setError("");
    try {
      await saveTemplate(template);
      setNote("Saved.");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "The template couldn't be saved.");
    }
  }

  if (!template) return <p className="nom-wait">{error || "Loading the form…"}</p>;

  return (
    <div className="nom nom-payflow">
      <header className="nom-head">
        <p className="nom-kicker">Admin</p>
        <h1>Form template</h1>
        <Link className="nom-btn nom-btn-quiet" to="/admin/nominations">Back to nominations</Link>
      </header>
      <div className="nom-chips" role="group" aria-label="Form kind">
        <button type="button" className="nom-chip" aria-pressed={template.kind === "flat"} onClick={() => setTemplate({ ...template, kind: "flat" })}>
          Place on the page
        </button>
        <button type="button" className="nom-chip" aria-pressed={template.kind === "fillable"} onClick={() => setTemplate({ ...template, kind: "fillable" })}>
          Map fillable fields
        </button>
      </div>
      {template.kind === "flat" ? (
        <section className="nom-card gx-glass">
          <h2>Place fields</h2>
          <div className="nom-chips">
            {template.fields.map((field) => (
              <button key={field.id} type="button" className="nom-chip" aria-pressed={selected === field.id} onClick={() => setSelected(field.id)}>
                {field.label}
              </button>
            ))}
          </div>
          <div className="nom-form-page" onPointerDown={place} role="application" aria-label="Form page. Tap to place the selected field.">
            {template.fields.map((field) => (
              <span key={field.id} className={`nom-form-spot${selected === field.id ? " is-on" : ""}`} style={{ left: `${field.x * 100}%`, top: `${field.y * 100}%`, width: `${field.w * 100}%` }}>
                {field.label}
              </span>
            ))}
          </div>
        </section>
      ) : (
        <section className="nom-card gx-glass">
          <h2>Field mapping</h2>
          <ul className="nom-list">
            {template.fields.map((field) => (
              <li key={field.id} className="nom-card">
                <p className="nom-horse">{field.label}</p>
                <div className="nom-chips">
                  {FACTS.map((fact) => (
                    <button key={fact} type="button" className="nom-chip" aria-pressed={field.key === fact} onClick={() => mapField(field.id, fact)}>
                      {fact}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <button type="button" className="nom-btn" onClick={() => void save()}>Save template</button>
      {note ? <p role="status">{note}</p> : null}
      {error ? <p className="nom-error" role="alert">{error}</p> : null}
    </div>
  );
}

export type { PayField };
