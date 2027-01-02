import { useEffect, useState } from "react";
import HorsePapers from "../components/community/HorsePapers";
import { errorText, type HorseDetail } from "../components/community/api";
import { ApiError } from "../api";
import { lockedBreed } from "../care/api";
import BreedPicker, { type BreedPatch } from "./BreedPicker";
import FilingDraft from "./FilingDraft";
import {
  ageMonths,
  deadlineWarning,
  feeHref,
  feeLine,
  filingEmail,
  officialUrl,
  registryFilings,
  type RegistryDocument,
} from "./api";
import "../care/care.css";

type Tab = "register" | "transfer" | "documents";

const isTransfer = (doc: RegistryDocument) => /transfer/i.test(doc.category);

/** My horses → horse profile → Register, Transfer, and Documents. One registry per breed. */
export default function RegistrySection({ horse, onBreed, documentsOnly = false }: { horse: HorseDetail; onBreed?: (patch: BreedPatch) => void; documentsOnly?: boolean }) {
  const breed = lockedBreed(horse.breed);
  const [tab, setTab] = useState<Tab>(() => (documentsOnly || window.location.hash === "#papers" ? "documents" : "register"));
  const [docs, setDocs] = useState<RegistryDocument[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<RegistryDocument | null>(null);
  const [reload, setReload] = useState(0);
  const months = ageMonths(horse.foaledYear);

  useEffect(() => {
    if (!breed) return;
    let live = true;
    setError("");
    registryFilings
      .documents(horse.id)
      .then((r) => {
        if (!live) return;
        setDocs((r.documents ?? []).filter((doc) => lockedBreed(doc.breed) === breed));
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && (e.status === 404 || e.status === 405)) {
          setDocs([]);
          setError("");
          return;
        }
        setError(errorText(e, "Registry documents aren't available right now."));
      });
    return () => {
      live = false;
    };
  }, [breed, horse.id, reload]);

  const listed = (docs ?? []).filter((doc) => (tab === "transfer" ? isTransfer(doc) : !isTransfer(doc)));

  return (
    <section className="care-card gx-glass reg-card" aria-labelledby="reg-title">
      <div>
        <p className="care-kicker">Registry</p>
        <h2 id="reg-title">{breed === "quarter_horse" ? "AQHA" : breed === "thoroughbred" ? "The Jockey Club" : "Registry"}</h2>
      </div>
      <BreedPicker horse={horse} withConfirm={false} onSaved={(patch) => onBreed?.(patch)} />
      {error && (
        <p className="cm-error" role="alert">
          {error}{" "}
          <button type="button" className="cm-btn" onClick={() => setReload((value) => value + 1)}>Try again</button>
        </p>
      )}
      <div className="cm-seg reg-seg" role="tablist" aria-label="Registry">
        {(
          (documentsOnly
            ? [["documents", "Documents"]]
            : [
                ["register", "Register"],
                ["transfer", "Transfer"],
                ["documents", "Documents"],
              ]) as ["register" | "transfer" | "documents", string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-pressed={tab === id}
            onClick={() => {
              setTab(id);
              setOpen(null);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {!breed && (
        <div className="reg-empty">
          <p>Pick Quarter Horse or Thoroughbred above.</p>
          <p>Start filing shows up here as soon as the registry forms are available. AQHA and The Jockey Club are never mixed.</p>
        </div>
      )}
      {breed && tab !== "documents" && (
        <>
          {open ? (
            <FilingDraft horse={horse} doc={open} onClose={() => setOpen(null)} />
          ) : docs === null && !error ? (
            <ul className="reg-skel" aria-busy="true" aria-label="Loading forms">
              {Array.from({ length: 4 }, (_, index) => <li key={index} />)}
            </ul>
          ) : listed.length === 0 ? (
            <div className="reg-empty">
              <p>No {tab === "transfer" ? "transfer" : "registration"} forms are listed yet.</p>
              <p>When they are, Start filing is the first step on this tab. Papers you already hold stay under Documents.</p>
            </div>
          ) : (
            <ul className="reg-list">
              {listed.map((doc) => (
                <li key={doc.id}>
                  <DocumentCard doc={doc} months={months} onStart={() => setOpen(doc)} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {tab === "documents" && (
        <>
          <p className="care-note">Certificate, bill of sale, health certificate, and Coggins stay with the horse.</p>
          <HorsePapers horseId={horse.id} horseName={horse.name} />
        </>
      )}
    </section>
  );
}

function DocumentCard({ doc, months, onStart }: { doc: RegistryDocument; months: number | null; onStart: () => void }) {
  const destination = doc.destination ?? {};
  const attachments = Array.isArray(doc.attachments) ? doc.attachments : [];
  const href = officialUrl(doc.officialLink);
  const email = filingEmail(destination.email);
  const mail = destination.mail && !/unconfirmed/i.test(destination.mail) ? destination.mail : "";
  const warning = deadlineWarning(doc, months);
  const fee = feeLine(doc);
  return (
    <article className="reg-doc">
      <div className="reg-doc-top">
        <div>
          <p className="care-kicker">{doc.registry}</p>
          <h3>{doc.document}</h3>
          <p className="care-note">{doc.category}</p>
        </div>
        <button type="button" className="cm-btn cm-btn-primary" onClick={onStart}>Start filing</button>
      </div>
      {doc.notes?.[0] && <p>{doc.notes[0]}</p>}
      <p><strong>Who signs. </strong>{doc.whoSigns}</p>
      {attachments.length > 0 && (
        <>
          <p className="care-kicker">Attachments</p>
          <ul>
            {attachments.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </>
      )}
      <p>
        <strong>Fee. </strong>
        {fee === "Check current fee" ? <a href={feeHref(doc.breed)}>Check current fee</a> : <>{fee}. <a href={feeHref(doc.breed)}>Check current fee</a></>}
      </p>
      {warning && <p className="care-note" role="status">{warning}</p>}
      <div className="reg-where">
        <p className="care-kicker">Where to send</p>
        {destination.portal && href && <p><a href={href}>{destination.portal}</a></p>}
        {destination.portal && !href && <p>{destination.portal}</p>}
        {mail && <p>{mail}</p>}
        {email && <p><a href={`mailto:${email}`}>{email}</a></p>}
      </div>
    </article>
  );
}
