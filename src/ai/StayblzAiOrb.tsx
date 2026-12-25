import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { api, ApiError } from "../api";
import { money } from "../components/billing/billingApi";
import { askPaidFeature, paidFeatureBlock, safeReturnTo, type PaidFeatureOffer } from "../components/billing/PaidFeature";
import AnnaAvatar from "../components/billing/stable/AnnaAvatar";
import AnnaShowcase from "../components/billing/stable/AnnaShowcase";
import { useStableBilling, type AnnaStatus } from "../components/billing/stable/stableBillingApi";
import { useFeatures } from "../features/flags";
import { useWorkspace } from "../workspace";
import { assistantApi, ASSISTANT_SEND_FAILED } from "./assistantApi";
import { reminderKindLabel, type AssistantPendingAction, type AssistantReminder, type AssistantTurn } from "./assistantParse";
import { isWalkthroughAsk, pageContextFromDocument, pageOverviewForPath, promptsForPath } from "./assistantPrompts";
import { readMuted, speakReply, speechSupported, startListening, stopSpeaking, writeMuted } from "./assistantSpeech";
import { scheduleWalkthroughHighlight } from "./assistantWalkthrough";
import { markWelcomeSeen, WELCOME_BUBBLE, WELCOME_POINTS, welcomePrompts, welcomeSeen } from "./assistantWelcome";
import { useAi } from "./context";
import OrbGlass from "./OrbGlass";
import { readOrbViewportFit } from "./orbViewport";
import "../components/billing/stable/anna.css";
import "./ai.css";
import "./orb.css";

type OrbState = "idle" | "listening" | "thinking" | "speaking";
type Line = { id: string; role: "user" | "assistant"; text: string; messageId: string | null; rating?: "up" | "down"; navigateTo?: string | null };
type Tab = "chat" | "reminders";

