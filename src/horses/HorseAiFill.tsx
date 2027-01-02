import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { api, ApiError } from "../api";
import { askPaidFeature, billingMethodsHref, paidFeatureBlock } from "../components/billing/PaidFeature";
import { SEX_LABELS, STATUS_LABELS, type HorseInput, type HorseSex, type HorseStatus } from "../components/community/api";
import { foalingStateLabel } from "../components/community/foalingStates";
import { useFeatures } from "../features/flags";
import StayblzAiIcon from "../ai/StayblzAiIcon";
import "../ai/ai.css";
import {
  AI_FILL_BUTTON,
  LIVE_LOOKUP_UNAVAILABLE_NOTE,
  aiFillHint,
  aiFillMissingLabels,
  aiFillReady,
  applyHorseAiFillWrites,
  liveLookupFallbackNotice,
  liveLookupUnavailableEmpty,
  parseHorseAiFill,
  planHorseAiFillWrites,
  remainingBlankLabels,
  sireSpellingNote,
  undoHorseAiFillWrites,
  type HorseAiFillLocks,
  type HorseAiFillWrite,
} from "./horseAiFillRules";
import "./horseAiFill.css";

const SLOT_ID = "horse-ai-fill-slot";
const LOADING = "Looking up verified horse details…";
const CONSENT_WAIT = "Approve the lookup to continue.";

function showValue(write: HorseAiFillWrite): string {
  if (write.field === "sex") return SEX_LABELS[write.value as HorseSex] || write.value;
  if (write.field === "status") return STATUS_LABELS[write.value as HorseStatus] || write.value;
  if (write.field === "stateBred") return foalingStateLabel(write.value) || write.value;
  return write.value;
}

function sourceLabel(source: string): string {
  try {
    const url = new URL(source);
    return url.hostname.replace(/^www\./, "") || source;
  } catch {
    return source;
  }
}

function aborted(reason: unknown) {
  return (reason instanceof DOMException && reason.name === "AbortError") || (reason instanceof Error && reason.name === "AbortError");
}

