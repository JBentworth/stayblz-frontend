import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { auctionApi } from "../../components/auction/api";
import { breedLabel, catalogBreed, horseName, scoreLabel, textOf } from "../../components/auction/format";
import { BreedBadge, ExampleNote } from "../../components/auction/parts";
import type { CatalogBreed, HipMatch } from "../../components/auction/types";
import "../../components/auction/auction.css";

/** Superadmin tools: confirm or reject a suggested hip match, and send a sale to be read. */
export default function AuctionAdmin() {
  const [matches, setMatches] = useState<HipMatch[]>([]);
  const [example, setExample] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    auctionApi
      .matches(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setMatches(result.matches);
        setExample(result.example);
        setError(result.error);
        setLoading(false);
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "Matches could not be loaded.");
        setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  async function decide(match: HipMatch, action: "confirm" | "reject") {
    if (pending) return;
    setPending(match.id);
    setNotice("");
    setError("");
    try {
      if (example) {
        setMatches((rows) => rows.filter((row) => row.id !== match.id));
        setNotice(action === "confirm" ? "Sample match cleared in this preview. Nothing was saved." : "Sample match dismissed in this preview. Nothing was saved.");
        return;
      }
      if (action === "confirm") await auctionApi.confirm(match.id);
      else await auctionApi.reject(match.id);
      setMatches((rows) => rows.filter((row) => row.id !== match.id));
      setNotice(action === "confirm" ? "Match confirmed." : "Match rejected.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "That match could not be updated.");
    } finally {
      setPending("");
    }
  }

  return (
    <div className="auc-page auc-admin">
      <header className="page-head">
        <p className="eyebrow">Superadmin</p>
        <h1>Auction tools</h1>
        <p className="sub">Review suggested matches between a sale hip and a Stayblz horse, or send a sale to be read.</p>
      </header>

      <section className="panel" aria-labelledby="auc-matches">
        <h2 id="auc-matches">Match review</h2>
        <p>Pending suggestions only. Confirming links the hip to the horse. Rejecting leaves them apart.</p>
        {example && (
          <ExampleNote>
            Example queue. These matches are sample data, not horses waiting for review. Confirm and reject only clear them on this page.
          </ExampleNote>
        )}
        {notice && <p role="status">{notice}</p>}
        {error && (
          <p className="form-error" role="alert">
            {error}{" "}
            <button type="button" className="btn btn-quiet" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
          </p>
        )}
        {loading && <p role="status">Loading matches…</p>}
        {!loading && !error && matches.length === 0 && <p>No matches are waiting.</p>}
        <ul className="auc-matches">
          {matches.map((match) => {
            const breed = catalogBreed(match.breed);
            const score = scoreLabel(match.score);
            return (
              <li key={match.id} className="auc-match gx-glass">
                <div className="auc-match-main">
                  {breed ? <BreedBadge breed={breed} /> : <span className="auc-breed auc-breed-unknown">{breedLabel(null)}</span>}
                  {score && <span className="auc-score">Score {score}</span>}
                  <h3>
                    {match.hipId ? (
                      <Link to={`/auction/hips/${encodeURIComponent(match.hipId)}`}>
                        Hip {textOf(match.hip) || "—"} · {horseName(match.horseName)}
                      </Link>
                    ) : (
                      <>Hip {textOf(match.hip) || "—"} · {horseName(match.horseName)}</>
                    )}
                  </h3>
                  <p>{[textOf(match.saleName), textOf(match.house)].filter(Boolean).join(" · ") || "Sale not recorded"}</p>
                  <p>
                    Suggested horse:{" "}
                    {match.candidateHref ? (
                      <Link to={match.candidateHref}>{textOf(match.candidateName) || "Open horse"}</Link>
                    ) : (
                      textOf(match.candidateName) || "Not named"
                    )}
                    {textOf(match.registration) ? ` · ${textOf(match.registration)}` : ""}
                  </p>
                  {textOf(match.note) && <p className="auc-note">{textOf(match.note)}</p>}
                </div>
                <div className="auc-match-actions">
                  <button type="button" className="btn btn-primary" disabled={!!pending} onClick={() => decide(match, "confirm")}>
                    {pending === match.id ? "Saving…" : "Confirm"}
                  </button>
                  <button type="button" className="btn btn-quiet" disabled={!!pending} onClick={() => decide(match, "reject")}>
                    Reject
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <IngestForm />
    </div>
  );
}

function IngestForm() {
  const [house, setHouse] = useState("");
  const [breed, setBreed] = useState<CatalogBreed | "">("");
  const [name, setName] = useState("");
  const [year, setYear] = useState("");
  const [source, setSource] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setNotice("");
    if (!house.trim() || !name.trim() || (breed !== "thoroughbred" && breed !== "quarter_horse")) {
      setError("Add the sale company, the sale name, and either Thoroughbred or Quarter Horse.");
      return;
    }
    const parsedYear = year.trim() ? Number(year) : undefined;
    if (parsedYear != null && (!Number.isInteger(parsedYear) || parsedYear < 1900 || parsedYear > 2100)) {
      setError("Year needs to be a whole year from 1900 to 2100.");
      return;
    }
    if (source.trim()) {
      try {
        const url = new URL(source.trim());
        if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("bad");
      } catch {
        setError("The source link needs to start with http:// or https://.");
        return;
      }
    }
    setBusy(true);
    try {
      const body = await auctionApi.ingest({
        house: house.trim(),
        breed,
        name: name.trim(),
        year: parsedYear,
        source_url: source.trim() || undefined,
        note: note.trim() || undefined,
      });
      const message = typeof body?.message === "string" && body.message.trim() && body.message.length < 300
        ? body.message.trim()
        : "Sent. Stayblz will read that sale when the auction service accepts it.";
      setNotice(message);
      setHouse("");
      setBreed("");
      setName("");
      setYear("");
      setSource("");
      setNote("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The sale could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="auc-ingest">
      <h2 id="auc-ingest">Read a sale</h2>
      <p>Sends one Thoroughbred sale or one Quarter Horse sale to the auction service. The two breeds are never sent together.</p>
      <form className="auc-ingest" onSubmit={submit} noValidate>
        {error && <p className="form-error auc-span" role="alert">{error}</p>}
        {notice && <p className="auc-span" role="status">{notice}</p>}
        <label>
          Sale company
          <input value={house} onChange={(event) => setHouse(event.target.value)} maxLength={160} required />
        </label>
        <label>
          Breed
          <select value={breed} onChange={(event) => setBreed(event.target.value as CatalogBreed | "")} required>
            <option value="">Choose one</option>
            <option value="thoroughbred">Thoroughbred</option>
            <option value="quarter_horse">Quarter Horse</option>
          </select>
        </label>
        <label>
          Sale name
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={200} required />
        </label>
        <label>
          Year
          <input inputMode="numeric" value={year} onChange={(event) => setYear(event.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="2026" />
        </label>
        <label className="auc-span">
          Source link
          <input type="url" value={source} onChange={(event) => setSource(event.target.value)} placeholder="https://" maxLength={500} />
        </label>
        <label className="auc-span">
          Note
          <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} rows={3} />
        </label>
        <button type="submit" className="btn btn-primary auc-span" disabled={busy}>{busy ? "Sending…" : "Send sale"}</button>
      </form>
    </section>
  );
}
