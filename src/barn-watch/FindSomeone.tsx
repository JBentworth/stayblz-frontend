import { useEffect, useState } from "react";
import { ApiError } from "../api";
import { Avatar } from "../components/community/ui";
import { inviteWatchMember, searchWatchPeople } from "./api";
import { watchStatusChip } from "./parse";
import type { WatchSearchPerson } from "./types";

const DEBOUNCE_MS = 280;

export default function FindSomeone({
  barnId,
  barnName,
  onInvited,
  onError,
}: {
  barnId: string;
  barnName: string;
  onInvited: () => Promise<void> | void;
  onError?: (message: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<WatchSearchPerson[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [confirmId, setConfirmId] = useState("");
  const [sendingId, setSendingId] = useState("");

  useEffect(() => {
    const q = query.replace(/\s+/g, " ").trim();
    setConfirmId("");
    if (q.length < 2) {
      setPeople([]);
      setSearching(false);
      setError("");
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearching(true);
      void searchWatchPeople(barnId, q, controller.signal)
        .then((rows) => {
          if (controller.signal.aborted) return;
          setPeople(rows);
          setError("");
        })
        .catch((caught) => {
          if (controller.signal.aborted) return;
          setPeople([]);
          const message = caught instanceof ApiError ? caught.message : "Stayblz members could not be searched.";
          setError(message);
          onError?.(message);
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, DEBOUNCE_MS);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [barnId, query]);

  const send = async (person: WatchSearchPerson) => {
    setSendingId(person.id);
    setError("");
    try {
      await inviteWatchMember(barnId, person.id);
      setPeople((rows) => rows.map((row) => (row.id === person.id ? { ...row, status: "invited", canInvite: false } : row)));
      setConfirmId("");
      await onInvited();
    } catch (caught) {
      const message = caught instanceof ApiError ? caught.message : "The invite could not be sent.";
      setError(message);
      onError?.(message);
    } finally {
      setSendingId("");
    }
  };

  const trimmed = query.replace(/\s+/g, " ").trim();

  return (
    <div className="bw-find">
      <label className="bw-find-label">
        Find someone on Stayblz
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Name or full email"
          aria-describedby="bw-find-hint"
        />
      </label>
      <p id="bw-find-hint" className="bw-muted">
        Type at least 2 characters. Invites stay in Stayblz. Nothing is sent until you tap Send.
      </p>
      {searching ? (
        <p className="bw-muted" role="status">
          Searching…
        </p>
      ) : null}
      {error ? (
        <p className="bw-error-text" role="alert">
          {error}
        </p>
      ) : null}
      {trimmed.length >= 2 && !searching && people.length === 0 && !error ? (
        <p className="bw-muted">No one matched that search.</p>
      ) : null}
      {people.length ? (
        <ul className="bw-find-results" aria-label="Stayblz members">
          {people.map((person) => {
            const chip = watchStatusChip(person.status);
            const confirming = confirmId === person.id;
            return (
              <li key={person.id}>
                <div className="bw-find-person">
                  <Avatar id={person.id} name={person.displayName} size={44} />
                  <div className="bw-find-id">
                    <strong>{person.displayName}</strong>
                    {person.handle ? <span>{person.handle}</span> : null}
                  </div>
                  {chip ? <span className="bw-chip">{chip}</span> : null}
                  {person.canInvite && !confirming ? (
                    <button type="button" className="bw-btn-quiet" onClick={() => setConfirmId(person.id)}>
                      Invite
                    </button>
                  ) : null}
                </div>
                {confirming ? (
                  <div className="bw-find-confirm">
                    <p>
                      Invite {person.displayName} to watch {barnName} cameras?
                    </p>
                    <button
                      type="button"
                      className="bw-btn"
                      disabled={sendingId === person.id}
                      onClick={() => void send(person)}
                    >
                      {sendingId === person.id ? "Sending…" : "Send"}
                    </button>
                    <button type="button" className="bw-btn-quiet" disabled={sendingId === person.id} onClick={() => setConfirmId("")}>
                      Cancel
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