export default function HorseAiFill({
  form,
  locks,
  initialStatus,
  onForm,
  onMatched,
  onTransient,
  onStart,
}: {
  form: HorseInput;
  locks: HorseAiFillLocks;
  initialStatus: HorseStatus;
  onForm: (next: HorseInput) => void;
  onMatched?: () => void;
  onTransient?: () => void;
  onStart?: () => void;
}) {
  const flags = useFeatures();
  const location = useLocation();
  const navigate = useNavigate();
  const [unregistered, setUnregistered] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [awaitingConsent, setAwaitingConsent] = useState(false);
  const [error, setError] = useState("");
  const [retryable, setRetryable] = useState(false);
  const [notice, setNotice] = useState("");
  const [sireNote, setSireNote] = useState("");
  const [compact, setCompact] = useState(false);
  const [filled, setFilled] = useState<HorseAiFillWrite[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const formRef = useRef(form);
  const abortRef = useRef<AbortController | null>(null);
  const runId = useRef(0);
  const nameRef = useRef<HTMLInputElement>(null);
  const sireRef = useRef<HTMLInputElement>(null);
  const damRef = useRef<HTMLInputElement>(null);
  const compactRef = useRef<HTMLDivElement>(null);
  const retryRef = useRef<HTMLButtonElement>(null);
  const focusedSheet = useRef(false);
  formRef.current = form;
  const ready = aiFillReady(form, unregistered);
  const missing = aiFillMissingLabels(form, unregistered);
  const returnTo = `${location.pathname}${location.search}` || "/account/horses?edit=new";

  useEffect(() => {
    setSlot(document.getElementById(SLOT_ID));
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.querySelector(".modal-overlay")) return;
      event.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node) || busy || awaitingConsent) return;
      if (document.getElementById("haf-pop")?.contains(target)) return;
      if (document.querySelector(".haf-head-btn")?.contains(target)) return;
      if (document.querySelector(".modal-overlay")?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open, busy, awaitingConsent]);

  useEffect(() => {
    if (!open) {
      focusedSheet.current = false;
      return;
    }
    if (busy || awaitingConsent || focusedSheet.current) return;
    focusedSheet.current = true;
    const current = formRef.current;
    const first = unregistered
      ? !current.sire.trim()
        ? sireRef.current
        : damRef.current
      : !current.name.trim()
        ? nameRef.current
        : sireRef.current;
    first?.focus();
  }, [open, busy, awaitingConsent, unregistered]);

  useEffect(() => {
    if (!compact || !notice.startsWith("Live lookup unavailable")) return;
    compactRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [compact, notice]);

  useEffect(() => {
    if (!error || !retryable || busy) return;
    retryRef.current?.scrollIntoView({ block: "center", inline: "nearest" });
  }, [busy, error, retryable]);

  if (!flags.horseAiFill) return null;

  function patch(next: Partial<HorseInput>) {
    onForm({ ...formRef.current, ...next });
    setNotice("");
    setError("");
    setRetryable(false);
  }

  async function runFill() {
    const current = formRef.current;
    if (busy || awaitingConsent) return;
    if (!aiFillReady(current, unregistered)) {
      setOpen(true);
      setError("");
      setNotice(unregistered ? "Add sire and dam to enable AI Fill." : "Add the registered name to enable AI Fill.");
      return;
    }
    const id = ++runId.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setOpen(true);
    setBusy(true);
    setAwaitingConsent(false);
    setError("");
    setRetryable(false);
    setNotice("");
    setSireNote("");
    setCompact(false);
    onStart?.();
    const payload: Record<string, unknown> = {
      name: current.name.trim(),
      unregistered,
      breed: current.breed.trim(),
      foaledYear: current.foaledYear,
      returnTo,
    };
    if (current.sire.trim()) payload.sire = current.sire.trim();
    if (current.dam.trim()) payload.dam = current.dam.trim();
    const postFill = () => api.post<unknown>("/api/horses/ai-fill", payload, { timeoutMs: 90_000, signal: controller.signal });
    try {
      let body: unknown;
      try {
        body = await postFill();
      } catch (reason) {
        if (id !== runId.current || aborted(reason)) return;
        if (reason instanceof ApiError && reason.status === 401) {
          navigate(`/login?returnTo=${encodeURIComponent(returnTo)}`, {
            state: { destination: returnTo, intent: "AI Fill this horse" },
          });
          return;
        }
        if (reason instanceof ApiError && reason.status === 402 && reason.code === "PAYMENT_METHOD_REQUIRED") {
          navigate(billingMethodsHref(returnTo, "horse_web_lookup"));
          return;
        }
        const blocked = paidFeatureBlock(reason);
        if (!(blocked && reason instanceof ApiError && reason.code === "FEATURE_CONSENT_REQUIRED")) throw reason;
        setBusy(false);
        setAwaitingConsent(true);
        const approved = await askPaidFeature(blocked.feature, true);
        if (id !== runId.current) return;
        setAwaitingConsent(false);
        if (!approved) {
          setNotice("AI Fill did not run. You can fill in the details yourself.");
          return;
        }
        setBusy(true);
        body = await postFill();
      }
      if (id !== runId.current || controller.signal.aborted) return;
      applyAnswer(body);
    } catch (reason) {
      if (id !== runId.current || aborted(reason)) return;
      if (reason instanceof ApiError && reason.status === 402 && reason.code === "PAYMENT_METHOD_REQUIRED") {
        navigate(billingMethodsHref(returnTo, "horse_web_lookup"));
        return;
      }
      setFilled([]);
      setSources([]);
      onTransient?.();
      setRetryable(true);
      setError(fillError(reason));
    } finally {
      if (id === runId.current) {
        setBusy(false);
        setAwaitingConsent(false);
      }
    }
  }

  function applyAnswer(body: unknown) {
    const answer = parseHorseAiFill(body);
    setSources(answer.sources);
    if (!answer.matched) {
      setFilled([]);
      setCompact(false);
      setSireNote("");
      if (liveLookupUnavailableEmpty(answer)) {
        onTransient?.();
        setRetryable(true);
        setError(LIVE_LOOKUP_UNAVAILABLE_NOTE);
        setNotice("");
        return;
      }
      if (answer.transient) {
        onTransient?.();
        setRetryable(true);
        setError(answer.note || "AI Fill could not finish. Try again.");
        setNotice("");
        return;
      }
      setRetryable(false);
      setNotice(
        answer.note ||
          "Stayblz could not verify this horse from public records. You can fill in the details yourself.",
      );
      return;
    }
    onMatched?.();
    setRetryable(false);
    const current = formRef.current;
    const writes = planHorseAiFillWrites(current, answer.profile, locks, initialStatus);
    if (writes.length) onForm(applyHorseAiFillWrites(current, writes));
    setFilled(writes);
    const sireWrite = writes.find((write) => write.field === "sire");
    setSireNote(sireWrite ? sireSpellingNote(sireWrite.previous, sireWrite.value) : "");
    const nextForm = writes.length ? applyHorseAiFillWrites(current, writes) : current;
    const remaining = remainingBlankLabels(nextForm, answer.missingFields);
    if (!answer.profile.registrationNumber && !(nextForm.registrationNumber ?? "").trim() && !remaining.includes("Registration Number")) {
      remaining.push("Registration Number");
    }
    const fallbackNotice = liveLookupFallbackNotice(answer);
    setOpen(false);
    setCompact(true);
    if (fallbackNotice) {
      setNotice(fallbackNotice);
      return;
    }
    if (!writes.length) {
      setNotice(
        answer.note ||
          "Verified details were already in the form. Remaining blanks can be completed manually.",
      );
      return;
    }
    if (answer.partial || remaining.length) {
      const filledList = writes.map((write) => write.label).join(", ");
      const left = remaining.length ? ` ${remaining.join(", ")} could not be verified and can be completed manually.` : " Remaining fields could not be verified and can be completed manually.";
      setNotice(`Filled ${filledList}.${left}`);
      return;
    }
    setNotice(answer.note || `Filled ${writes.map((write) => write.label).join(", ")}.`);
  }

  function undo() {
    if (!filled.length) return;
    onForm(undoHorseAiFillWrites(formRef.current, filled));
    setFilled([]);
    setSources([]);
    setNotice("");
    setSireNote("");
    setCompact(false);
    setError("");
    setRetryable(false);
  }

  function onHeaderClick() {
    if (busy || awaitingConsent) {
      setOpen(true);
      return;
    }
    if (open && !ready) {
      setOpen(false);
      return;
    }
    setCompact(false);
    setOpen(true);
    if ((filled.length || notice || error) && aiFillReady(formRef.current, unregistered)) return;
    if (aiFillReady(formRef.current, unregistered)) void runFill();
  }

  const headerButton = (
    <button
      type="button"
      className="ai-launch haf-head-btn"
      aria-expanded={open}
      aria-controls="haf-pop"
      onClick={onHeaderClick}
    >
      <StayblzAiIcon size={22} />
      AI Fill
    </button>
  );

  const popover = open ? (
    <section
      id="haf-pop"
      className="haf haf-pop"
      role="dialog"
      aria-labelledby="haf-title"
      aria-modal="false"
    >
        <div className="haf-pop-head">
          <div>
            <p className="haf-kicker">Stayblz AI</p>
            <h3 id="haf-title">AI Fill</h3>
          </div>
          <button type="button" className="haf-pop-close" aria-label="Close AI Fill" onClick={() => setOpen(false)}>
            ×
          </button>
        </div>
        <div className="haf-row">
          <button
            type="button"
            className="haf-switch"
            role="switch"
            aria-checked={unregistered}
            disabled={busy || awaitingConsent}
            onClick={() => {
              setUnregistered((on) => !on);
              setNotice("");
              setError("");
              setRetryable(false);
            }}
          >
            <span className="haf-switch-track" aria-hidden="true" />
            <span>Not registered yet</span>
          </button>
        </div>
        <p className="haf-hint">{aiFillHint(unregistered)}</p>
        <div className="haf-needed">
          <p className="haf-ready" role="status">
            {ready
              ? unregistered
                ? `Ready to look up sire ${form.sire.trim()} and dam ${form.dam.trim()}.`
                : form.sire.trim()
                  ? `Ready to look up ${form.name.trim()} by ${form.sire.trim()}.`
                  : `Ready to look up ${form.name.trim()}.`
              : unregistered
                ? `Add ${missing.join(" and ") || "sire and dam"} to run AI Fill. You can also type them in the form.`
                : `Add ${missing.join(" and ") || "the registered name"} to run AI Fill. You can also type it in the form.`}
          </p>
          {!unregistered ? (
            <label className="haf-field">
              <span>Horse name</span>
              <input
                ref={nameRef}
                id="haf-field-name"
                value={form.name}
                maxLength={80}
                autoComplete="off"
                disabled={busy || awaitingConsent}
                onChange={(event) => patch({ name: event.target.value })}
              />
            </label>
          ) : null}
          <label className="haf-field">
            <span>Sire</span>
            <input
              ref={sireRef}
              id="haf-field-sire"
              value={form.sire}
              maxLength={80}
              autoComplete="off"
              disabled={busy || awaitingConsent}
              onChange={(event) => patch({ sire: event.target.value })}
            />
          </label>
          {unregistered ? (
            <label className="haf-field">
              <span>Dam</span>
              <input
                ref={damRef}
                id="haf-field-dam"
                value={form.dam}
                maxLength={80}
                autoComplete="off"
                disabled={busy || awaitingConsent}
                onChange={(event) => patch({ dam: event.target.value })}
              />
            </label>
          ) : null}
        </div>
        <div className="haf-row">
          <button type="button" className="ai-launch haf-btn" disabled={busy || awaitingConsent || !ready} onClick={() => void runFill()}>
            <StayblzAiIcon size={22} />
            {AI_FILL_BUTTON}
          </button>
          {filled.length ? (
            <button type="button" className="haf-btn" onClick={undo}>
              Undo AI fill
            </button>
          ) : null}
        </div>
        {awaitingConsent ? <p className="haf-note" role="status">{CONSENT_WAIT}</p> : null}
        {busy && !awaitingConsent ? <p className="haf-note" role="status">{LOADING}</p> : null}
        {error ? <p className="haf-error" role="alert">{error}</p> : null}
        {error && retryable && !busy && !awaitingConsent ? (
          <button ref={retryRef} type="button" className="haf-btn" onClick={() => void runFill()}>
            Try again
          </button>
        ) : null}
        {sireNote && !busy && !awaitingConsent ? <p className="haf-note" role="status">{sireNote}</p> : null}
        {notice && !busy && !awaitingConsent ? <p className="haf-note" role="status">{notice}</p> : null}
        {filled.length ? (
          <ul className="haf-filled">
            {filled.map((write) => (
              <li key={write.field}>
                <span className="haf-kicker">{write.label}</span>
                <strong>{showValue(write)}</strong>
              </li>
            ))}
          </ul>
        ) : null}
        {sources.length ? (
          <div className="haf-sources" aria-label="Sources">
            {sources.map((source) => (
              <span key={source} className="haf-pill">{sourceLabel(source)}</span>
            ))}
          </div>
        ) : null}
        <p className="haf-manual">You can fill in the form yourself at any time.</p>
      </section>
  ) : null;

  const compactBar = compact && !open ? (
    <div ref={compactRef} className="haf-compact" role="status">
      <div className="haf-compact-copy">
        {sireNote ? <p className="haf-note">{sireNote}</p> : null}
        {notice ? <p className="haf-note">{notice}</p> : <p className="haf-note">AI Fill matched this horse.</p>}
        {filled.length ? (
          <ul className="haf-filled">
            {filled.map((write) => (
              <li key={write.field}>
                <span className="haf-kicker">{write.label}</span>
                <strong>{showValue(write)}</strong>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {filled.length ? (
        <button type="button" className="haf-btn" onClick={undo}>
          Undo AI fill
        </button>
      ) : null}
      <button type="button" className="haf-pop-close" aria-label="Close AI Fill" onClick={() => setCompact(false)}>
        ×
      </button>
    </div>
  ) : null;

  return (
    <>
      {slot ? createPortal(headerButton, slot) : null}
      {popover}
      {compactBar}
    </>
  );
}

function fillError(reason: unknown): string {
  if (reason instanceof ApiError && reason.status === 404) {
    return "AI Fill isn't available right now. You can fill in the details yourself.";
  }
  if (reason instanceof Error && reason.message.trim()) return reason.message;
  return "AI Fill could not finish. Try again, or fill in the details yourself.";
}
