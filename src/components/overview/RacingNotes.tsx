import { useEffect } from "react";
import useRacingOverview, { type RacingRecord } from "../landing/useRacingOverview";
import LoadNotice from "../load/LoadNotice";

const Arrow = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 17 17 7M8 7h9v9" />
  </svg>
);

export default function RacingNotes({
  query,
  refreshRef,
  onOpen,
}: {
  query: string;
  refreshRef: { current: () => void };
  onOpen: (record: RacingRecord) => void;
}) {
  const { data, error, refreshing, refresh } = useRacingOverview({ background: true });
  useEffect(() => {
    refreshRef.current = refresh;
    return () => {
      refreshRef.current = () => {};
    };
  }, [refresh, refreshRef]);

  const notes = (data?.sections.notes ?? []).filter((row) =>
    !query || [row.name, row.category, row.summary].some((value) => value?.toLocaleLowerCase().includes(query)),
  );

  return (
    <>
      {error && notes.length > 0 && (
        <LoadNotice loading={false} error={error} hasData loadingText="Loading racing news…" onRetry={refresh} />
      )}
      {notes.length ? (
        <div className="gd-notes">
          {notes.map((record) => (
            <button type="button" key={record.id} className="gd-note" onClick={() => onOpen(record)}>
              <span className="gd-chip">{record.category ?? "Racing note"}</span>
              <h3>{record.name}</h3>
              <p>{record.summary}</p>
              <span className="gd-note-cta">
                Read note <Arrow />
              </span>
            </button>
          ))}
        </div>
      ) : (
        <LoadNotice
          loading={!data && refreshing}
          error={!data ? error : ""}
          hasData={false}
          loadingText="Loading racing news…"
          onRetry={refresh}
        />
      )}
      {notes.length === 0 && data && !refreshing && (
        <p className="gd-empty">{query ? "Nothing in racing news matches your search." : "Racing news will show here when a note is published."}</p>
      )}
    </>
  );
}
