import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api";
import { useAiOptional } from "../../ai/context";
import { hasSuite, parseResult, type AiResult } from "../../ai/contract";
import {
  listingDraftBody,
  listingDraftError,
  listingDraftFromPayload,
  listingDraftText,
} from "../../ai/listingDraft";
import StayblzAiIcon from "../../ai/StayblzAiIcon";
import "../../ai/ai.css";

export const CATALOG_ENHANCE_TIMEOUT_MS = 35_000;

export default function CatalogEnhance({
  horse,
  sire,
  dam,
  horseId,
  breed,
  gender,
  color,
  age,
  price,
  location,
  type,
  discipline,
  height,
  description,
  max,
  disabled,
  onDraft,
  onFacts,
}: {
  horse: string;
  sire?: string;
  dam?: string;
  horseId?: string;
  breed?: string;
  gender?: string;
  color?: string;
  age?: string | number;
  price?: string | number;
  location?: string;
  type?: string;
  discipline?: string;
  height?: string | number;
  description?: string;
  max: number;
  disabled?: boolean;
  onDraft: (text: string, result: AiResult) => void;
  onFacts?: (result: AiResult) => void;
}) {
  const ai = useAiOptional();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [unlock, setUnlock] = useState(false);
  const abort = useRef<AbortController | null>(null);

  if (!ai || ai.live !== true) return null;
  const access = ai;

  async function enhance() {
    if (busy || disabled) return;
    const name = horse.trim();
    if (!name) {
      setUnlock(false);
      setError("Enter the horse's name.");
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
      return;
    }
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    const timer = window.setTimeout(() => controller.abort(), CATALOG_ENHANCE_TIMEOUT_MS);
    setBusy(true);
    setError("");
    setUnlock(false);
    try {
      const raw = await api.post<unknown>(
        "/api/ai/listing",
        {
          ...listingDraftBody({
            horse: name,
            sire,
            dam,
            horseId,
            kind: "listing",
            breed,
            gender,
            color,
            age,
            price,
            location,
            type,
            discipline,
            height,
            description,
          }),
          style: "fasig-tipton-catalog",
        },
        { timeoutMs: CATALOG_ENHANCE_TIMEOUT_MS, signal: controller.signal },
      );
      const next = parseResult(raw);
      const text = listingDraftFromPayload(raw, max) || (next ? listingDraftText(next, max) : "");
      if (!text) {
        setError("Stayblz AI returned no catalog draft.");
        return;
      }
      const result = next ?? parseResult({ body: text });
      if (!result) {
        setError("Stayblz AI returned no catalog draft.");
        return;
      }
      onDraft(text, result);
      onFacts?.(result);
      access.noteUsage(result.usage);
    } catch (reason) {
      if (controller.signal.aborted) {
        setError("Stayblz AI took longer than 35 seconds. Try again.");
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
      setBusy(false);
    }
  }

  return (
    <div className="ai-draft mc-enhance">
      <button
        type="button"
        className="ai-launch"
        disabled={busy || disabled}
        aria-busy={busy || undefined}
        onClick={() => void enhance()}
      >
        <StayblzAiIcon size={22} />
        {busy ? "Enhancing catalog…" : "1-Click Enhance with Stayblz AI"}
      </button>
      {busy ? (
        <p className="ai-status" role="status">
          Writing a Fasig-Tipton–style catalog description…
        </p>
      ) : null}
      {unlock ? (
        <p className="ai-status" role="status">
          Unlock Stayblz AI to draft this. Nothing was generated. <Link to="/ai">Unlock Stayblz AI</Link>
        </p>
      ) : null}
      {error ? (
        <p className="ai-alert" role="alert">
          {error}{" "}
          <button type="button" className="mc-retry" onClick={() => void enhance()}>
            Try again
          </button>
        </p>
      ) : null}
    </div>
  );
}
