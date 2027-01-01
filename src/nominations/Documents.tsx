import { useEffect, useRef, useState } from "react";
import { ApiError, nominationsApi, type NomDocument } from "./api";
import { fmtDay } from "../appTime";
import { siteName } from "./format";

function kindLabel(kind: string): string {
  if (kind === "nomination_form" || kind === "official_form") return "Official form";
  if (kind === "conditions") return "Conditions";
  if (kind === "payment_form") return "Payment form";
  if (kind === "filled_form" || kind === "copy") return "Your copy";
  if (kind === "receipt") return "Receipt";
  if (kind === "check_photo") return "Check photo";
  return kind.replaceAll("_", " ") || "Document";
}

function provenance(doc: NomDocument): string {
  const when = doc.fetchedOn ? fmtDay(doc.fetchedOn) : "";
  return ["As published, verify with the track", doc.sourceLabel, when].filter(Boolean).join(" · ");
}

function DocRow({ doc, onDelete }: { doc: NomDocument; onDelete?: () => void }) {
  return (
    <li className="nom-doc">
      <div>
        <p className="nom-horse">{doc.title}</p>
        <p className="nom-meta">{kindLabel(doc.kind)}</p>
        <p className="nom-verify">{provenance(doc)}</p>
      </div>
      <div className="nom-row-actions">
        {doc.viewUrl ? (
          <a className="nom-btn nom-btn-quiet" href={doc.viewUrl} target="_blank" rel="noreferrer">
            View
          </a>
        ) : null}
        {doc.downloadUrl ? (
          <a className="nom-btn nom-btn-quiet" href={doc.downloadUrl} download>
            Download
          </a>
        ) : null}
        {onDelete ? (
          <button type="button" className="nom-btn nom-btn-quiet" onClick={onDelete}>
            Delete
          </button>
        ) : null}
      </div>
    </li>
  );
}

export function RacePaperwork({ raceId, formUrl = "" }: { raceId: string; formUrl?: string }) {
  const [docs, setDocs] = useState<NomDocument[] | null>(null);
  const [error, setError] = useState("");
  const official = formUrl.trim();

  useEffect(() => {
    let live = true;
    nominationsApi
      .raceDocuments(raceId)
      .then((rows) => {
        if (live) setDocs(rows);
      })
      .catch((reason) => {
        if (live) setError(reason instanceof ApiError ? reason.message : "Paperwork couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [raceId]);

  return (
    <section className="nom-card gx-glass" aria-labelledby="nom-paperwork">
      <h2 id="nom-paperwork">Paperwork</h2>
      {error ? <p className="nom-error" role="alert">{error}</p> : null}
      {docs && !docs.length && official ? (
        <p className="nom-lead">
          <a className="nom-link" href={official} target="_blank" rel="noreferrer">Official form · {siteName(official)}</a>
        </p>
      ) : null}
      {docs && !docs.length && !official ? <p className="nom-lead">No official forms are saved for this race yet.</p> : null}
      <ul className="nom-docs">
        {(docs ?? []).map((doc) => (
          <DocRow key={doc.id} doc={doc} />
        ))}
      </ul>
    </section>
  );
}

export function YourCopies({ horseId, raceId, horseName }: { horseId: string; raceId: string; horseName?: string }) {
  const [docs, setDocs] = useState<NomDocument[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!horseId.trim() || !raceId.trim()) {
      setDocs([]);
      return;
    }
    let live = true;
    nominationsApi
      .horseDocuments(horseId, raceId)
      .then((rows) => {
        if (live) setDocs(rows);
      })
      .catch((reason) => {
        if (live) setError(reason instanceof ApiError ? reason.message : "Your copies couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [horseId, raceId]);

  async function add(list: FileList | null, kind: "check_photo" | "filled_form") {
    const picked = list?.[0];
    if (!picked || busy) return;
    setBusy(true);
    setError("");
    try {
      const saved = await nominationsApi.saveHorseDocument(horseId, raceId, picked, kind);
      setDocs((current) => [...(current ?? []), saved]);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "That copy couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setError("");
    try {
      await nominationsApi.deleteHorseDocument(horseId, raceId, id);
      setDocs((current) => (current ?? []).filter((doc) => doc.id !== id));
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "That copy couldn't be removed.");
    }
  }

  return (
    <div className="nom-copies">
      <p className="nom-horse">{horseName ? `Your copies · ${horseName}` : "Your copies"}</p>
      <div className="nom-row-actions">
        <button type="button" className="nom-btn nom-btn-quiet" onClick={() => camera.current?.click()} disabled={busy}>
          {busy ? "Saving…" : "Take a photo"}
        </button>
        <button type="button" className="nom-btn nom-btn-quiet" onClick={() => file.current?.click()} disabled={busy}>
          Choose a file
        </button>
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(event) => void add(event.target.files, "check_photo")} />
        <input ref={file} type="file" accept="image/*,application/pdf" hidden onChange={(event) => void add(event.target.files, "filled_form")} />
      </div>
      <ul className="nom-docs">
        {(docs ?? []).map((doc) => (
          <DocRow key={doc.id} doc={doc} onDelete={() => void remove(doc.id)} />
        ))}
      </ul>
      {docs && !docs.length ? <p className="nom-meta">No copies saved for this race yet.</p> : null}
      {error ? <p className="nom-error" role="alert">{error}</p> : null}
    </div>
  );
}

export function AdminRaceDocuments({ raceId, formUrl }: { raceId: string; formUrl?: string }) {
  const [docs, setDocs] = useState<NomDocument[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const file = useRef<HTMLInputElement>(null);

  function reload() {
    nominationsApi
      .raceDocuments(raceId)
      .then(setDocs)
      .catch((reason) => setError(reason instanceof ApiError ? reason.message : "Documents couldn't be loaded."));
  }

  useEffect(() => {
    reload();
  }, [raceId]);

  async function upload(list: FileList | null) {
    const picked = list?.[0];
    if (!picked || busy) return;
    setBusy(true);
    setError("");
    try {
      await nominationsApi.saveRaceDocument(raceId, { file: picked, title: picked.name });
      setNote("Saved on this race.");
      reload();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "That file couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function fromLink() {
    if (!formUrl || busy) return;
    setBusy(true);
    setError("");
    try {
      await nominationsApi.saveRaceDocument(raceId, { sourceUrl: formUrl, title: "Official form" });
      setNote("Saved a copy from the official link.");
      reload();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "That link couldn't be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="nom-copies">
      <p className="nom-horse">Paperwork</p>
      <ul className="nom-docs">
        {(docs ?? []).map((doc) => (
          <DocRow
            key={doc.id}
            doc={doc}
            onDelete={() => {
              void nominationsApi.deleteRaceDocument(raceId, doc.id).then(reload).catch((reason) => {
                setError(reason instanceof ApiError ? reason.message : "That document couldn't be removed.");
              });
            }}
          />
        ))}
      </ul>
      <div className="nom-row-actions">
        <button type="button" className="nom-btn nom-btn-quiet" onClick={() => file.current?.click()} disabled={busy}>
          {busy ? "Saving…" : "Upload a document"}
        </button>
        <button type="button" className="nom-btn nom-btn-quiet" onClick={() => void fromLink()} disabled={busy || !formUrl}>
          Save copy from official link
        </button>
        <input ref={file} type="file" accept="image/*,application/pdf" hidden onChange={(event) => void upload(event.target.files)} />
      </div>
      {note ? <p role="status">{note}</p> : null}
      {error ? <p className="nom-error" role="alert">{error}</p> : null}
    </div>
  );
}
