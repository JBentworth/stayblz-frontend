import { useEffect, useState, type MouseEvent } from "react";
import { useParams } from "react-router-dom";
import { ApiError } from "../../api";
import { loadTemplates, saveTemplate, templateFieldNames } from "./api";
import { FACT_LABELS, type FormTemplate, type KitStrategy, type MappedField } from "./contract";
import "../nominations.css";

const MAIL = ["", "mail", "certified", "registered", "email", "fax"];

export default function FormEditor() {
  const { raceId = "" } = useParams();
  const [template, setTemplate] = useState<FormTemplate | null>(null);
  const [names, setNames] = useState<string[]>([]);
  const [mode, setMode] = useState<"overlay" | "acroform">("overlay");
  const [picked, setPicked] = useState("horseName");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  useEffect(() => {
    if (!raceId) return;
    let gone = false;
    loadTemplates(raceId).then(async (rows) => {
      if (gone) return;
      const next = rows[0] ?? null;
      setTemplate(next);
      if (next?.strategy === "acroform" || next?.strategy === "overlay") setMode(next.strategy);
      if (next?.id) setNames(await templateFieldNames(next.id));
    }).catch((reason) => {
      if (!gone) setError(reason instanceof ApiError ? reason.message : "The template couldn't load.");
    });
    return () => {
      gone = true;
    };
  }, [raceId]);

  function place(event: MouseEvent<HTMLButtonElement>) {
    if (!template) return;
    const box = event.currentTarget.getBoundingClientRect();
    const field: MappedField = {
      key: picked,
      acroName: names[0] ?? "",
      page: 1,
      x: (event.clientX - box.left) / box.width,
      y: (event.clientY - box.top) / box.height,
      size: 12,
    };
    const rest = template.fieldMap.fields.filter((item) => item.key !== picked);
    setTemplate({ ...template, strategy: "overlay", fieldMap: { fields: [...rest, field] } });
  }

  function mapName(acroName: string) {
    if (!template) return;
    const rest = template.fieldMap.fields.filter((item) => item.key !== picked);
    const field: MappedField = { key: picked, acroName, page: 1, x: 0, y: 0, size: 12 };
    setTemplate({ ...template, strategy: "acroform", fieldMap: { fields: [...rest, field] } });
  }

  async function save() {
    if (!template) return;
    setError("");
    try {
      const strategy: KitStrategy = mode === "acroform" ? "acroform" : "overlay";
      await saveTemplate({ ...template, strategy });
      setSaved("Template saved.");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "The template couldn't be saved.");
    }
  }

  if (!template) return <section className="nom"><p className="nom-state">{error || "Loading the form template…"}</p></section>;

  return (
    <section className="nom nom-editor">
      <h1>Form template</h1>
      <div className="nom-choice">
        <button type="button" className="nom-chip" aria-pressed={mode === "overlay"} onClick={() => setMode("overlay")}>Place on the page</button>
        <button type="button" className="nom-chip" aria-pressed={mode === "acroform"} onClick={() => setMode("acroform")}>Map fillable fields</button>
      </div>
      <div className="nom-choice">
        {Object.keys(FACT_LABELS).map((key) => (
          <button key={key} type="button" className="nom-chip" aria-pressed={picked === key} onClick={() => setPicked(key)}>{FACT_LABELS[key]}</button>
        ))}
      </div>
      <div className="nom-choice">
        {MAIL.map((method) => (
          <button key={method || "none"} type="button" className="nom-chip" aria-pressed={template.mailMethod === method} onClick={() => setTemplate({ ...template, mailMethod: method })}>
            {method || "No mail method"}
          </button>
        ))}
      </div>
      {mode === "overlay" ? (
        <button type="button" className="nom-form-page" aria-label="Form page" onClick={place}>
          {template.fieldMap.fields.map((field) => (
            <span key={field.key} className="nom-form-spot" style={{ left: `${field.x * 100}%`, top: `${field.y * 100}%` }}>{FACT_LABELS[field.key] ?? field.key}</span>
          ))}
        </button>
      ) : (
        <div className="nom-block">
          {names.map((name) => (
            <button key={name} type="button" className="nom-chip" aria-pressed={template.fieldMap.fields.some((field) => field.key === picked && field.acroName === name)} onClick={() => mapName(name)}>
              {FACT_LABELS[picked]} → {name}
            </button>
          ))}
        </div>
      )}
      {error ? <p className="nom-state is-error" role="alert">{error}</p> : null}
      {saved ? <p className="nom-state is-paid">{saved}</p> : null}
      <button type="button" className="nom-btn" onClick={() => void save()}>Save template</button>
    </section>
  );
}
