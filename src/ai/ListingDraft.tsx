import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAiOptional } from "./context";
import { api, ApiError } from "../api";
import { hasSuite, parseResult, type AiResult } from "./contract";
import {
  LISTING_DRAFT_NOTE,
  LISTING_DRAFT_TIMEOUT_COPY,
  LISTING_DRAFT_TIMEOUT_MS,
  LISTING_UNLOCK_COPY,
  listingDraftBody,
  listingDraftError,
  listingDraftFromPayload,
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
  breed,
  sex,
  gender,
  color,
  age,
  foaledYear,
  price,
  location,
  category,
  type,
  discipline,
  trainer,
  status,
  notes,
  description,
  height,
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
  breed?: string;
  sex?: string;
  gender?: string;
  color?: string;
  age?: string | number;
  foaledYear?: string | number;
  price?: string | number;
  location?: string;
  category?: string;
  type?: string;
  discipline?: string;
  trainer?: string;
  status?: string;
  notes?: string;
  description?: string;
  height?: string | number;
  max: number;
  disabled?: boolean;
  onDraft: (text: string, result: AiResult) => void;
  onResult?: (result: AiResult | null) => void;
}) {
  const ai = useAiOptional();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [unlock, setUnlock] = useState(false);
  const busyRef = useRef(false);
  const runId = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      abortRef.current?.abort();
    };
  }, []);

  if (!ai || ai.live !== true) return null;
  const access = ai;

  async function draft() {
    if (busyRef.current || disabled) return;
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

    const id = ++runId.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setUnlock(false);
    onResult?.(null);

    let timedOut = false;
    let timer = 0;
    const watchdog = new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => {
        timedOut = true;
        controller.abort();
        reject(new ApiError(0, LISTING_DRAFT_TIMEOUT_COPY, "timeout"));
      }, LISTING_DRAFT_TIMEOUT_MS);
    });

    try {
      const raw = await Promise.race([
        api.post<unknown>(
          "/api/ai/listing",
          listingDraftBody({
            horse: name,
            sire,
            dam,
            horseId,
            kind,
            breed,
            sex,
            gender,
            color,
            age,
            foaledYear,
            price,
            location,
            category,
            type,
            discipline,
            trainer,
            status,
            notes,
            description,
            height,
          }),
          {
            timeoutMs: LISTING_DRAFT_TIMEOUT_MS,
            signal: controller.signal,
          },
        ),
        watchdog,
      ]);
      if (!alive.current || id !== runId.current) return;
      const next = parseResult(raw);
      const text = listingDraftFromPayload(raw, max) || (next ? listingDraftText(next, max) : "");
      if (!text) {
        setError("Stayblz AI returned no draft.");
        return;
      }
      const result = next ?? parseResult({ body: text });
      onDraft(text, result ?? next ?? parseResult({ summary: text })!);
      onResult?.(result);
      if (result) access.noteUsage(result.usage);
    } catch (reason) {
      if (!alive.current || id !== runId.current) return;
      if (timedOut || controller.signal.aborted) {
        setUnlock(false);
        setError(LISTING_DRAFT_TIMEOUT_COPY);
        return;
      }
      const failed = listingDraftError(reason);
      if (failed.payment) {
        access.goToBilling();
        return;
      }
      setUnlock(failed.unlock);
      setError(failed.unlock ? "" : failed.message);
    } finally {
      window.clearTimeout(timer);
      if (id === runId.current) {
        busyRef.current = false;
        if (alive.current) setBusy(false);
      }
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
