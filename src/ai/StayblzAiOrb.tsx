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
import AssistantMarkdown from "./assistantMarkdown";
import { chipsForRoute, reminderKindLabel, type AssistantChip, type AssistantPendingAction, type AssistantReminder, type AssistantTurn } from "./assistantParse";
import {
  defaultReminderDueAt,
  formatReminderDue,
  parseReminderPhrase,
  reminderDateTimeInput,
  reminderDueFromInput,
  reminderDueInHours,
  reminderDueTomorrowAt,
} from "./reminderWhen";
import { isWalkthroughAsk, pageContextFromDocument, pageOverviewForPath, promptsForPath } from "./assistantPrompts";
import {
  createSpeechQueue,
  readMuted,
  speakReply,
  speechSupported,
  startListening,
  stopSpeaking,
  takeCompleteSentences,
  unlockSpeech,
  writeMuted,
  type SpeechQueue,
} from "./assistantSpeech";
import { assistantStatusLabel, sanitizeAssistantHistory } from "./assistantStream";
import { scheduleWalkthroughHighlight } from "./assistantWalkthrough";
import { markWelcomeSeen, WELCOME_BUBBLE, WELCOME_POINTS, welcomePrompts, welcomeSeen } from "./assistantWelcome";
import { useAi } from "./context";
import OrbGlass from "./OrbGlass";
import { readOrbViewportFit } from "./orbViewport";
import "../components/billing/stable/anna.css";
import "./ai.css";
import "./orb.css";

