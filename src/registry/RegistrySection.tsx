import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import HorsePapers from "../components/community/HorsePapers";
import { errorText, type HorseDetail } from "../components/community/api";
import { lockedBreed } from "../care/api";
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
export default function RegistrySection({ horse }: { horse: HorseDetail }) {
  const breed = lockedBreed(horse.breed);
  const [tab, setTab] = useState<Tab>(() => (window.location.hash === "#papers" ? "documents" : "register"));
  const [docs, setDocs] = useState<RegistryDocument[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<RegistryDocument | null>(null);
  const months = ageMonths(horse.foaledYear);

  useEffect(() => {
    if (!breed) return;
    let live = true;
    registryFilings
      .documents(horse.id)
      .then((r) => {
        if (!live) return;
        const wanted = breed === "quarter_horse" ? "Quarter Horse" : "Thoroughbred";
        setDocs((r.documents ?? []).filter((doc) => doc.breed === wanted));
      })
      .catch((e) => live && setError(errorText(e, "Registry documents aren't available right now.")));
    return () => {
      live = false;
    };
  }, [breed, horse.id]);

  const listed = (docs ?? []).filter((doc) => (tab === "transfer" ? isTransfer(doc) : !isTransfer(doc)));

  return (
    <section className="care-card gx-glass" aria-labelledby="reg-title">
      <div>
        <p className="care-kicker">Registry</p>
        <h2 id="reg-title">{breed === "quarter_horse" ? "AQHA" : breed === "thoroughbred" ? "The Jockey Club" : "Registry"}</h2>
      </div>
      <div className="care-tabs" role="tablist" aria-label="Registry">
        {(
          [
            ["register", "Register"],
            ["transfer", "Transfer"],
            ["documents", "Documents"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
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
        <p className="care-note">
          Set this horse to Quarter Horse or Thoroughbred first. AQHA and The Jockey Club are never mixed.{" "}
          <Link to={`/account/horses?edit=${horse.id}`}>Set the breed</Link>
        </p>
      )}
      {breed && tab !== "documents" && (
        <>
          {error && <p className="cm-error" role="alert">{error}</p>}
          {open ? (
            <FilingDraft horse={horse} doc={open} onClose={() => setOpen(null)} />
          ) : docs === null && !error ? (
            <p role="status">Loading…</p>
          ) : listed.length === 0 ? (
            <p className="care-note">No {tab === "transfer" ? "transfer" : "registration"} documents for this registry.</p>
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
  const href = officialUrl(doc.officialLink);
  const email = filingEmail(doc.destination.email);
  const mail = doc.destination.mail && !/unconfirmed/i.test(doc.destination.mail) ? doc.destination.mail : "";
  const warning = deadlineWarning(doc, months);
  const fee = feeLine(doc, months);
  return (
    <article className="reg-doc">
      <h3>{doc.document}</h3>
      <p className="care-note">{doc.category}</p>
      {doc.notes?.[0] && <p>{doc.notes[0]}</p>}
      <p><strong>Who signs. </strong>{doc.whoSigns}</p>
      {doc.attachments.length > 0 && (
        <>
          <p className="care-kicker">Attachments</p>
          <ul>
            {doc.attachments.map((item) => <li key={item}>{item}</li>)}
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
        {doc.destination.portal && href && <p><a href={href}>{doc.destination.portal}</a></p>}
        {doc.destination.portal && !href && <p>{doc.destination.portal}</p>}
        {mail && <p>{mail}</p>}
        {email && <p><a href={`mailto:${email}`}>{email}</a></p>}
      </div>
      <button type="button" className="cm-btn cm-btn-primary" onClick={onStart}>Start filing</button>
    </article>
  );
}
