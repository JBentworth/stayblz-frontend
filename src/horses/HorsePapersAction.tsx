import { useRef, useState } from "react";
import { zoneDateInput } from "../appTime";
import { care } from "../care/api";
import { errorText } from "../components/community/api";
import { PAPER_ACCEPT, prepareFile } from "../components/community/papers";
import StayblzBriefLoader from "../ai/StayblzBriefLoader";

/** Owner upload from a My horses card. Saves into Care records, the same store as the horse Papers card. */
export default function HorsePapersAction({ horseId, horseName }: { horseId: string; horseName: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function save(files: FileList | null) {
    const chosen = [...(files ?? [])];
    if (!chosen.length || busy) return;
    setBusy(true);
    setNote("");
    try {
      for (const file of chosen) {
        const prepared = await prepareFile(file);
        const added = await care.addRecord(horseId, { kind: "registration", recordOn: zoneDateInput(), notes: "Registration papers" });
        await care.addRecordFile(horseId, added.record.id, prepared.blob, prepared.type);
      }
      setNote("Saved to Papers and Care records.");
    } catch (error) {
      setNote(errorText(error, "That paper couldn't be saved."));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="cm-horse-papers">
      <button type="button" className="cm-btn" disabled={busy} onClick={() => input.current?.click()} aria-label={`Upload papers for ${horseName}`}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M7 3h7l5 5v13H7z" />
          <path d="M14 3v5h5" />
        </svg>
        Papers
      </button>
      <input ref={input} className="sr-only" type="file" accept={PAPER_ACCEPT} multiple onChange={(event) => void save(event.target.files)} />
      {busy ? <StayblzBriefLoader compact compactLabel="Saving papers" /> : null}
      {note ? <small role="status">{note}</small> : null}
    </div>
  );
}