type OrbState = "idle" | "listening" | "thinking" | "speaking";
type Line = {
  id: string;
  role: "user" | "assistant";
  text: string;
  messageId: string | null;
  rating?: "up" | "down";
  chips?: AssistantChip[];
};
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
  const abortRef = useRef<AbortController | null>(null);
  const turnSeq = useRef(0);
  const liveLineId = useRef<string | null>(null);
  const voiceModeRef = useRef(false);
  const mutedRef = useRef(false);
  const speechQueueRef = useRef<SpeechQueue | null>(null);
  const spokenTail = useRef("");
  const spokenFull = useRef("");
  const voiceListenRef = useRef<() => void>(() => undefined);
  const linesRef = useRef<Line[]>([]);
  const busyRef = useRef(false);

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
  const [remindersPending, setRemindersPending] = useState(false);
  const [annaStatus, setAnnaStatus] = useState<AnnaStatus | null>(null);
  const [customTitle, setCustomTitle] = useState("");
  const [customDue, setCustomDue] = useState(() => reminderDateTimeInput(defaultReminderDueAt()));
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const confirmLock = useRef(false);
  const sendRef = useRef<(text: string, retry?: boolean) => Promise<void>>(async () => undefined);
  const [showPricing, setShowPricing] = useState(false);
  const [statusFailed, setStatusFailed] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(() => !welcomeSeen());
  const [expanded, setExpanded] = useState(false);
  const [liveStatus, setLiveStatus] = useState("Thinking…");
  const [voiceMode, setVoiceMode] = useState(false);
  const welcomeBubbleShown = useRef(false);
  mutedRef.current = muted;
  voiceModeRef.current = voiceMode;
  busyRef.current = busy;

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
      const listed = await assistantApi.listReminders();
      setReminders(listed.items);
      setRemindersPending(listed.migrationPending);
      const items = listed.items;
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
    if (welcomeOpen && lines.length === 0) log.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" });
    else log.scrollTo({ top: log.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }

  useEffect(() => {
    scrollLogToLatest(false);
  }, [lines, pending, open, tab, welcomeOpen, error, walkthroughHelp, state]);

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
    linesRef.current = lines;
  }, [lines]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      listenRef.current?.stop();
      speechQueueRef.current?.cancel();
      stopSpeaking();
    };
  }, []);

  function dismissWelcome() {
    markWelcomeSeen();
    setWelcomeOpen(false);
  }

  function openDrawer() {
    setOpen(true);
    setTab("chat");
    setBubble(null);
    setExpanded(false);
    if (!welcomeSeen()) setWelcomeOpen(true);
  }

  function haltTurn(opts?: { keepVoice?: boolean }) {
    turnSeq.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    liveLineId.current = null;
    speechQueueRef.current?.cancel();
    speechQueueRef.current = null;
    spokenTail.current = "";
    spokenFull.current = "";
    listenRef.current?.stop();
    listenRef.current = null;
    stopSpeaking();
    setBusy(false);
    setLiveStatus("Thinking…");
    if (!opts?.keepVoice) {
      voiceModeRef.current = false;
      setVoiceMode(false);
    }
    setState("idle");
  }

  function closeDrawer() {
    if (welcomeOpen) dismissWelcome();
    haltTurn();
    setOpen(false);
    setExpanded(false);
    setComposing(false);
  }

  function speak(text: string, onEnd?: () => void) {
    if (mutedRef.current || !text.trim()) {
      setState("idle");
      onEnd?.();
      return;
    }
    setState("speaking");
    speakReply(text, () => {
      setState("idle");
      onEnd?.();
    });
  }

  function finishVoiceTurn() {
    if (!voiceModeRef.current) {
      setState("idle");
      return;
    }
    setState("idle");
    window.setTimeout(() => {
      if (voiceModeRef.current && !listenRef.current) voiceListenRef.current();
    }, 180);
  }

  function speakVoiceReply(reply: string) {
    if (mutedRef.current || !reply.trim()) {
      finishVoiceTurn();
      return;
    }
    const queue = speechQueueRef.current ?? createSpeechQueue(() => finishVoiceTurn());
    speechQueueRef.current = queue;
    const spoken = spokenFull.current;
    if (spoken && !reply.startsWith(spoken) && reply.trim() !== spoken.trim()) {
      queue.cancel();
      const next = createSpeechQueue(() => finishVoiceTurn());
      speechQueueRef.current = next;
      spokenTail.current = "";
      spokenFull.current = reply;
      setState("speaking");
      next.flush(reply);
      return;
    }
    const rest = reply.startsWith(spoken) ? reply.slice(spoken.length) : spoken ? "" : reply;
    const tail = `${spokenTail.current}${rest}`.trim();
    spokenTail.current = "";
    spokenFull.current = reply;
    setState("speaking");
    queue.flush(tail);
  }

  function enqueueVoiceDelta(chunk: string) {
    if (!voiceModeRef.current || mutedRef.current) return;
    spokenFull.current += chunk;
    spokenTail.current += chunk;
    const taken = takeCompleteSentences(spokenTail.current);
    spokenTail.current = taken.rest;
    if (!taken.sentences.length) return;
    const queue = speechQueueRef.current ?? createSpeechQueue(() => finishVoiceTurn());
    speechQueueRef.current = queue;
    setState("speaking");
    for (const sentence of taken.sentences) queue.enqueue(sentence);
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
    if (voiceModeRef.current) finishVoiceTurn();
  }

  function chatBody(message: string, signal: AbortSignal, historyLines: Line[]) {
    return {
      message,
      threadId,
      pathname,
      search,
      history: sanitizeAssistantHistory(historyLines),
      signal,
      pageContext: {
        ...pageContextFromDocument(pathname, search),
        barnOffice: personaAnna ? "1" : "0",
        stableId: active?.id ?? "",
        stableName: active?.name ?? "",
      },
      barnOffice: personaAnna,
      stableId: active?.id,
    };
  }

  async function send(text: string, retry = false) {
    const message = text.trim();
    if (!message) return;
    if (busy) haltTurn({ keepVoice: voiceModeRef.current });
    unlockSpeech();
    const seq = ++turnSeq.current;
    const abort = new AbortController();
    abortRef.current = abort;
    liveLineId.current = null;
    spokenTail.current = "";
    spokenFull.current = "";
    speechQueueRef.current?.cancel();
    speechQueueRef.current = voiceModeRef.current && !mutedRef.current ? createSpeechQueue(() => finishVoiceTurn()) : null;
    listenRef.current?.stop();
    listenRef.current = null;
    setBusy(true);
    setError("");
    setFailedAsk("");
    setWalkthroughHelp("");
    setLiveStatus("Thinking…");
    setState("thinking");
    const historyLines = retry && linesRef.current.at(-1)?.role === "user" ? linesRef.current.slice(0, -1) : linesRef.current;
    if (!retry) setLines((all) => [...all, { id: `u-${Date.now()}`, role: "user", text: message, messageId: null }]);
    setDraft("");
    setComposing(false);
    setOpen(true);
    setTab("chat");
    if (welcomeOpen) dismissWelcome();
    const showDelta = (chunk: string) => {
      if (seq !== turnSeq.current) return;
      setLines((all) => {
        const liveId = liveLineId.current;
        if (liveId) {
          return all.map((line) => (line.id === liveId ? { ...line, text: `${line.text}${chunk}` } : line));
        }
        const id = `a-live-${Date.now()}`;
        liveLineId.current = id;
        return [...all, { id, role: "assistant", text: chunk, messageId: null }];
      });
      enqueueVoiceDelta(chunk);
    };
    try {
      const turn = await assistantApi.chatTurn(chatBody(message, abort.signal, historyLines), {
        onStatus: (status) => {
          if (seq !== turnSeq.current) return;
          setLiveStatus(assistantStatusLabel(status));
        },
        onDelta: showDelta,
      });
      if (seq !== turnSeq.current) return;
      applyTurn(turn);
    } catch (caught) {
      if (seq !== turnSeq.current || abort.signal.aborted || (caught instanceof DOMException && caught.name === "AbortError")) {
        return;
      }
      if (caught instanceof ApiError && caught.status === 402 && personaAnna) {
        const ok = await openConsentFromBlock(caught);
        if (ok) {
          try {
            const turn = await assistantApi.chatTurn(chatBody(message, abort.signal, historyLines), {
              onStatus: (status) => {
                if (seq !== turnSeq.current) return;
                setLiveStatus(assistantStatusLabel(status));
              },
              onDelta: showDelta,
            });
            if (seq !== turnSeq.current) return;
            applyTurn(turn);
            return;
          } catch (retryCaught) {
            if (seq !== turnSeq.current || abort.signal.aborted) return;
            failSend(message, retryCaught);
            return;
          }
        }
        setState("idle");
        return;
      }
      if (liveLineId.current) {
        const liveId = liveLineId.current;
        liveLineId.current = null;
        setLines((all) => all.filter((line) => line.id !== liveId));
      }
      failSend(message, caught);
    } finally {
      if (seq === turnSeq.current) {
        abortRef.current = null;
        setBusy(false);
      }
    }
  }
  sendRef.current = send;

  function applyTurn(turn: AssistantTurn) {
    if (turn.threadId) setThreadId(turn.threadId);
    const lineId = turn.messageId || liveLineId.current || `a-${Date.now()}`;
    const chips = chipsForRoute(turn.chips ?? [], pathname);
    const liveId = liveLineId.current;
    setLines((all) => {
      if (liveId && all.some((line) => line.id === liveId)) {
        return all.map((line) => (line.id === liveId ? { ...line, id: lineId, text: turn.reply, messageId: turn.messageId, chips } : line));
      }
      return [...all, { id: lineId, role: "assistant", text: turn.reply, messageId: turn.messageId, chips }];
    });
    liveLineId.current = null;
    setPending(turn.pendingAction);
    setError("");
    setFailedAsk("");
    setWalkthroughHelp("");
    setLiveStatus("Thinking…");
    setBubble({ text: turn.reply });
    if (voiceModeRef.current) speakVoiceReply(turn.reply);
    else speak(turn.reply);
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

  function speechUnavailable() {
    setError(personaAnna ? "This browser can't hear speech. Type to Anna instead." : "This browser can't hear speech. Type instead.");
    setFailedAsk("");
    setWalkthroughHelp("");
    setOpen(true);
    setState("idle");
  }

  function listen() {
    if (voiceModeRef.current) {
      interruptVoice();
      return;
    }
    if (state === "listening") {
      listenRef.current?.stop();
      setState("idle");
      return;
    }
    if (!speechSupported()) {
      speechUnavailable();
      return;
    }
    unlockSpeech();
    setError("");
    setState("listening");
    listenRef.current = startListening(
      (said) => setDraft(said),
      () => {
        listenRef.current = null;
        setState((current) => (current === "listening" ? "idle" : current));
      },
      { interim: true },
    );
    setOpen(true);
  }

  function startVoiceListen() {
    if (!voiceModeRef.current) return;
    if (!speechSupported()) {
      speechUnavailable();
      voiceModeRef.current = false;
      setVoiceMode(false);
      return;
    }
    listenRef.current?.stop();
    setError("");
    setDraft("");
    setState("listening");
    setOpen(true);
    setTab("chat");
    let heard = "";
    let submitted = false;
    const handle = startListening(
      (said) => {
        heard = said;
        setDraft(said);
      },
      () => {
        listenRef.current = null;
        if (!voiceModeRef.current) {
          setState((current) => (current === "listening" ? "idle" : current));
          return;
        }
        if (submitted) return;
        const said = heard.trim();
        if (said) {
          submitted = true;
          setDraft("");
          void sendRef.current(said);
          return;
        }
        setState((current) => (current === "listening" ? "idle" : current));
        window.setTimeout(() => {
          if (voiceModeRef.current && !listenRef.current && !busyRef.current) startVoiceListen();
        }, 240);
      },
      {
        interim: true,
        onFinal: (said) => {
          heard = said;
          setDraft(said);
        },
        onError: (code) => {
          if (code === "not-allowed" || code === "service-not-allowed") {
            setError("Microphone access is needed for voice chat. You can still type, or tap Speak to dictate.");
            voiceModeRef.current = false;
            setVoiceMode(false);
            setState("idle");
          }
        },
      },
    );
    listenRef.current = handle;
    if (!handle) {
      speechUnavailable();
      voiceModeRef.current = false;
      setVoiceMode(false);
    }
  }
  voiceListenRef.current = startVoiceListen;

  function startVoiceMode() {
    unlockSpeech();
    if (!speechSupported()) {
      speechUnavailable();
      return;
    }
    if (welcomeOpen) dismissWelcome();
    voiceModeRef.current = true;
    setVoiceMode(true);
    setOpen(true);
    setTab("chat");
    startVoiceListen();
  }

  function endVoiceMode() {
    haltTurn();
  }

  function interruptVoice() {
    if (!voiceModeRef.current) {
      haltTurn();
      return;
    }
    haltTurn({ keepVoice: true });
    startVoiceListen();
  }

  function stopLiveTurn() {
    if (voiceModeRef.current) {
      interruptVoice();
      return;
    }
    haltTurn();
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

  function syncReminderTitle(value: string) {
    const next = value.slice(0, 160);
    setCustomTitle(next);
    const parsed = parseReminderPhrase(next);
    if (parsed) setCustomDue(reminderDateTimeInput(parsed));
  }

  async function addReminder() {
    const title = customTitle.trim();
    const dueAt = reminderDueFromInput(customDue);
    if (!title || !dueAt) return;
    try {
      const created = await assistantApi.addReminder({ title, dueAt, kind: "custom" });
      setReminders((all) => [created, ...all.filter((item) => item.id !== created.id)]);
      setRemindersPending(false);
      setCustomTitle("");
      setCustomDue(reminderDateTimeInput(defaultReminderDueAt()));
    } catch (caught) {
      if (caught instanceof ApiError && (caught.code === "migration_pending" || /waiting for database setup/i.test(caught.message))) {
        setRemindersPending(true);
        return;
      }
      setError(caught instanceof Error ? caught.message : "That reminder couldn't be saved.");
    }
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

  async function deleteReminder(item: AssistantReminder) {
    await assistantApi.deleteReminder(item.id);
    setReminders((all) => all.filter((row) => row.id !== item.id));
    setBubble((current) => (current?.reminder?.id === item.id ? null : current));
  }

  async function copyReply(line: Line) {
    try {
      await navigator.clipboard.writeText(line.text);
      setCopiedId(line.id);
      window.setTimeout(() => setCopiedId((current) => (current === line.id ? null : current)), 1600);
    } catch {
      setCopiedId(null);
    }
  }

  function jumpReminder(item: AssistantReminder) {
    const path = safeReturnTo(item.path);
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
                        title="What can you do?"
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
                        title={muted ? "Unmute" : "Mute"}
                        aria-pressed={!muted}
                        onClick={() => {
                          const next = !muted;
                          setMuted(next);
                          mutedRef.current = next;
                          writeMuted(next);
                          if (next) {
                            speechQueueRef.current?.cancel();
                            speechQueueRef.current = null;
                            stopSpeaking();
                            if (voiceModeRef.current && state === "speaking") finishVoiceTurn();
                            else if (state === "speaking") setState("idle");
                          }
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
                      <button ref={closeRef} type="button" className="ai-quiet ai-orb-icon" aria-label="Close" title="Close" onClick={closeDrawer}>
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
                <div
                  className={`ai-drawer-body${personaAnna ? " anna-log" : ""}`}
                  ref={logRef}
                  onClick={(event) => {
                    if ((event.target as HTMLElement).closest("button, input, a, textarea, label")) return;
                    if (voiceMode && (state === "speaking" || state === "thinking")) interruptVoice();
                  }}
                >
                  {showPricing && personaAnna ? (
                    <AnnaShowcase
                      offer={annaStatus?.offer}
                      statusFailed={statusFailed}
                      onApprove={() => {
                        void ensurePaid().then((ok) => {
                          if (ok) setShowPricing(false);
                        });
                      }}
                    />
                  ) : tab === "reminders" ? (
                    <section className="ai-orb-reminders" aria-label="Reminders">
                      {remindersPending ? (
                        <p className="ai-orb-pending" role="status">
                          Reminders storage is waiting for database setup
                        </p>
                      ) : null}
                      {reminders.length === 0 && !remindersPending ? <p className="ai-copy">No due reminders right now.</p> : null}
                      {reminders.map((item) => (
                        <article key={item.id} className="ai-orb-reminder">
                          <p className="ai-micro">{reminderKindLabel(item.kind)}</p>
                          <strong>{item.title}</strong>
                          {item.body ? <p>{item.body}</p> : null}
                          {item.dueAt ? <p className="ai-copy">{formatReminderDue(item.dueAt) || item.dueAt}</p> : null}
                          <div className="ai-orb-reminder-actions">
                            {item.path ? (
                              <button type="button" className="ai-go" onClick={() => jumpReminder(item)}>
                                {item.actionLabel || "Open"}
                              </button>
                            ) : null}
                            <button type="button" className="ai-quiet" onClick={() => void snoozeReminder(item)}>
                              Snooze
                            </button>
                            <button type="button" className="ai-quiet" onClick={() => void completeReminder(item)}>
                              Done
                            </button>
                            <button type="button" className="ai-quiet" onClick={() => void deleteReminder(item)}>
                              Delete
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
                        <input
                          value={customTitle}
                          onChange={(event) => syncReminderTitle(event.target.value)}
                          placeholder="Add a reminder"
                          aria-label="Add a reminder"
                          maxLength={160}
                        />
                        <label className="ai-orb-due">
                          <span>Date and time</span>
                          <input
                            type="datetime-local"
                            value={customDue}
                            onChange={(event) => setCustomDue(event.target.value)}
                            aria-label="Reminder date and time"
                            required
                          />
                        </label>
                        <div className="ai-orb-due-presets" role="group" aria-label="Quick reminder times">
                          <button type="button" className="ai-quiet" onClick={() => setCustomDue(reminderDateTimeInput(reminderDueInHours(1)))}>
                            In 1 hour
                          </button>
                          <button type="button" className="ai-quiet" onClick={() => setCustomDue(reminderDateTimeInput(reminderDueTomorrowAt(9)))}>
                            Tomorrow 9 AM
                          </button>
                          <button type="button" className="ai-quiet" onClick={() => setCustomDue(reminderDateTimeInput(reminderDueTomorrowAt(12)))}>
                            Tomorrow noon
                          </button>
                        </div>
                        <button type="submit" className="ai-quiet" disabled={!customTitle.trim() || !reminderDueFromInput(customDue) || remindersPending}>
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
                            {line.role === "assistant" && !line.id.startsWith("a-live-") ? (
                              <div className="ai-orb-line">
                                <AssistantMarkdown text={line.text} />
                              </div>
                            ) : (
                              <p className="ai-orb-line">{line.text}</p>
                            )}
                            {line.role === "assistant" && line.chips?.length ? (
                              <div className="ai-orb-reply-chips">
                                {line.chips.map((chip) => (
                                  <button
                                    key={`${chip.label}-${chip.navigateTo}`}
                                    type="button"
                                    className="ai-orb-chip"
                                    onClick={() => {
                                      const path = safeReturnTo(chip.navigateTo);
                                      if (!path) return;
                                      setOpen(false);
                                      navigate(path);
                                      if (chip.highlight) scheduleWalkthroughHighlight(chip.highlight);
                                    }}
                                  >
                                    {chip.label}
                                  </button>
                                ))}
                              </div>
                            ) : null}
                            {line.role === "assistant" && !line.id.startsWith("a-live-") ? (
                              <div className="ai-orb-feedback">
                                <button type="button" className="ai-quiet ai-orb-copy" onClick={() => void copyReply(line)}>
                                  {copiedId === line.id ? "Copied" : "Copy"}
                                </button>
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
                        <div className="ai-orb-msg ai-orb-thinking" role="status" aria-live="polite" data-live-status={liveStatus}>
                          <span className="ai-orb-mini ai-orb-mark" aria-hidden="true">
                            <OrbGlass state="thinking" />
                          </span>
                          <p className="ai-orb-line">
                            <span className="ai-orb-think-dots" aria-hidden="true">
                              <i />
                              <i />
                              <i />
                            </span>
                            {liveStatus}
                          </p>
                          <button type="button" className="ai-quiet ai-orb-stop" onClick={stopLiveTurn} aria-label="Stop">
                            Stop
                          </button>
                        </div>
                      ) : null}
                      {voiceMode && (state === "speaking" || state === "listening" || state === "thinking") ? (
                        <div className="ai-orb-voice-live" role="status" aria-live="polite">
                          <p>{state === "listening" ? "Listening…" : state === "speaking" ? "Speaking…" : liveStatus}</p>
                          <button type="button" className="ai-quiet ai-orb-stop" onClick={interruptVoice} aria-label="Interrupt">
                            Interrupt
                          </button>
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
                  <div className="ai-orb-foot">
                    <div className="ai-orb-voicebar">
                      {voiceMode ? (
                        <>
                          <p className="ai-orb-voicebar-status">{state === "listening" ? "Listening…" : state === "speaking" ? "Speaking…" : state === "thinking" ? liveStatus : "Voice chat on"}</p>
                          <button type="button" className="ai-go ai-orb-end-voice" onClick={endVoiceMode} aria-label="End Voice">
                            End Voice
                          </button>
                        </>
                      ) : (
                        <button type="button" className="ai-quiet ai-orb-voice-start" onClick={startVoiceMode} aria-label="Start voice chat">
                          Voice chat
                        </button>
                      )}
                    </div>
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
                      <button type="button" className="ai-quiet" onClick={listen} disabled={busy && !voiceMode} aria-pressed={state === "listening"} aria-label={state === "listening" ? "Listening…" : "Speak"}>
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
                  </div>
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
