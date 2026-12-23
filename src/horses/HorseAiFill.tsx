import { useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api, ApiError } from "../api";
import { askPaidFeature, billingMethodsHref, paidFeatureBlock } from "../components/billing/PaidFeature";
import { SEX_LABELS, STATUS_LABELS, type HorseInput, type HorseSex, type HorseStatus } from "../components/community/api";
import { foalingStateLabel } from "../components/community/foalingStates";
import { useFeatures } from "../features/flags";
import {
  AI_FILL_BUTTON,
  aiFillHint,
  aiFillReady,
  applyHorseAiFillWrites,
  parseHorseAiFill,
  planHorseAiFillWrites,
  remainingBlankLabels,
  undoHorseAiFillWrites,
  type HorseAiFillLocks,
  type HorseAiFillWrite,
} from "./horseAiFill";
import "./horseAiFill.css";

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

export default function HorseAiFill({
  form,
  locks,
  initialStatus,
  onForm,
}: {
  form: HorseInput;
  locks: HorseAiFillLocks;
  initialStatus: HorseStatus;
  onForm: (next: HorseInput) => void;
}) {
  const flags = useFeatures();
  const location = useLocation();
  const navigate = useNavigate();
  const [unregistered, setUnregistered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filled, setFilled] = useState<HorseAiFillWrite[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const formRef = useRef(form);
  formRef.current = form;
  const ready = aiFillReady(form, unregistered);
  const returnTo = `${location.pathname}${location.search}` || "/account/horses?edit=new";

  if (!flags.horseAiFill) return null;

  async function runFill() {
    const current = formRef.current;
    if (busy || !aiFillReady(current, unregistered)) return;
    setBusy(true);
    setError("");
    setNotice("");
    const payload = {
      name: current.name.trim(),
      sire: current.sire.trim(),
      dam: current.dam.trim(),
      unregistered,
      breed: current.breed.trim(),
      foaledYear: current.foaledYear,
      returnTo,
    };
    const postFill = () => api.post<unknown>("/api/horses/ai-fill", payload, { timeoutMs: 90_000 });
    try {
      let body: unknown;
      try {
        body = await postFill();
      } catch (reason) {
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
        const approved = await askPaidFeature(blocked.feature, true);
        if (!approved) return;
        body = await postFill();
      }
      applyAnswer(body);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 402 && reason.code === "PAYMENT_METHOD_REQUIRED") {
        navigate(billingMethodsHref(returnTo, "horse_web_lookup"));
        return;
      }
      setFilled([]);
      setSources([]);
      setError(reason instanceof Error ? reason.message : "AI Fill could not finish. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function applyAnswer(body: unknown) {
    const answer = parseHorseAiFill(body);
    setSources(answer.sources);
    if (!answer.matched) {
      setFilled([]);
      setNotice(
        answer.note ||
          "Stayblz could not verify this horse from public records. You can fill in the details yourself.",
      );
      return;
    }
    const current = formRef.current;
    const writes = planHorseAiFillWrites(current, answer.profile, locks, initialStatus);
    if (writes.length) onForm(applyHorseAiFillWrites(current, writes));
    setFilled(writes);
    const nextForm = writes.length ? applyHorseAiFillWrites(current, writes) : current;
    const remaining = remainingBlankLabels(nextForm, answer.missingFields);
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
    setError("");
  }

  return (
    <section className="haf gx-glass" aria-labelledby="haf-title">
      <p className="haf-kicker">Stayblz AI</p>
      <h3 id="haf-title">AI Fill</h3>
      <div className="haf-row">
        <button
          type="button"
          className="haf-switch"
          role="switch"
          aria-checked={unregistered}
          onClick={() => {
            setUnregistered((on) => !on);
            setNotice("");
            setError("");
          }}
        >
          <span className="haf-switch-track" aria-hidden="true" />
          <span>Not registered yet</span>
        </button>
      </div>
      <p className="haf-hint">{aiFillHint(unregistered)}</p>
      {!ready ? (
        <p className="haf-ready" role="status">
          {unregistered ? "Add sire and dam to enable AI Fill." : "Add horse name and sire to enable AI Fill."}
        </p>
      ) : null}
      <div className="haf-row">
        <button type="button" className="haf-btn" disabled={busy || !ready} onClick={() => void runFill()}>
          {busy ? "Looking up verified horse details…" : AI_FILL_BUTTON}
        </button>
        {filled.length ? (
          <button type="button" className="haf-btn" onClick={undo}>
            Undo AI fill
          </button>
        ) : null}
      </div>
      {busy ? <p className="haf-note" role="status">Looking up verified horse details…</p> : null}
      {error ? <p className="haf-error" role="alert">{error}</p> : null}
      {notice && !busy ? <p className="haf-note" role="status">{notice}</p> : null}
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
    </section>
  );
}
