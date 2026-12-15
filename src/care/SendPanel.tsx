import { useEffect, useState, type FormEvent } from "react";
import { community, errorText, type Person } from "../components/community/api";
import { papers, type HorsePaper } from "../components/community/papers";
import { ACCESS_LABEL, PROVIDER_LABEL, RECORD_LABEL, care, sendAccess, type CareAccess, type CareRecord, type ClaimStatus, type DefaultPayer, type ProviderType } from "./api";

/** Send the horse to a trainer, vet or farrier. A pending claim can only grant View only. */
export default function SendPanel({
  horseId,
  horseName,
  ownership,
  frozen = false,
  onClaim,
}: {
  horseId: string;
  horseName: string;
  ownership: ClaimStatus;
  frozen?: boolean;
  onClaim?: () => void;
}) {
  const [providerType, setProviderType] = useState<ProviderType>("trainer");
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [providerId, setProviderId] = useState("");
  const [picked, setPicked] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const grant = sendAccess(ownership, frozen);
  const [access, setAccess] = useState<CareAccess>("view");
  const [payer, setPayer] = useState<DefaultPayer>("owner");
  const [list, setList] = useState<HorsePaper[]>([]);
  const [paperIds, setPaperIds] = useState<string[]>([]);
  const [records, setRecords] = useState<CareRecord[]>([]);
  const [recordIds, setRecordIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [sentNote, setSentNote] = useState("");

  useEffect(() => {
    let live = true;
    papers.list(horseId).then((r) => live && setList(r.papers)).catch(() => live && setList([]));
    care.records(horseId).then((r) => live && setRecords(Array.isArray(r.records) ? r.records : [])).catch(() => live && setRecords([]));
    return () => {
      live = false;
    };
  }, [horseId]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setPeople([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      community
        .people({ q, page: 1 }, controller.signal)
        .then((r) => setPeople(r.people.filter((p) => !p.me)))
        .catch(() => setPeople([]));
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  function togglePaper(id: string) {
    setPaperIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }
  function toggleRecord(id: string) {
    setRecordIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setLink(null);
    setText(null);
    setSentNote("");
    try {
      const result = await care.send(horseId, {
        providerType,
        providerId: providerId || undefined,
        email: providerId ? "" : email.trim(),
        phone: providerId ? "" : phone.trim(),
        access,
        paperIds,
        recordIds,
        defaultPayer: payer,
      });
      setLink(result.link);
      setText(result.suggestedText);
      if (!result.link) setSentNote(`${picked || "They"} will see this in their invites. Stayblz does not email or text it.`);
    } catch (e) {
      setError(errorText(e, "This couldn't be sent."));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  if (grant.allowed.length === 0) {
    return (
      <section className="care-card gx-glass" aria-labelledby="care-send-title">
        <div>
          <p className="care-kicker">{horseName}</p>
          <h2 id="care-send-title">Send to trainer, vet or farrier</h2>
        </div>
        <p className="care-note" role="status">{grant.note}</p>
        {ownership === "unverified" && onClaim && (
          <button type="button" className="cm-btn cm-btn-primary" onClick={onClaim}>Start ownership claim</button>
        )}
      </section>
    );
  }

  return (
    <form className="care-card gx-glass" onSubmit={(e) => void submit(e)}>
      <div>
        <p className="care-kicker">{horseName}</p>
        <h2>Send to trainer, vet or farrier</h2>
      </div>
      {grant.note ? <p className="care-note" role="status">{grant.note}</p> : <p className="care-note">Choose who should have this horse, and what they can do.</p>}
      <div className="care-pick">
        <p className="care-kicker">Who</p>
        <div className="care-seg" role="group" aria-label="Who">
          {(Object.keys(PROVIDER_LABEL) as ProviderType[]).map((value) => (
            <button key={value} type="button" aria-pressed={providerType === value} onClick={() => setProviderType(value)}>
              {PROVIDER_LABEL[value]}
            </button>
          ))}
        </div>
      </div>
      <label className="cm-field">
        <span>Search Stayblz</span>
        <input value={query} onChange={(e) => { setQuery(e.target.value); setProviderId(""); setPicked(""); }} placeholder="Name" aria-label="Search Stayblz users" />
      </label>
      {people.length > 0 && (
        <ul className="care-timeline">
          {people.slice(0, 5).map((person) => (
            <li key={person.id}>
              <button
                type="button"
                className="care-person"
                aria-pressed={providerId === person.id}
                onClick={() => { setProviderId(person.id); setPicked(person.name); setEmail(""); setPhone(""); }}
              >
                <strong>{person.name}</strong>
                <small>{person.headline}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!providerId && (
        <div className="care-row two">
          <label className="cm-field">
            <span>Or email</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
          </label>
          <label className="cm-field">
            <span>Or phone</span>
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" />
          </label>
        </div>
      )}
      {picked && <p className="care-note" role="status">Sending to {picked}.</p>}
      <div className="care-pick">
        <p className="care-kicker">Access</p>
        <div className="care-levels" role="group" aria-label="Access">
          {(Object.keys(ACCESS_LABEL) as CareAccess[]).map((value) => {
            const locked = !grant.allowed.includes(value);
            return (
              <button
                key={value}
                type="button"
                className={`care-option${access === value ? " is-on" : ""}`}
                aria-pressed={access === value}
                disabled={locked}
                onClick={() => setAccess(value)}
              >
                <strong>{ACCESS_LABEL[value]}</strong>
                {value === "edit_records_and_bill" && <small>Billing comes later. Nothing is charged now.</small>}
              </button>
            );
          })}
        </div>
      </div>
      {records.length > 0 && (
        <div className="care-pick">
          <p className="care-kicker">Records to share</p>
          <div className="care-options" role="group" aria-label="Records to share">
            {records.map((record) => (
              <button key={record.id} type="button" className="care-option" aria-pressed={recordIds.includes(record.id)} onClick={() => toggleRecord(record.id)}>
                <strong>{RECORD_LABEL[record.kind]}</strong>
                {record.notes && <small>{record.notes}</small>}
              </button>
            ))}
          </div>
        </div>
      )}
      {list.length > 0 && (
        <div className="care-pick">
          <p className="care-kicker">Papers to share</p>
          <div className="care-options" role="group" aria-label="Papers to share">
            {list.map((paper) => (
              <button key={paper.id} type="button" className="care-option" aria-pressed={paperIds.includes(paper.id)} onClick={() => togglePaper(paper.id)}>
                <strong>{paper.label || paper.kind}</strong>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="care-pick">
        <p className="care-kicker">Default payer</p>
        <div className="care-seg" role="group" aria-label="Default payer">
          {(["owner", "trainer"] as const).map((value) => (
            <button key={value} type="button" aria-pressed={payer === value} onClick={() => setPayer(value)}>
              {value === "owner" ? "Owner" : "Trainer"}
            </button>
          ))}
        </div>
        <p className="care-note">Saved for later. There is no bill in this step.</p>
      </div>
      {error && <p className="cm-error" role="alert">{error}</p>}
      {sentNote && <p className="care-note" role="status">{sentNote}</p>}
      {link && text && (
        <div className="care-linkbox" role="status">
          <strong>Share this link yourself. Stayblz does not send it.</strong>
          <code>{link}</code>
          <div className="care-actions">
            <button type="button" className="cm-btn" onClick={() => void copy()}>{copied ? "Copied" : "Copy"}</button>
            <a className="cm-btn cm-btn-primary" href={`sms:?&body=${encodeURIComponent(text)}`}>Text it from my phone</a>
          </div>
        </div>
      )}
      <button type="submit" className="cm-btn cm-btn-primary" disabled={busy || grant.allowed.length === 0 || (!providerId && !email.trim() && !phone.trim())}>
        {busy ? "Sending…" : "Send"}
      </button>
    </form>
  );
}
