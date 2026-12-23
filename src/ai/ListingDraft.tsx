import { useState } from "react";
import { Link } from "react-router-dom";
import { useAiOptional } from "./context";
import { api } from "../api";
import { hasSuite, parseResult, type AiResult } from "./contract";
import {
  LISTING_DRAFT_NOTE,
  LISTING_DRAFT_TIMEOUT_MS,
  LISTING_UNLOCK_COPY,
  listingDraftBody,
  listingDraftError,
  listingDraftText,
  type ListingDraftKind,
} from "./listingDraft";
import StayblzAiIcon from "./StayblzAiIcon";
import "./ai.css";

export function ListingDraftMeta({ result }: { result: AiResult | null }) {
  if (!result) return null;
  const highlights = result.highlights ?? [];
  const sources = result.sources ?? [];
  return (
    <div className="ai-draft-meta">
      {highlights.length ? (
        <div className="ai-source-row" aria-label="Highlights">
          {highlights.map((line) => (
            <span key={line} className="ai-pill">
              {line}
            </span>
          ))}
        </div>
      ) : null}
      {sources.length ? (
        <div className="ai-source-row" aria-label="Verified sources">
          {sources.map((source) => (
            <span key={source} className="ai-pill ai-source">
              {source}
            </span>
          ))}
        </div>
      ) : null}
      <p className="ai-status">{LISTING_DRAFT_NOTE}</p>
    </div>
  );
}

export default function ListingDraft({
  label,
  loadingLabel,
  kind,
  horse,
  sire,
  dam,
  horseId,
  max,
  disabled,
  onDraft,
  onResult,
}: {
  label: string;
  loadingLabel: string;
  kind: ListingDraftKind;
  horse: string;
  sire?: string;
  dam?: string;
  horseId?: string;
  max: number;
  disabled?: boolean;
  onDraft: (text: string, result: AiResult) => void;
  onResult?: (result: AiResult | null) => void;
}) {
  const ai = useAiOptional();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [unlock, setUnlock] = useState(false);

  if (!ai || ai.live !== true) return null;
  const access = ai;

  async function draft() {
    if (busy || disabled) return;
    const name = horse.trim();
    if (!name) {
      setUnlock(false);
      setError("Enter the horse's name.");
      onResult?.(null);
      return;
    }
    if (!hasSuite(access.status)) {
      setError("");
      setUnlock(true);
      return;
    }
    if (access.status?.configured === false) {
      setUnlock(false);
      setError("The Stayblz AI model key isn't configured yet. Nothing was generated.");
      onResult?.(null);
      return;
    }
    setBusy(true);
    setError("");
    setUnlock(false);
    onResult?.(null);
    try {
      const next = parseResult(
        await api.post<unknown>("/api/ai/listing", listingDraftBody({ horse: name, sire, dam, horseId, kind }), {
          timeoutMs: LISTING_DRAFT_TIMEOUT_MS,
        }),
      );
      if (!next) {
        setError("Stayblz AI returned no draft.");
        return;
      }
      const text = listingDraftText(next, max);
      if (!text) {
        setError("Stayblz AI returned no draft.");
        return;
      }
      onDraft(text, next);
      onResult?.(next);
      access.noteUsage(next.usage);
    } catch (reason) {
      const failed = listingDraftError(reason);
      if (failed.payment) {
        access.goToBilling();
        return;
      }
      setUnlock(failed.unlock);
      setError(failed.unlock ? "" : failed.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ai-draft">
      <button
        type="button"
        className="ai-launch"
        disabled={busy || disabled}
        aria-busy={busy || undefined}
        onClick={() => void draft()}
      >
        <StayblzAiIcon size={22} />
        {busy ? loadingLabel : label}
      </button>
      {busy ? (
        <p className="ai-status" role="status">
          {loadingLabel}
        </p>
      ) : null}
      {unlock ? (
        <p className="ai-status" role="status">
          {LISTING_UNLOCK_COPY}{" "}
          <Link to="/ai">Unlock Stayblz AI</Link>
        </p>
      ) : null}
      {error ? (
        <p className="ai-alert" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