function shellTheme() {
  if (typeof document === "undefined") return "light";
  if (document.documentElement.getAttribute("data-theme") === "dark") return "dark";
  return document.querySelector(".gx-shell")?.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function AssistantMark({ personaAnna }: { personaAnna: boolean }) {
  if (personaAnna) return <AnnaAvatar size={28} />;
  return (
    <span className="ai-orb-mini ai-orb-mark" aria-hidden="true">
      <OrbGlass state="idle" />
    </span>
  );
}

const POLL_MS = 90_000;

function pendingAmounts(pending: AssistantPendingAction) {
  const rows: string[] = [];
  if (typeof pending.amountCents === "number") rows.push(`Amount: ${money(pending.amountCents)}`);
  if (typeof pending.feeCents === "number" && pending.feeCents > 0) rows.push(`Fee: ${money(pending.feeCents)}`);
  const recipients = pending.recipients ?? [];
  if (recipients.length) {
    rows.push(
      `Recipient${recipients.length === 1 ? "" : "s"}: ${recipients
        .map((item) => (typeof item === "string" ? item : `${item.name}${typeof item.amountCents === "number" ? ` ${money(item.amountCents)}` : ""}`))
        .join(", ")}`,
    );
  }
  for (const invoice of pending.invoices ?? []) {
    const bits = [invoice.number, invoice.clientName, typeof invoice.amountCents === "number" ? money(invoice.amountCents) : ""].filter(Boolean);
    if (bits.length) rows.push(bits.join(" · "));
  }
  return rows;
}

function hiddenPath(pathname: string, search: string) {
  if (/^\/(messages|team-messages)\/[^/]+$/.test(pathname)) return true;
  if (/^\/paddock\/[a-z]{4}-[a-z]{4}$/.test(pathname)) return true;
  if (pathname === "/ai" && new URLSearchParams(search).get("tool") === "race-briefing") return true;
  return false;
}

export default function StayblzAiOrb() {
  const ai = useAi();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const flags = useFeatures();
  const { active } = useWorkspace();
  const billing = useStableBilling();
  const barnOffice = pathname.startsWith("/workspace/billing") && flags.barnAssistant;
  const [paidFeature, setPaidFeature] = useState<PaidFeatureOffer | null>(null);
  const [paidFailed, setPaidFailed] = useState(false);
  const [hasPaymentMethod, setHasPaymentMethod] = useState(false);
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const composeRef = useRef<HTMLInputElement>(null);
  const pollLock = useRef(false);
  const lastPoll = useRef(0);
  const listenRef = useRef<{ stop: () => void } | null>(null);

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("chat");
  const [state, setState] = useState<OrbState>("idle");
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState("");
  const [composing, setComposing] = useState(false);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [pending, setPending] = useState<AssistantPendingAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [failedAsk, setFailedAsk] = useState("");
  const [walkthroughHelp, setWalkthroughHelp] = useState("");
  const [muted, setMuted] = useState(() => readMuted());
  const [bubble, setBubble] = useState<{ text: string; reminder?: AssistantReminder } | null>(null);
  const [reminders, setReminders] = useState<AssistantReminder[]>([]);
  const [annaStatus, setAnnaStatus] = useState<AnnaStatus | null>(null);
  const [customTitle, setCustomTitle] = useState("");
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const confirmLock = useRef(false);
  const sendRef = useRef<(text: string, retry?: boolean) => Promise<void>>(async () => undefined);
  const [showPricing, setShowPricing] = useState(false);
  const [statusFailed, setStatusFailed] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(() => !welcomeSeen());
  const [expanded, setExpanded] = useState(false);
  const welcomeBubbleShown = useRef(false);

  const due = reminders.filter((item) => item.status === "due");
  const personaAnna = barnOffice;
  const chips = useMemo(() => {
    if (personaAnna && annaStatus?.suggestedPrompts?.length) return annaStatus.suggestedPrompts;
    return promptsForPath(pathname, personaAnna);
  }, [annaStatus, pathname, personaAnna]);

  const hide = hiddenPath(pathname, search) || !!ai.drawer;
  const [dockSlot, setDockSlot] = useState<HTMLElement | null>(null);

  useLayoutEffect(() => {
    if (!barnOffice || hide) {
      setDockSlot(null);
      return;
    }
    const media = window.matchMedia("(max-width: 640px)");
    const sync = () => {
      const slot = media.matches ? document.querySelector<HTMLElement>("[data-barn-orb-slot]") : null;
      setDockSlot((current) => (current === slot ? current : slot));
    };
    sync();
    media.addEventListener("change", sync);
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      media.removeEventListener("change", sync);
      observer.disconnect();
    };
  }, [barnOffice, hide, pathname]);

  const loadReminders = useCallback(async (force = false) => {
    if (pollLock.current) return;
    const now = Date.now();
    if (!force && now - lastPoll.current < POLL_MS - 1000) return;
    pollLock.current = true;
    lastPoll.current = now;
    try {
      const items = await assistantApi.proactive();
      setReminders(items);
      const first = items.find((item) => item.status === "due");
      if (first && !open) {
        setBubble((current) => current ?? { text: first.title, reminder: first });
      } else if (!first && !open && !welcomeSeen() && !welcomeBubbleShown.current) {
        welcomeBubbleShown.current = true;
        setBubble((current) => current ?? { text: WELCOME_BUBBLE });
      }
    } catch {
      /* Keep the last reminder list if this poll fails. */
    } finally {
      pollLock.current = false;
    }
  }, [open]);

  useEffect(() => {
    void loadReminders(true);
    const tick = () => {
      if (document.hidden) return;
      void loadReminders();
    };
    const id = window.setInterval(tick, POLL_MS);
    const onVis = () => {
      if (!document.hidden) void loadReminders();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [loadReminders]);

  useEffect(() => {
    const hear = (event: Event) => {
      const question = (event as CustomEvent<string>).detail;
      setShowPricing(false);
      setOpen(true);
      setTab("chat");
      setBubble(null);
      if (!welcomeSeen()) setWelcomeOpen(true);
      if (typeof question === "string" && question.trim()) {
        markWelcomeSeen();
        setWelcomeOpen(false);
        void sendRef.current(question);
      }
    };
    window.addEventListener("stayblz-ask-anna", hear);
    return () => window.removeEventListener("stayblz-ask-anna", hear);
  }, []);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeDrawer();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const reloadPaid = useCallback(async () => {
    if (!active?.id) {
      setPaidFailed(true);
      return null;
    }
    try {
      const body = await api.get<{ hasPaymentMethod?: boolean; features?: PaidFeatureOffer[] }>("/api/workspace/billing/feature-consents", {
        headers: { "X-Stayblz-Stable": active.id },
      });
      const row = body.features?.find((item) => item.featureKey === "barn_assistant") ?? null;
      setPaidFeature(row);
      setHasPaymentMethod(body.hasPaymentMethod === true);
      setPaidFailed(!Array.isArray(body.features));
      return row;
    } catch {
      setPaidFeature(null);
      setPaidFailed(true);
      return null;
    }
  }, [active?.id]);

  async function ensurePaid() {
    const row = paidFeature ?? (await reloadPaid());
    if (!row) return false;
    if (row.approved) return true;
    const ok = await askPaidFeature(row, hasPaymentMethod);
    if (ok) await reloadPaid();
    return ok;
  }

  useEffect(() => {
    if (!open || !personaAnna) return;
    setStatusFailed(false);
    billing
      .annaStatus()
      .then((next) => {
        setAnnaStatus(next);
        setStatusFailed(false);
      })
      .catch(() => {
        setAnnaStatus(null);
        setStatusFailed(true);
      });
    void reloadPaid();
  }, [billing, open, personaAnna, reloadPaid]);

  function scrollLogToLatest(smooth = false) {
    const log = logRef.current;
    if (!log) return;
    if (showPricing || (welcomeOpen && lines.length === 0)) log.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" });
    else log.scrollTo({ top: log.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }

  useEffect(() => {
    scrollLogToLatest(false);
  }, [lines, pending, open, tab, welcomeOpen, error, walkthroughHelp, state, showPricing]);

  useLayoutEffect(() => {
    if (!open) return;
    const drawer = drawerRef.current;
    if (!drawer) return;
    const vv = window.visualViewport;
    const apply = () => {
      const fit = readOrbViewportFit();
      if (fit.keyboardOpen) {
        drawer.classList.add("is-kb");
        drawer.style.setProperty("--ai-orb-kb-bottom", `${fit.bottom}px`);
        drawer.style.setProperty("--ai-orb-kb-height", `${fit.height}px`);
        requestAnimationFrame(() => scrollLogToLatest(true));
      } else {
        drawer.classList.remove("is-kb");
        drawer.style.removeProperty("--ai-orb-kb-bottom");
        drawer.style.removeProperty("--ai-orb-kb-height");
      }
    };
    apply();
    vv?.addEventListener("resize", apply);
    vv?.addEventListener("scroll", apply);
    window.addEventListener("resize", apply);
    return () => {
      vv?.removeEventListener("resize", apply);
      vv?.removeEventListener("scroll", apply);
      window.removeEventListener("resize", apply);
      drawer.classList.remove("is-kb");
      drawer.style.removeProperty("--ai-orb-kb-bottom");
      drawer.style.removeProperty("--ai-orb-kb-height");
    };
  }, [open, expanded, tab]);

  useEffect(() => {
    return () => {
      listenRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  function dismissWelcome() {
    markWelcomeSeen();
    setWelcomeOpen(false);
  }

  function openDrawer() {
    setShowPricing(false);
    setOpen(true);
    setTab("chat");
    setBubble(null);
    setExpanded(false);
    if (!welcomeSeen()) setWelcomeOpen(true);
  }

  function closeDrawer() {
    if (welcomeOpen) dismissWelcome();
    setShowPricing(false);
    setOpen(false);
    setExpanded(false);
    setComposing(false);
    listenRef.current?.stop();
    stopSpeaking();
    setState("idle");
  }

  function speak(text: string) {
    if (muted || !text.trim()) {
      setState("idle");
      return;
    }
    setState("speaking");
    speakReply(text, () => setState("idle"));
  }

  async function openConsentFromBlock(caught: unknown) {
    const blocked = paidFeatureBlock(caught);
    if (!blocked) return false;
    const ok = await askPaidFeature(blocked.feature, blocked.hasPaymentMethod);
    if (ok) await reloadPaid();
    return ok;
  }

  function failSend(message: string, caught: unknown) {
    const fallback = personaAnna ? "Anna couldn't answer just now. Please try again." : ASSISTANT_SEND_FAILED;
    const raw = caught instanceof Error ? caught.message.trim() : "";
    const friendly = raw.length >= 24 || /try again|can't reach|taking too long|session has ended|don't have access/i.test(raw);
    setError(friendly ? raw : fallback);
    setFailedAsk(message);
    setWalkthroughHelp(isWalkthroughAsk(message) ? pageOverviewForPath(pathname, personaAnna) : "");
    setState("idle");
  }

  async function send(text: string, retry = false) {
    const message = text.trim();
    if (!message || busy) return;
    setBusy(true);
    setError("");
    setFailedAsk("");
    setWalkthroughHelp("");
    setState("thinking");
    if (!retry) setLines((all) => [...all, { id: `u-${Date.now()}`, role: "user", text: message, messageId: null }]);
    setDraft("");
    setComposing(false);
    setOpen(true);
    setTab("chat");
    if (welcomeOpen) dismissWelcome();
    try {
      const turn = await assistantApi.chat({
        message,
        threadId,
        pathname,
        search,
        pageContext: {
          ...pageContextFromDocument(pathname, search),
          barnOffice: personaAnna ? "1" : "0",
          stableId: active?.id ?? "",
          stableName: active?.name ?? "",
        },
        barnOffice: personaAnna,
        stableId: active?.id,
      });
      applyTurn(turn);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 402 && personaAnna) {
        const ok = await openConsentFromBlock(caught);
        if (ok) {
          try {
            const turn = await assistantApi.chat({
              message,
              threadId,
              pathname,
              search,
              pageContext: {
                ...pageContextFromDocument(pathname, search),
                barnOffice: "1",
                stableId: active?.id ?? "",
                stableName: active?.name ?? "",
              },
              barnOffice: true,
              stableId: active?.id,
            });
            applyTurn(turn);
            return;
          } catch (retryCaught) {
            failSend(message, retryCaught);
            return;
          }
        }
        setState("idle");
        return;
      }
      failSend(message, caught);
    } finally {
      setBusy(false);
    }
  }
  sendRef.current = send;

  function applyTurn(turn: AssistantTurn) {
    if (turn.threadId) setThreadId(turn.threadId);
    const lineId = turn.messageId || `a-${Date.now()}`;
    const nextPath = safeReturnTo(turn.navigateTo);
    setLines((all) => [...all, { id: lineId, role: "assistant", text: turn.reply, messageId: turn.messageId, navigateTo: nextPath }]);
    setPending(turn.pendingAction);
    setError("");
    setFailedAsk("");
    setWalkthroughHelp("");
    setBubble({ text: turn.reply });
    speak(turn.reply);
    if (nextPath) navigate(nextPath);
    if (turn.highlight) scheduleWalkthroughHighlight(turn.highlight);
  }

  async function confirm() {
    if (!pending || confirmLock.current) return;
    confirmLock.current = true;
    setBusy(true);
    setError("");
    try {
      if (personaAnna) {
        if (paidFailed) {
          setError("Anna's approval couldn't be loaded. Try again.");
          return;
        }
        if (!(await ensurePaid())) return;
      }
      await assistantApi.confirm(pending, active?.id);
      setLines((all) => [...all, { id: `a-${Date.now()}`, role: "assistant", text: "Done. I saved that after you confirmed.", messageId: null }]);
      setPending(null);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 402 && personaAnna) {
        const ok = await openConsentFromBlock(caught);
        if (ok && pending) {
          try {
            await assistantApi.confirm(pending, active?.id);
            setLines((all) => [...all, { id: `a-${Date.now()}`, role: "assistant", text: "Done. I saved that after you confirmed.", messageId: null }]);
            setPending(null);
            return;
          } catch (retryCaught) {
            setError(retryCaught instanceof Error ? retryCaught.message : "That confirm didn't go through.");
            return;
          }
        }
        return;
      }
      setError(caught instanceof Error ? caught.message : "That confirm didn't go through.");
    } finally {
      confirmLock.current = false;
      setBusy(false);
    }
  }

  async function cancelPending() {
    if (!pending || confirmLock.current) return;
    confirmLock.current = true;
    try {
      await assistantApi.cancel(pending, active?.id).catch(() => undefined);
      setPending(null);
      setLines((all) => [...all, { id: `a-${Date.now()}`, role: "assistant", text: "Cancelled. Nothing was sent.", messageId: null }]);
    } finally {
      confirmLock.current = false;
    }
  }

  function syncDraft(value: string) {
    setDraft(value.slice(0, 500));
  }

  function listen() {
    if (state === "listening") {
      listenRef.current?.stop();
      setState("idle");
      return;
    }
    if (!speechSupported()) {
      setError(personaAnna ? "This browser can't hear speech. Type to Anna instead." : "This browser can't hear speech. Type instead.");
      setFailedAsk("");
      setWalkthroughHelp("");
      setOpen(true);
      return;
    }
    setError("");
    setState("listening");
    listenRef.current = startListening(
      (said) => setDraft(said),
      () => {
        listenRef.current = null;
        setState((current) => (current === "listening" ? "idle" : current));
      },
    );
    setOpen(true);
  }

  async function rate(line: Line, rating: "up" | "down") {
    setLines((all) => all.map((item) => (item.id === line.id ? { ...item, rating } : item)));
    if (rating === "down") setNoteFor(line.id);
    await assistantApi.feedback({ threadId, messageId: line.messageId, rating }).catch(() => undefined);
  }

  async function sendNote(line: Line) {
    const correction = note.trim();
    setNoteFor(null);
    setNote("");
    if (!correction) return;
    await assistantApi.feedback({ threadId, messageId: line.messageId, rating: "down", note: correction }).catch(() => undefined);
  }

  async function addReminder() {
    const title = customTitle.trim();
    if (!title) return;
    const created = await assistantApi.addReminder({ title, kind: "custom" });
    setReminders((all) => [created, ...all.filter((item) => item.id !== created.id)]);
    setCustomTitle("");
  }

  async function completeReminder(item: AssistantReminder) {
    await assistantApi.completeReminder(item.id);
    setReminders((all) => all.filter((row) => row.id !== item.id));
    setBubble((current) => (current?.reminder?.id === item.id ? null : current));
  }

  async function snoozeReminder(item: AssistantReminder) {
    await assistantApi.snoozeReminder(item.id);
    setReminders((all) => all.map((row) => (row.id === item.id ? { ...row, status: "snoozed" } : row)));
    setBubble((current) => (current?.reminder?.id === item.id ? null : current));
  }

  function jumpReminder(item: AssistantReminder) {
    const path = safeReturnTo(item.path);
    setShowPricing(false);
    setOpen(false);
    setBubble(null);
    if (path) navigate(path);
    else {
      setOpen(true);
      setTab("reminders");
    }
  }

  if (hide) return null;

  const amounts = pending ? pendingAmounts(pending) : [];
  const heading = personaAnna ? "Anna · Barn Office" : "Stayblz AI";
  const composerLabel = personaAnna ? "Ask Anna" : "Message Stayblz AI";

  const launcher = (
    <>
      {bubble && !open ? (
        <div className="ai-orb-bubble" role="note" aria-label="Stayblz AI message">
          <button
            type="button"
            className="ai-orb-bubble-open"
            onClick={() => {
              if (bubble.reminder) {
                setOpen(true);
                setTab("reminders");
                setBubble(null);
                return;
              }
              openDrawer();
            }}
          >
            <p>{bubble.text}</p>
          </button>
          <button type="button" className="ai-orb-bubble-dismiss" aria-label="Dismiss" onClick={() => setBubble(null)}>
            ×
          </button>
        </div>
      ) : null}

      <button
        type="button"
        className={`ai-ask ai-orb is-compact is-${state}${due.length ? " has-due" : ""}${dockSlot ? " is-docked" : ""}`}
        aria-label="Ask Stayblz AI"
        aria-expanded={open}
        onClick={() => {
          if (open) closeDrawer();
          else openDrawer();
        }}
      >
        <span className="ai-orb-halo" aria-hidden="true" />
        <OrbGlass state={state} />
        {due.length ? <span className="ai-orb-badge">{due.length > 9 ? "9+" : due.length}</span> : null}
      </button>
    </>
  );

  return (
    <>
      {dockSlot ? createPortal(launcher, dockSlot) : launcher}

      {open
        ? createPortal(
            <>
              <button type="button" className="ai-scrim ai-orb-scrim" aria-label="Close Stayblz AI" onClick={closeDrawer} />
              <aside
                ref={drawerRef}
                className={`ai-drawer ai-orb-drawer gx-layer${personaAnna ? " anna-panel" : ""}${expanded ? " is-expanded" : ""}`}
                data-theme={shellTheme()}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
              >
                <div className="ai-orb-handle">
                  <button
                    type="button"
                    aria-label={expanded ? "Collapse assistant" : "Expand assistant"}
                    onClick={() => setExpanded((current) => !current)}
                  />
                </div>
                <header className="ai-drawer-head">
                  <div className="ai-orb-head-top">
                    <div className="ai-drawer-title ai-orb-title">
                      <span className="ai-orb-mini" aria-hidden="true">
                        <OrbGlass state={state} />
                      </span>
                      <h2 id={titleId}>{heading}</h2>
                    </div>
                    <div className="ai-orb-head-actions">
                      <button
                        type="button"
                        className="ai-quiet ai-orb-icon ai-orb-help"
                        aria-label="What can you do?"
                        onClick={() => {
                          setTab("chat");
                          setWelcomeOpen(true);
                        }}
                      >
                        ?
                      </button>
                      <button
                        type="button"
                        className="ai-quiet ai-orb-icon"
                        aria-label={muted ? "Unmute" : "Mute"}
                        aria-pressed={!muted}
                        onClick={() => {
                          const next = !muted;
                          setMuted(next);
                          writeMuted(next);
                          if (next) stopSpeaking();
                        }}
                      >
                        {muted ? (
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                            <path d="M4 10v4h3l4 3V7L7 10H4z" />
                            <path d="m16 9 5 6M21 9l-5 6" />
                          </svg>
                        ) : (
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                            <path d="M4 10v4h3l4 3V7L7 10H4z" />
                            <path d="M16 9.5a4 4 0 0 1 0 5M18.5 7a7 7 0 0 1 0 10" />
                          </svg>
                        )}
                      </button>
                      <button ref={closeRef} type="button" className="ai-quiet ai-orb-icon" aria-label="Close" onClick={closeDrawer}>
                        ×
                      </button>
                    </div>
                  </div>
                  <div className="ai-orb-tabs" role="tablist" aria-label="Stayblz AI">
                    <button type="button" role="tab" aria-selected={tab === "chat"} onClick={() => setTab("chat")}>
                      Chat
                    </button>
                    <button type="button" role="tab" aria-selected={tab === "reminders"} onClick={() => setTab("reminders")}>
                      Reminders
                    </button>
                  </div>
                </header>
                <div className={`ai-drawer-body${personaAnna ? " anna-log" : ""}`} ref={logRef}>
                  {showPricing && personaAnna ? (
                    <AnnaShowcase
                      offer={annaStatus?.offer}
                      statusFailed={statusFailed}
                      onBack={() => setShowPricing(false)}
                      onApprove={() => {
                        void ensurePaid().then((ok) => {
                          if (ok) setShowPricing(false);
                        });
                      }}
                    />
                  ) : tab === "reminders" ? (
                    <section className="ai-orb-reminders" aria-label="Reminders">
                      {reminders.length === 0 ? <p className="ai-copy">No due reminders right now.</p> : null}
                      {reminders.map((item) => (
                        <article key={item.id} className="ai-orb-reminder">
                          <p className="ai-micro">{reminderKindLabel(item.kind)}</p>
                          <strong>{item.title}</strong>
                          {item.body ? <p>{item.body}</p> : null}
                          {item.dueAt ? <p className="ai-copy">Due {item.dueAt}</p> : null}
                          <div className="ai-orb-reminder-actions">
                            <button type="button" className="ai-go" onClick={() => jumpReminder(item)}>
                              {item.actionLabel || "Open"}
                            </button>
                            <button type="button" className="ai-quiet" onClick={() => void snoozeReminder(item)}>
                              Snooze
                            </button>
                            <button type="button" className="ai-quiet" onClick={() => void completeReminder(item)}>
                              Done
                            </button>
                          </div>
                        </article>
                      ))}
                      <form
                        className="ai-orb-add"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void addReminder();
                        }}
                      >
                        <input value={customTitle} onChange={(event) => setCustomTitle(event.target.value)} placeholder="Add a reminder" aria-label="Add a reminder" maxLength={160} />
                        <button type="submit" className="ai-quiet" disabled={!customTitle.trim()}>
                          Add
                        </button>
                      </form>
                    </section>
                  ) : (
                    <>
                      {personaAnna && paidFeature && !paidFeature.approved ? (
                        <p className="anna-price-link">
                          <button type="button" className="bl-link" onClick={() => setShowPricing(true)}>
                            See Anna pricing and details
                          </button>
                        </p>
                      ) : null}
                      {welcomeOpen ? (
                        <section className="ai-orb-welcome" aria-label="What Stayblz AI can do">
                          <div className="ai-orb-welcome-head">
                            <strong>What Stayblz AI can do</strong>
                            <button type="button" className="ai-quiet" onClick={dismissWelcome}>
                              Got it
                            </button>
                          </div>
                          <ul>
                            {WELCOME_POINTS.map((point) => (
                              <li key={point.title}>
                                <b>{point.title}</b>
                                <span>{point.text}</span>
                              </li>
                            ))}
                          </ul>
                          <div className="anna-prompts">
                            {welcomePrompts(personaAnna).map((prompt) => (
                              <button
                                key={prompt}
                                type="button"
                                className="ai-orb-chip"
                                onClick={() => {
                                  dismissWelcome();
                                  void send(prompt);
                                }}
                              >
                                {prompt}
                              </button>
                            ))}
                          </div>
                        </section>
                      ) : null}
                      {lines.length === 0 ? (
                        <div className="ai-orb-msg">
                          <AssistantMark personaAnna={personaAnna} />
                          <p className="ai-orb-line">
                            {personaAnna
                              ? annaStatus?.welcome ?? "Hi, I'm Anna. Ask me who owes money, or how Barn Office works."
                              : "Hi, I'm Stayblz AI. Ask me about this page, a due task, or where to go next."}
                          </p>
                        </div>
                      ) : null}
                      {personaAnna && annaStatus?.checklist && annaStatus.checklist.done < annaStatus.checklist.total && lines.length === 0 ? (
                        <div className="anna-card">
                          <strong>Setup checklist</strong>
                          <p>
                            {annaStatus.checklist.done} of {annaStatus.checklist.total} done
                          </p>
                          <button type="button" className="ai-quiet" onClick={() => void send("Walk me through Barn Office setup")}>
                            Walk me through setup
                          </button>
                        </div>
                      ) : null}
                      {lines.map((line) => (
                        <div key={line.id} className={`ai-orb-msg${line.role === "user" ? " is-user" : ""}`}>
                          {line.role === "assistant" ? <AssistantMark personaAnna={personaAnna} /> : null}
                          <div>
                            <p className="ai-orb-line">{line.text}</p>
                            {line.role === "assistant" && line.navigateTo ? (
                              <button
                                type="button"
                                className="ai-orb-chip"
                                onClick={() => {
                                  const path = safeReturnTo(line.navigateTo ?? null);
                                  if (!path) return;
                                  setShowPricing(false);
                                  setOpen(false);
                                  navigate(path);
                                }}
                              >
                                Open page
                              </button>
                            ) : null}
                            {line.role === "assistant" ? (
                              <div className="ai-orb-feedback">
                                <button type="button" className="ai-quiet ai-orb-icon" aria-label="Helpful" aria-pressed={line.rating === "up"} onClick={() => void rate(line, "up")}>
                                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                                    <path d="M7 11v9H4v-9h3zm3 9h7.2a2 2 0 0 0 2-1.6l1.2-6A2 2 0 0 0 18.4 10H14l.6-3.2A2 2 0 0 0 12.6 4L10 11" />
                                  </svg>
                                </button>
                                <button type="button" className="ai-quiet ai-orb-icon" aria-label="Not helpful" aria-pressed={line.rating === "down"} onClick={() => void rate(line, "down")}>
                                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                                    <path d="M17 13V4h3v9h-3zm-3-9H6.8a2 2 0 0 0-2 1.6l-1.2 6A2 2 0 0 0 5.6 14H10l-.6 3.2A2 2 0 0 0 11.4 20L14 13" />
                                  </svg>
                                </button>
                              </div>
                            ) : null}
                            {noteFor === line.id ? (
                              <form
                                className="ai-orb-note"
                                onSubmit={(event) => {
                                  event.preventDefault();
                                  void sendNote(line);
                                }}
                              >
                                <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="What should I change?" aria-label="Correction note" maxLength={240} />
                                <button type="submit" className="ai-quiet">
                                  Send note
                                </button>
                              </form>
                            ) : null}
                          </div>
                        </div>
                      ))}
                      {state === "thinking" ? (
                        <div className="ai-orb-msg ai-orb-thinking" role="status" aria-live="polite">
                          <span className="ai-orb-mini ai-orb-mark" aria-hidden="true">
                            <OrbGlass state="thinking" />
                          </span>
                          <p className="ai-orb-line">
                            <span className="ai-orb-think-dots" aria-hidden="true">
                              <i />
                              <i />
                              <i />
                            </span>
                            Thinking…
                          </p>
                        </div>
                      ) : null}
                      {pending ? (
                        <div className="anna-card" role="group" aria-label={personaAnna ? "Confirm with Anna" : "Confirm with Stayblz AI"}>
                          <strong>{pending.title}</strong>
                          <p>{pending.summary}</p>
                          {amounts.map((row) => (
                            <p key={row}>{row}</p>
                          ))}
                          <div className="anna-actions">
                            <button type="button" className="btn btn-primary" onClick={() => void confirm()} disabled={busy}>
                              {pending.confirmLabel}
                            </button>
                            <button type="button" className="btn btn-quiet" onClick={() => void cancelPending()} disabled={busy}>
                              Not now
                            </button>
                          </div>
                        </div>
                      ) : null}
                      {lines.length === 0 ? (
                        <div className="anna-prompts">
                          {chips.map((prompt) => (
                            <button key={prompt} type="button" className="ai-orb-chip" onClick={() => void send(prompt)}>
                              {prompt}
                            </button>
                          ))}
                        </div>
                      ) : null}
                      {walkthroughHelp ? (
                        <div className="ai-orb-msg">
                          <AssistantMark personaAnna={personaAnna} />
                          <p className="ai-orb-line">{walkthroughHelp}</p>
                        </div>
                      ) : null}
                      {error ? (
                        <div className="ai-orb-fail" role="alert">
                          <p>{error}</p>
                          {failedAsk ? (
                            <button type="button" className="ai-go" onClick={() => void send(failedAsk, true)} disabled={busy}>
                              Retry
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </>
                  )}
                </div>
                {tab === "chat" && !showPricing ? (
                  <form
                    className="ai-orb-compose anna-compose"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void send(draft);
                    }}
                  >
                    <input
                      ref={composeRef}
                      value={draft}
                      onChange={(event) => syncDraft(event.target.value)}
                      onInput={(event) => syncDraft(event.currentTarget.value)}
                      onCompositionStart={(event) => {
                        event.currentTarget.classList.add("is-composing", "has-value");
                        setComposing(true);
                        if (event.currentTarget.value) syncDraft(event.currentTarget.value);
                      }}
                      onCompositionUpdate={(event) => {
                        const live = event.currentTarget.value || event.data || "";
                        if (live) {
                          event.currentTarget.classList.add("has-value");
                          syncDraft(live);
                        }
                      }}
                      onCompositionEnd={(event) => {
                        event.currentTarget.classList.remove("is-composing");
                        setComposing(false);
                        syncDraft(event.currentTarget.value);
                      }}
                      placeholder={draft || composing ? "" : composerLabel}
                      aria-label={composerLabel}
                      maxLength={500}
                      autoComplete="off"
                      className={`${draft || composing ? "has-value" : ""}${composing ? " is-composing" : ""}`.trim() || undefined}
                    />
                    <button type="button" className="ai-quiet" onClick={listen} disabled={busy} aria-pressed={state === "listening"} aria-label={state === "listening" ? "Listening…" : "Speak"}>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                        <rect x="9" y="3" width="6" height="11" rx="3" />
                        <path d="M6 11a6 6 0 0 0 12 0M12 17v4" />
                      </svg>
                    </button>
                    <button
                      type="submit"
                      className={`ai-go${state === "thinking" ? " is-busy" : ""}`}
                      disabled={busy || !draft.trim()}
                      aria-label="Send"
                      aria-busy={state === "thinking" || undefined}
                    >
                      {state === "thinking" ? (
                        <span className="ai-orb-send-spin" aria-hidden="true" />
                      ) : (
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <path d="M5 12h12M13 6l6 6-6 6" />
                        </svg>
                      )}
                    </button>
                  </form>
                ) : null}
              </aside>
            </>,
            document.body,
          )
        : null}
    </>
  );
}

/** Kept so older imports still resolve. The global launcher is the orb. */
export function AskStayblz() {
  return <StayblzAiOrb />;
}
