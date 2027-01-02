import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { api, ApiError } from "../api";
import { money } from "../components/billing/billingApi";
import { askPaidFeature, paidFeatureBlock, safeReturnTo, type PaidFeatureOffer } from "../components/billing/PaidFeature";
import AnnaShowcase from "../components/billing/stable/AnnaShowcase";
import { useStableBilling, type AnnaStatus } from "../components/billing/stable/stableBillingApi";
import { annaPricingHeld, useFeatures } from "../features/flags";
import { useWorkspace } from "../workspace";
import { afterShellBadgeIdle } from "../shellIdle";
import { assistantApi, ASSISTANT_SEND_FAILED } from "./assistantApi";
import { captureVideoFrame, compressImageFile, type AssistantImageAttachment } from "./assistantAttach";
import { cameraErrorMessage, startCamera, stopCamera, type CameraFacing } from "./assistantCamera";
import AssistantMarkdown, { stripAssistantReplyFences } from "./assistantMarkdown";
import { chipsForRoute, reminderKindLabel, splitStoredStakesCard, type AssistantChip, type AssistantChoice, type AssistantPendingAction, type AssistantReminder, type AssistantTurn } from "./assistantParse";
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
  cancelSpeechPlayback,
  createSpeechQueue,
  isSpeechMuted,
  markMicStopped,
  readMuted,
  setSpeechMuted,
  speakReply,
  speechSupported,
  startListening,
  subscribeMuted,
  subscribeNaturalVoiceNotice,
  NATURAL_VOICE_NOTICE,
  takeCompleteSentences,
  unlockSpeech,
  writeMuted,
  type SpeechQueue,
} from "./assistantSpeech";
import { assistantStatusLabel, sanitizeAssistantHistory } from "./assistantStream";
import { readSavedThreads, threadTitleFromLines, upsertSavedThread, type SavedOrbThread } from "./assistantThreads";
import { scheduleWalkthroughHighlight } from "./assistantWalkthrough";
import { markWelcomeSeen, WELCOME_POINTS, welcomePrompts, welcomeSeen } from "./assistantWelcome";
import { useAi } from "./context";
import OrbGlass from "./OrbGlass";
import { readOrbViewportFit } from "./orbViewport";
import "../components/billing/stable/anna.css";
import "./ai.css";
import "./orb.css";

const VOICE_PLAYBACK_ERROR = "Voice playback didn't start. Tap the speaker icon to try again.";

type OrbState = "idle" | "listening" | "thinking" | "speaking";
type Line = {
  id: string;
  role: "user" | "assistant";
  text: string;
  messageId: string | null;
  rating?: "up" | "down";
  chips?: AssistantChip[];
  choices?: AssistantChoice[];
  choicesUsed?: boolean;
  attachments?: AssistantImageAttachment[];
  done?: boolean;
  notice?: string | null;
  stakesCard?: string | null;
};
type Pane = "chat" | "reminders";
type SendExtras = {
  attachments?: AssistantImageAttachment[];
  liveVision?: boolean;
  voiceMode?: boolean;
  choiceStableId?: string;
};
type SettledConfirm = {
  action: AssistantPendingAction;
  outcome: "confirmed" | "canceled";
};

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

function hiddenPath(pathname: string) {
  if (/^\/(messages|team-messages)\/[^/]+$/.test(pathname)) return true;
  if (/^\/paddock\/[a-z]{4}-[a-z]{4}$/.test(pathname)) return true;
  return false;
}

function finishedAssistant(line: Line) {
  return line.role === "assistant" && line.done !== false && !line.id.startsWith("a-live-");
}

function withoutNotice(text: string, notice: string) {
  const trimmed = text.trim();
  if (!notice) return trimmed;
  if (trimmed === notice) return "";
  if (trimmed.startsWith(notice)) return trimmed.slice(notice.length).trim();
  return trimmed;
}

function AssistantReplyBody({ line }: { line: Line }) {
  const notice = line.notice?.trim() || "";
  const reply = withoutNotice(line.text, notice);
  const split = notice ? splitStoredStakesCard(reply) : null;
  const card = line.stakesCard?.trim() || split?.card || "";
  const before = split?.before ?? (card && notice ? reply.replace(card, "").trim() : reply);
  const showCard = Boolean(notice && card);
  return (
    <>
      {notice && !showCard ? (
        <p className="ai-orb-degraded" role="status">
          {notice}
        </p>
      ) : null}
      {showCard && before && before !== card ? (
        <div className="ai-orb-line">
          <AssistantMarkdown text={before} streaming={line.done === false} />
        </div>
      ) : null}
      {notice && showCard ? (
        <p className="ai-orb-degraded" role="status">
          {notice}
        </p>
      ) : null}
      {showCard ? (
        <div className="ai-orb-line ai-orb-stakes-card" aria-label="Stored stakes">
          <AssistantMarkdown text={card} streaming={false} />
        </div>
      ) : reply ? (
        <div className="ai-orb-line">
          <AssistantMarkdown text={reply} streaming={line.done === false} />
        </div>
      ) : null}
    </>
  );
}

function historyText(line: Line) {
  const text = line.text.trim();
  if (text) return text;
  if (line.attachments?.length) return line.attachments.length === 1 ? "Photo attached." : `${line.attachments.length} photos attached.`;
  return "";
}

const POLL_MS = 90_000;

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
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const libraryInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pollLock = useRef(false);
  const lastPoll = useRef(0);
  const loadSeq = useRef(0);
  const keepReminderIds = useRef(new Set<string>());
  const listenRef = useRef<{ stop: () => void } | null>(null);
  const speakingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const turnSeq = useRef(0);
  const liveLineId = useRef<string | null>(null);
  const voiceModeRef = useRef(false);
  const liveVisionRef = useRef(false);
  const mutedRef = useRef(readMuted());
  const speechQueueRef = useRef<SpeechQueue | null>(null);
  const spokenTail = useRef("");
  const spokenFull = useRef("");
  const voiceListenRef = useRef<() => void>(() => undefined);
  const linesRef = useRef<Line[]>([]);
  const busyRef = useRef(false);
  const addingLock = useRef(false);
  const pendingSend = useRef<SendExtras>({});

  const [open, setOpen] = useState(false);
  const [pane, setPane] = useState<Pane>("chat");
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [replyMore, setReplyMore] = useState<string | null>(null);
  const [state, setState] = useState<OrbState>("idle");
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState("");
  const [composing, setComposing] = useState(false);
  const [pendingPhotos, setPendingPhotos] = useState<AssistantImageAttachment[]>([]);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [recent, setRecent] = useState<SavedOrbThread[]>(() => readSavedThreads());
  const [pending, setPending] = useState<AssistantPendingAction | null>(null);
  const [settled, setSettled] = useState<SettledConfirm | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [failedAsk, setFailedAsk] = useState("");
  const [failedAction, setFailedAction] = useState<"confirm" | "cancel" | null>(null);
  const [walkthroughHelp, setWalkthroughHelp] = useState("");
  const [muted, setMuted] = useState(() => readMuted());
  const [reminders, setReminders] = useState<AssistantReminder[]>([]);
  const [remindersPending, setRemindersPending] = useState(false);
  const [annaStatus, setAnnaStatus] = useState<AnnaStatus | null>(null);
  const pricingHeld = annaPricingHeld(flags.annaPricing, annaStatus?.offer);
  const [customTitle, setCustomTitle] = useState("");
  const [customDue, setCustomDue] = useState(() => reminderDateTimeInput(defaultReminderDueAt()));
  const [addingReminder, setAddingReminder] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const confirmLock = useRef(false);
  const sendRef = useRef<(text: string, retry?: boolean, extras?: SendExtras) => Promise<void>>(async () => undefined);
  const [showPricing, setShowPricing] = useState(false);
  const [statusFailed, setStatusFailed] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(() => !welcomeSeen());
  const [liveStatus, setLiveStatus] = useState("Thinking…");
  const [speechNotice, setSpeechNotice] = useState("");
  const [voiceMode, setVoiceMode] = useState(false);
  const [liveVision, setLiveVision] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<CameraFacing>("environment");
  const [cameraError, setCameraError] = useState("");
  const [liveCaption, setLiveCaption] = useState("");
  mutedRef.current = muted;
  voiceModeRef.current = voiceMode;
  liveVisionRef.current = liveVision;
  busyRef.current = busy;

  useLayoutEffect(() => {
    setSpeechMuted(muted);
    if (muted) setError((current) => (current === VOICE_PLAYBACK_ERROR ? "" : current));
  }, [muted]);

  useEffect(() => subscribeMuted((next) => {
    mutedRef.current = next;
    setMuted(next);
  }), []);

  useEffect(() => subscribeNaturalVoiceNotice(() => setSpeechNotice(NATURAL_VOICE_NOTICE)), []);

  const due = reminders.filter((item) => item.status === "due");
  const personaAnna = barnOffice;
  const chips = useMemo(() => {
    if (personaAnna && annaStatus?.suggestedPrompts?.length) return annaStatus.suggestedPrompts;
    return promptsForPath(pathname, personaAnna, Boolean(active));
  }, [active, annaStatus, pathname, personaAnna]);

  const hide = hiddenPath(pathname) || !!ai.drawer;

  const mergeReminders = useCallback((server: AssistantReminder[], local: AssistantReminder[]) => {
    const extras = local.filter((item) => keepReminderIds.current.has(item.id) && !server.some((row) => row.id === item.id));
    for (const item of server) keepReminderIds.current.delete(item.id);
    return [...extras, ...server];
  }, []);

  const loadReminders = useCallback(async (force = false) => {
    if (pollLock.current && !force) return;
    const now = Date.now();
    if (!force && now - lastPoll.current < POLL_MS - 1000) return;
    const seq = ++loadSeq.current;
    pollLock.current = true;
    lastPoll.current = now;
    try {
      const listed = await assistantApi.listReminders();
      if (seq !== loadSeq.current) return;
      setReminders((current) => mergeReminders(listed.items, current));
      setRemindersPending(listed.migrationPending);
    } catch {
      /* Keep the last reminder list if this poll fails. */
    } finally {
      if (seq === loadSeq.current) pollLock.current = false;
    }
  }, [mergeReminders]);

  useEffect(() => {
    let id = 0;
    const stopIdle = afterShellBadgeIdle(() => {
      void loadReminders(true);
      const tick = () => {
        if (document.hidden) return;
        void loadReminders();
      };
      id = window.setInterval(tick, POLL_MS);
    });
    const onVis = () => {
      if (!document.hidden) void loadReminders();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stopIdle();
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [loadReminders]);

  useEffect(() => {
    const hear = (event: Event) => {
      const question = (event as CustomEvent<string>).detail;
      setShowPricing(false);
      setOpen(true);
      setPane("chat");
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
    const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
    const hashAnna = window.location.hash === "#anna";
    const asked = params.get("ask") === "1" || (barnOffice && (params.get("anna") === "1" || hashAnna));
    if (!asked) return;
    setShowPricing(false);
    setOpen(true);
    setPane("chat");
    if (!welcomeSeen()) setWelcomeOpen(true);
    params.delete("anna");
    params.delete("ask");
    const nextSearch = params.toString();
    navigate(
      { pathname, search: nextSearch ? `?${nextSearch}` : "", hash: hashAnna ? "" : window.location.hash },
      { replace: true },
    );
  }, [barnOffice, navigate, pathname, search]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (liveVisionRef.current) {
          stopLiveVision();
          return;
        }
        if (menuOpen || moreOpen || attachOpen) {
          setMenuOpen(false);
          setMoreOpen(false);
          setAttachOpen(false);
          return;
        }
        closeDrawer();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, menuOpen, moreOpen, attachOpen]);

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
    if (pricingHeld) return true;
    const row = paidFeature ?? (await reloadPaid());
    if (!row) return false;
    if (row.approved) return true;
    const ok = await askPaidFeature(row, hasPaymentMethod);
    if (ok) await reloadPaid();
    return ok;
  }

  useEffect(() => {
    if (pricingHeld) setShowPricing(false);
  }, [pricingHeld]);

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
  }, [lines, pending, open, pane, welcomeOpen, error, walkthroughHelp, state, pendingPhotos, showPricing]);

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
  }, [open, pane, liveVision]);

  useEffect(() => {
    linesRef.current = lines;
  }, [lines]);

  useEffect(() => {
    if (!threadId || lines.length === 0) return;
    const saved = upsertSavedThread({
      id: threadId,
      title: threadTitleFromLines(lines),
      updatedAt: Date.now(),
      lines: lines.filter((line) => line.done !== false && !line.id.startsWith("a-live-")).map((line) => ({
        id: line.id,
        role: line.role,
        text: historyText(line),
        messageId: line.messageId,
      })),
    });
    setRecent(saved);
  }, [threadId, lines]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      listenRef.current?.stop();
      speechQueueRef.current?.cancel();
      cancelSpeechPlayback();
      stopCamera(streamRef.current);
    };
  }, []);

  useEffect(() => {
    if (!liveVision) {
      stopCamera(streamRef.current);
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      return;
    }
    let cancelled = false;
    setCameraError("");
    startCamera(cameraFacing)
      .then((stream) => {
        if (cancelled) {
          stopCamera(stream);
          return;
        }
        stopCamera(streamRef.current);
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
      })
      .catch((caught) => {
        if (!cancelled) setCameraError(cameraErrorMessage(caught));
      });
    return () => {
      cancelled = true;
      stopCamera(streamRef.current);
      streamRef.current = null;
    };
  }, [liveVision, cameraFacing]);

  function dismissWelcome() {
    markWelcomeSeen();
    setWelcomeOpen(false);
  }

  function openDrawer() {
    setShowPricing(false);
    setOpen(true);
    setPane("chat");
    setMenuOpen(false);
    setMoreOpen(false);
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
    markMicStopped();
    cancelSpeechPlayback();
    speakingRef.current = false;
    setSpeakingId(null);
    busyRef.current = false;
    setBusy(false);
    setLiveStatus("Thinking…");
    if (!opts?.keepVoice) {
      voiceModeRef.current = false;
      setVoiceMode(false);
    }
    setState("idle");
  }

  function stopLiveVision() {
    liveVisionRef.current = false;
    setLiveVision(false);
    setCameraError("");
    setLiveCaption("");
    stopCamera(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }

  function closeDrawer() {
    if (welcomeOpen) dismissWelcome();
    haltTurn();
    stopLiveVision();
    persistCurrentThread();
    setShowPricing(false);
    setOpen(false);
    setComposing(false);
    setMenuOpen(false);
    setMoreOpen(false);
    setAttachOpen(false);
    setReplyMore(null);
  }

  function persistCurrentThread() {
    if (!threadId || linesRef.current.length === 0) return;
    setRecent(
      upsertSavedThread({
        id: threadId,
        title: threadTitleFromLines(linesRef.current),
        updatedAt: Date.now(),
        lines: linesRef.current.filter((line) => !line.id.startsWith("a-live-")).map((line) => ({
          id: line.id,
          role: line.role,
          text: historyText(line),
          messageId: line.messageId,
        })),
      }),
    );
  }

  function startNewChat() {
    persistCurrentThread();
    haltTurn();
    setLines([]);
    setThreadId(null);
    setPending(null);
    setSettled(null);
    setDraft("");
    setPendingPhotos([]);
    setError("");
    setFailedAsk("");
    setWalkthroughHelp("");
    setPane("chat");
    setMenuOpen(false);
    setWelcomeOpen(false);
  }

  function openSavedThread(thread: SavedOrbThread) {
    persistCurrentThread();
    haltTurn();
    setThreadId(thread.id);
    setLines(thread.lines.map((line) => ({ ...line, done: true })));
    setPending(null);
    setSettled(null);
    setPane("chat");
    setMenuOpen(false);
    setWelcomeOpen(false);
  }

  function voiceMuted() {
    return mutedRef.current || isSpeechMuted() || readMuted();
  }

  function speechFailed() {
    if (voiceMuted()) return;
    setError(VOICE_PLAYBACK_ERROR);
  }

  function speak(text: string, onEnd?: () => void) {
    if (voiceMuted() || !text.trim()) {
      speakingRef.current = false;
      setState("idle");
      onEnd?.();
      return;
    }
    speakingRef.current = true;
    setState("speaking");
    speakReply(
      text,
      () => {
        speakingRef.current = false;
        setState("idle");
        onEnd?.();
      },
      speechFailed,
    );
  }

  function finishVoiceTurn() {
    speakingRef.current = false;
    if (!voiceModeRef.current) {
      setState("idle");
      return;
    }
    setState("idle");
    window.setTimeout(() => {
      if (voiceModeRef.current && !listenRef.current && !speakingRef.current && !busyRef.current) voiceListenRef.current();
    }, 180);
  }

  function speakVoiceReply(reply: string) {
    if (voiceMuted() || !reply.trim()) {
      finishVoiceTurn();
      return;
    }
    const queue = speechQueueRef.current ?? createSpeechQueue(() => finishVoiceTurn(), speechFailed);
    speechQueueRef.current = queue;
    const spoken = spokenFull.current;
    if (spoken && !reply.startsWith(spoken) && reply.trim() !== spoken.trim()) {
      queue.cancel();
      const next = createSpeechQueue(() => finishVoiceTurn());
      speechQueueRef.current = next;
      spokenTail.current = "";
      spokenFull.current = reply;
      speakingRef.current = true;
      setState("speaking");
      next.flush(reply);
      return;
    }
    const rest = reply.startsWith(spoken) ? reply.slice(spoken.length) : spoken ? "" : reply;
    const tail = `${spokenTail.current}${rest}`.trim();
    spokenTail.current = "";
    spokenFull.current = reply;
    speakingRef.current = true;
    setState("speaking");
    queue.flush(tail);
  }

  function enqueueVoiceDelta(chunk: string) {
    if (!voiceModeRef.current || voiceMuted()) return;
    spokenFull.current += chunk;
    spokenTail.current += chunk;
    const taken = takeCompleteSentences(spokenTail.current);
    spokenTail.current = taken.rest;
    if (!taken.sentences.length) return;
    const queue = speechQueueRef.current ?? createSpeechQueue(() => finishVoiceTurn(), speechFailed);
    speechQueueRef.current = queue;
    speakingRef.current = true;
    setState("speaking");
    for (const sentence of taken.sentences) queue.enqueue(sentence);
  }

  async function openConsentFromBlock(caught: unknown) {
    if (personaAnna && pricingHeld) return false;
    const blocked = paidFeatureBlock(caught);
    if (!blocked) return false;
    const ok = await askPaidFeature(blocked.feature, blocked.hasPaymentMethod);
    if (ok) await reloadPaid();
    return ok;
  }

  function dropLiveAssistantLine() {
    if (!liveLineId.current) return;
    const liveId = liveLineId.current;
    liveLineId.current = null;
    setLines((all) => all.filter((line) => line.id !== liveId));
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

  function chatBody(message: string, signal: AbortSignal, historyLines: Line[], extras: SendExtras) {
    return {
      message,
      threadId,
      pathname,
      search,
      history: sanitizeAssistantHistory(historyLines.map((line) => ({ role: line.role, text: historyText(line) }))),
      attachments: extras.attachments ?? [],
      liveVision: extras.liveVision === true,
      voiceMode: extras.voiceMode === true || voiceModeRef.current,
      signal,
      pageContext: {
        ...pageContextFromDocument(pathname, search),
        barnOffice: personaAnna ? "1" : "0",
        stableId: extras.choiceStableId || billing.stableId || active?.id || "",
        stableName: active?.name ?? "",
      },
      barnOffice: personaAnna,
      stableId: extras.choiceStableId || billing.stableId || active?.id,
      choiceStableId: extras.choiceStableId,
    };
  }

  async function send(text: string, retry = false, extras: SendExtras = {}) {
    const attachments = extras.attachments ?? (retry ? pendingSend.current.attachments : pendingPhotos);
    const live = extras.liveVision === true || liveVisionRef.current;
    const voice = extras.voiceMode === true || voiceModeRef.current;
    let message = text.trim();
    if (!message && attachments?.length) message = live ? "What do you see?" : "Please look at this photo.";
    if (!message) return;
    if (personaAnna && isWalkthroughAsk(message)) {
      setOpen(true);
      setPane("chat");
      setWalkthroughHelp(pageOverviewForPath(pathname, true));
      setDraft("");
      return;
    }
    if (busy) haltTurn({ keepVoice: voiceModeRef.current });
    if (!voiceMuted()) unlockSpeech();
    listenRef.current?.stop();
    listenRef.current = null;
    markMicStopped();
    const seq = ++turnSeq.current;
    const abort = new AbortController();
    abortRef.current = abort;
    liveLineId.current = null;
    spokenTail.current = "";
    spokenFull.current = "";
    speechQueueRef.current?.cancel();
    speechQueueRef.current = voiceModeRef.current && !voiceMuted() ? createSpeechQueue(() => finishVoiceTurn(), speechFailed) : null;
    pendingSend.current = { attachments, liveVision: live, voiceMode: voice, choiceStableId: extras.choiceStableId };
    setBusy(true);
    setError("");
    setFailedAsk("");
    setFailedAction(null);
    setWalkthroughHelp("");
    setLiveStatus("Thinking…");
    setState("thinking");
    const historyLines = retry && linesRef.current.at(-1)?.role === "user" ? linesRef.current.slice(0, -1) : linesRef.current;
    if (!retry) {
      setLines((all) => [...all, { id: `u-${Date.now()}`, role: "user", text: message, messageId: null, attachments, done: true }]);
    }
    setDraft("");
    setPendingPhotos([]);
    setComposing(false);
    setAttachOpen(false);
    setSettled(null);
    setOpen(true);
    setPane("chat");
    if (welcomeOpen) dismissWelcome();
    const showDelta = (chunk: string) => {
      if (seq !== turnSeq.current) return;
      setLiveCaption((current) => `${current}${chunk}`);
      setLines((all) => {
        const liveId = liveLineId.current;
        if (liveId) {
          return all.map((line) => (line.id === liveId ? { ...line, text: `${line.text}${chunk}` } : line));
        }
        const id = `a-live-${Date.now()}`;
        liveLineId.current = id;
        return [...all, { id, role: "assistant", text: chunk, messageId: null, done: false }];
      });
      enqueueVoiceDelta(chunk);
    };
    setLiveCaption("");
    const payload = { attachments, liveVision: live, voiceMode: voice, choiceStableId: extras.choiceStableId };
    try {
      const turn = await assistantApi.chatTurn(chatBody(message, abort.signal, historyLines, payload), {
        onStatus: (status) => {
          if (seq !== turnSeq.current) return;
          setLiveStatus(assistantStatusLabel(status));
        },
        onDelta: showDelta,
      });
      if (seq !== turnSeq.current) return;
      if (!turn.reply.trim()) {
        dropLiveAssistantLine();
        failSend(message, new ApiError(503, ASSISTANT_SEND_FAILED, "empty_reply"));
        return;
      }
      applyTurn(turn);
    } catch (caught) {
      if (seq !== turnSeq.current || abort.signal.aborted) return;
      if (caught instanceof ApiError && caught.status === 402 && personaAnna) {
        const ok = await openConsentFromBlock(caught);
        if (ok) {
          try {
            const turn = await assistantApi.chatTurn(chatBody(message, abort.signal, historyLines, payload), {
              onStatus: (status) => {
                if (seq !== turnSeq.current) return;
                setLiveStatus(assistantStatusLabel(status));
              },
              onDelta: showDelta,
            });
            if (seq !== turnSeq.current) return;
            if (!turn.reply.trim()) {
              dropLiveAssistantLine();
              failSend(message, new ApiError(503, ASSISTANT_SEND_FAILED, "empty_reply"));
              return;
            }
            applyTurn(turn);
            return;
          } catch (retryCaught) {
            if (seq !== turnSeq.current || abort.signal.aborted) return;
            dropLiveAssistantLine();
            failSend(message, retryCaught);
            return;
          }
        }
        setState("idle");
        return;
      }
      dropLiveAssistantLine();
      failSend(message, caught);
    } finally {
      if (seq === turnSeq.current) {
        abortRef.current = null;
        busyRef.current = false;
        setBusy(false);
        setState((current) => (current === "thinking" ? "idle" : current));
      }
    }
  }
  sendRef.current = send;

  function applyTurn(turn: AssistantTurn) {
    if (turn.threadId) setThreadId(turn.threadId);
    const lineId = turn.messageId || `a-${Date.now()}`;
    const chips = chipsForRoute(turn.chips ?? [], pathname);
    const choices = turn.choices ?? [];
    const liveId = liveLineId.current;
    const notice = turn.notice;
    const stakesCard = turn.stakesCard;
    setLines((all) => {
      if (liveId && all.some((line) => line.id === liveId)) {
        return all.map((line) => (line.id === liveId ? { ...line, id: lineId, text: turn.reply, messageId: turn.messageId, chips, choices, done: true, notice, stakesCard } : line));
      }
      return [...all, { id: lineId, role: "assistant", text: turn.reply, messageId: turn.messageId, chips, choices, done: true, notice, stakesCard }];
    });
    if (turn.usage) ai.noteUsage(turn.usage, { refresh: false });
    liveLineId.current = null;
    setPending(turn.pendingAction);
    setSettled(null);
    setError("");
    setFailedAsk("");
    setFailedAction(null);
    setWalkthroughHelp("");
    setLiveStatus("Thinking…");
    setLiveCaption(turn.reply);
    if (voiceMuted()) {
      cancelSpeechPlayback();
      speakingRef.current = false;
      setSpeakingId(null);
      setState("idle");
      setError((current) => (current === VOICE_PLAYBACK_ERROR ? "" : current));
      if (voiceModeRef.current) finishVoiceTurn();
    } else if (voiceModeRef.current) speakVoiceReply(turn.reply);
    else {
      speakingRef.current = false;
      setState("idle");
    }
    if (turn.highlight) scheduleWalkthroughHighlight(turn.highlight);
  }

  async function confirm() {
    if (!pending || confirmLock.current) return;
    confirmLock.current = true;
    setBusy(true);
    setError("");
    setFailedAction(null);
    try {
      if (personaAnna && !pricingHeld) {
        if (paidFailed) {
          setError("Anna's approval couldn't be loaded. Try again.");
          return;
        }
        if (!(await ensurePaid())) return;
      }
      await assistantApi.confirm(pending, actionStableId());
      setSettled({ action: pending, outcome: "confirmed" });
      setFailedAction(null);
      setLines((all) => [...all, { id: `a-${Date.now()}`, role: "assistant", text: "Done. I saved that after you confirmed.", messageId: null, done: true }]);
      setPending(null);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 402 && personaAnna) {
        const ok = await openConsentFromBlock(caught);
        if (ok && pending) {
          try {
            await assistantApi.confirm(pending, actionStableId());
            setSettled({ action: pending, outcome: "confirmed" });
            setFailedAction(null);
            setLines((all) => [...all, { id: `a-${Date.now()}`, role: "assistant", text: "Done. I saved that after you confirmed.", messageId: null, done: true }]);
            setPending(null);
            return;
          } catch (retryCaught) {
            setError(retryCaught instanceof Error ? retryCaught.message : "That confirm didn't go through.");
            setFailedAction("confirm");
            return;
          }
        }
        return;
      }
      setError(caught instanceof Error ? caught.message : "That confirm didn't go through.");
      setFailedAction("confirm");
    } finally {
      confirmLock.current = false;
      setBusy(false);
    }
  }

  async function cancelPending() {
    if (!pending || confirmLock.current) return;
    confirmLock.current = true;
    setError("");
    try {
      await assistantApi.cancel(pending, actionStableId());
      setSettled({ action: pending, outcome: "canceled" });
      setFailedAction(null);
      setPending(null);
      setLines((all) => [...all, { id: `a-${Date.now()}`, role: "assistant", text: "Cancelled. Nothing was sent.", messageId: null, done: true }]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That cancel didn't go through.");
      setFailedAction("cancel");
    } finally {
      confirmLock.current = false;
    }
  }

  function actionStableId() {
    return (billing.stableId || active?.id || "").trim() || undefined;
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

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setAttachOpen(false);
    try {
      const next: AssistantImageAttachment[] = [];
      for (const file of Array.from(files).slice(0, 4)) {
        if (!file.type.startsWith("image/")) continue;
        next.push(await compressImageFile(file));
      }
      if (next.length) setPendingPhotos((all) => [...all, ...next].slice(0, 4));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That photo couldn't be attached.");
    }
  }

  function liveFrameAttachment(): AssistantImageAttachment | null {
    const video = videoRef.current;
    if (!video) return null;
    return captureVideoFrame(video);
  }

  function sendLive(text = "") {
    const frame = liveFrameAttachment();
    const attachments = frame ? [frame] : [];
    void send(text, false, { attachments, liveVision: true, voiceMode: true });
  }

  function startVoiceListen() {
    if (!voiceModeRef.current) return;
    if (busyRef.current || speakingRef.current) return;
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
    setPane("chat");
    let heard = "";
    let submitted = false;
    const handle = startListening(
      (said) => {
        heard = said;
        setDraft(said);
      },
      () => {
        listenRef.current = null;
        markMicStopped();
        if (!voiceModeRef.current) {
          setState((current) => (current === "listening" ? "idle" : current));
          return;
        }
        if (submitted) return;
        const said = heard.trim();
        if (said) {
          submitted = true;
          setDraft("");
          if (liveVisionRef.current) sendLive(said);
          else void sendRef.current(said, false, { voiceMode: true });
          return;
        }
        setState((current) => (current === "listening" ? "idle" : current));
        window.setTimeout(() => {
          if (voiceModeRef.current && !listenRef.current && !busyRef.current && !speakingRef.current) startVoiceListen();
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
    if (!speechSupported()) {
      speechUnavailable();
      return;
    }
    if (welcomeOpen) dismissWelcome();
    if (mutedRef.current) {
      mutedRef.current = false;
      setMuted(false);
      writeMuted(false);
      setSpeechMuted(false);
    }
    unlockSpeech();
    voiceModeRef.current = true;
    setVoiceMode(true);
    setOpen(true);
    setPane("chat");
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

  function toggleVoice() {
    if (voiceModeRef.current) {
      endVoiceMode();
      return;
    }
    startVoiceMode();
  }

  function openLiveVision() {
    setAttachOpen(false);
    setPane("chat");
    setCameraFacing("environment");
    liveVisionRef.current = true;
    setLiveVision(true);
    setLiveCaption("");
    if (!voiceModeRef.current) startVoiceMode();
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
    if (!title || !dueAt || addingLock.current) return;
    addingLock.current = true;
    setAddingReminder(true);
    try {
      const created = await assistantApi.addReminder({ title, dueAt, kind: "custom" });
      keepReminderIds.current.add(created.id);
      setReminders((all) => [created, ...all.filter((item) => item.id !== created.id)]);
      setRemindersPending(false);
      setCustomTitle("");
      setCustomDue(reminderDateTimeInput(defaultReminderDueAt()));
      void loadReminders(true);
    } catch (caught) {
      if (caught instanceof ApiError && (caught.code === "migration_pending" || /waiting for database setup/i.test(caught.message))) {
        setRemindersPending(true);
        return;
      }
      setError(caught instanceof Error ? caught.message : "That reminder couldn't be saved.");
    } finally {
      addingLock.current = false;
      setAddingReminder(false);
    }
  }

  async function completeReminder(item: AssistantReminder) {
    await assistantApi.completeReminder(item.id);
    keepReminderIds.current.delete(item.id);
    setReminders((all) => all.filter((row) => row.id !== item.id));
  }

  async function snoozeReminder(item: AssistantReminder) {
    await assistantApi.snoozeReminder(item.id);
    setReminders((all) => all.map((row) => (row.id === item.id ? { ...row, status: "snoozed" } : row)));
  }

  async function deleteReminder(item: AssistantReminder) {
    await assistantApi.deleteReminder(item.id);
    keepReminderIds.current.delete(item.id);
    setReminders((all) => all.filter((row) => row.id !== item.id));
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

  function speakLine(line: Line) {
    if (speakingId === line.id) {
      cancelSpeechPlayback();
      speakingRef.current = false;
      setSpeakingId(null);
      setState("idle");
      return;
    }
    if (voiceMuted()) return;
    unlockSpeech();
    listenRef.current?.stop();
    listenRef.current = null;
    markMicStopped();
    cancelSpeechPlayback();
    setSpeakingId(line.id);
    speak(line.text, () => {
      setSpeakingId((current) => (current === line.id ? null : current));
      if (voiceModeRef.current) finishVoiceTurn();
    });
  }

  function retryLine(line: Line) {
    const index = lines.findIndex((item) => item.id === line.id);
    const prior = [...lines.slice(0, index)].reverse().find((item) => item.role === "user");
    setReplyMore(null);
    if (!prior) return;
    setLines((all) => all.filter((item) => item.id !== line.id));
    void send(prior.text, true, { attachments: prior.attachments });
  }

  function jumpReminder(item: AssistantReminder) {
    const path = safeReturnTo(item.path);
    setShowPricing(false);
    setOpen(false);
    if (path) navigate(path);
    else {
      setOpen(true);
      setPane("reminders");
    }
  }

  function toggleMute() {
    const next = !mutedRef.current;
    setMuted(next);
    mutedRef.current = next;
    writeMuted(next);
    setSpeechMuted(next);
    if (next) {
      speechQueueRef.current?.cancel();
      speechQueueRef.current = null;
      cancelSpeechPlayback();
      speakingRef.current = false;
      setSpeakingId(null);
      setError((current) => (current === VOICE_PLAYBACK_ERROR ? "" : current));
      if (voiceModeRef.current && state === "speaking") finishVoiceTurn();
      else if (state === "speaking") setState("idle");
    } else {
      unlockSpeech();
    }
  }

  if (hide) return null;

  const amounts = pending ? pendingAmounts(pending) : [];
  const heading = personaAnna ? "Anna · Barn Office" : "Stayblz AI";
  const composerLabel = personaAnna ? "Ask Anna" : "Ask Stayblz AI";
  const canSend = !!draft.trim() || pendingPhotos.length > 0;
  const lastAssistant = [...lines].reverse().find((line) => line.role === "assistant");
  const remainingIncluded = ai.usage?.included ?? ai.status?.includedRuns ?? null;
  const remainingRuns =
    ai.usage?.remaining ??
    (ai.usage?.used != null && remainingIncluded != null ? Math.max(0, remainingIncluded - ai.usage.used) : null);

  const launcher = (
    <button
      type="button"
      className={`ai-ask ai-orb is-compact is-${state}`}
      aria-label="Ask Stayblz AI"
      aria-expanded={open}
      onClick={() => {
        if (open) closeDrawer();
        else openDrawer();
      }}
    >
      <span className="ai-orb-halo" aria-hidden="true" />
      <span className="ai-orb-halo ai-orb-halo-b" aria-hidden="true" />
      <OrbGlass state={state} />
    </button>
  );

  const muteButton = (
    <button
      type="button"
      className={`ai-orb-pill-btn${muted ? " is-muted" : ""}`}
      aria-label={muted ? "Unmute voice" : "Mute voice"}
      title={muted ? "Unmute voice" : "Mute voice"}
      aria-pressed={muted}
      onClick={toggleMute}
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
  );

  return (
    <>
      {createPortal(launcher, document.body)}

      {open
        ? createPortal(
            <>
              <button type="button" className="ai-scrim ai-orb-scrim" aria-label="Close Stayblz AI" onClick={closeDrawer} />
              <aside
                ref={drawerRef}
                className={`ai-drawer ai-orb-drawer gx-layer${personaAnna ? " anna-panel" : ""}${liveVision ? " is-live" : ""}`}
                data-theme="light"
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
              >
                <div className="ai-orb-handle" aria-hidden="true">
                  <span />
                </div>
                {!liveVision ? (
                  <header className="ai-drawer-head ai-orb-float-head">
                    <button
                      type="button"
                      className="ai-orb-round"
                      aria-label="Menu"
                      aria-expanded={menuOpen}
                      onClick={() => {
                        setMoreOpen(false);
                        setMenuOpen((current) => !current);
                      }}
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                        <path d="M5 7h14M5 12h14M5 17h14" />
                      </svg>
                    </button>
                    <h2 id={titleId} className="ai-orb-float-title">
                      {heading}
                    </h2>
                    <div className="ai-orb-frost-pill">
                      {muteButton}
                      <button
                        type="button"
                        className="ai-orb-pill-btn"
                        aria-label="More options"
                        aria-expanded={moreOpen}
                        onClick={() => {
                          setMenuOpen(false);
                          setMoreOpen((current) => !current);
                        }}
                      >
                        …
                      </button>
                      <button
                        ref={closeRef}
                        type="button"
                        className="ai-orb-pill-btn ai-orb-pill-close"
                        aria-label="Close"
                        title="Close"
                        onClick={closeDrawer}
                      >
                        ×
                      </button>
                    </div>
                  </header>
                ) : (
                  <h2 id={titleId} className="ai-orb-sr-close">
                    {heading}
                  </h2>
                )}

                {menuOpen ? (
                  <nav className="ai-orb-menu" aria-label="Stayblz AI menu">
                    <button type="button" onClick={startNewChat}>
                      New Chat
                    </button>
                    <div className="ai-orb-menu-block">
                      <p>Recent Chats</p>
                      {recent.length === 0 ? <span className="ai-copy">No recent chats yet.</span> : null}
                      {recent.map((thread) => (
                        <button key={thread.id} type="button" onClick={() => openSavedThread(thread)}>
                          {thread.title}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPane("reminders");
                        setMenuOpen(false);
                      }}
                    >
                      Reminders
                      {due.length ? <span className="ai-orb-menu-badge">{due.length > 9 ? "9+" : due.length}</span> : null}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPane("chat");
                        setWelcomeOpen(true);
                        setMenuOpen(false);
                      }}
                    >
                      What can you do?
                    </button>
                    <button type="button" onClick={closeDrawer}>
                      Close
                    </button>
                  </nav>
                ) : null}

                {moreOpen ? (
                  <div className="ai-orb-more" role="menu" aria-label="More options">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setPane("reminders");
                        setMoreOpen(false);
                      }}
                    >
                      Reminders
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        startNewChat();
                        setMoreOpen(false);
                      }}
                    >
                      Clear chat
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        toggleMute();
                        setMoreOpen(false);
                      }}
                    >
                      {muted ? "Turn voice output on" : "Turn voice output off"}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setPane("chat");
                        setWelcomeOpen(true);
                        setMoreOpen(false);
                      }}
                    >
                      What can you do?
                    </button>
                    <button type="button" role="menuitem" onClick={closeDrawer}>
                      Close
                    </button>
                  </div>
                ) : null}

                {liveVision ? (
                  <div className="ai-orb-live">
                    <video ref={videoRef} className="ai-orb-live-video" playsInline muted autoPlay />
                    {cameraError ? (
                      <div className="ai-orb-live-error" role="alert">
                        <p>{cameraError}</p>
                      </div>
                    ) : null}
                    <div className="ai-orb-live-top">
                      <button type="button" className="ai-orb-round is-frost" aria-label="Close Live Camera" onClick={stopLiveVision}>
                        ×
                      </button>
                      <div className="ai-orb-frost-pill">
                        <button
                          type="button"
                          className="ai-orb-pill-btn"
                          aria-label="Flip Camera"
                          onClick={() => setCameraFacing((current) => (current === "environment" ? "user" : "environment"))}
                        >
                          Flip
                        </button>
                        {muteButton}
                      </div>
                    </div>
                    <p className="ai-orb-live-caption" aria-live="polite">
                      {stripAssistantReplyFences(liveCaption) || (state === "listening" ? "Listening…" : state === "thinking" ? liveStatus : "")}
                    </p>
                    <div className="ai-orb-live-foot">
                      <form
                        className="ai-orb-compose ai-orb-compose-live"
                        onSubmit={(event) => {
                          event.preventDefault();
                          if (!voiceMuted()) unlockSpeech();
                          sendLive(draft);
                        }}
                      >
                        <button type="button" className="ai-orb-round" aria-label="Close Live Camera" onClick={stopLiveVision}>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                            <path d="M4 8h3l2-2h6l2 2h3v10H4V8z" />
                            <circle cx="12" cy="13" r="3.2" />
                          </svg>
                        </button>
                        <span className={`ai-orb-live-indicator${state === "listening" ? " is-listening" : ""}${state === "speaking" ? " is-speaking" : ""}`}>
                          {state === "listening" ? "Listening…" : state === "speaking" ? "Speaking…" : state === "thinking" ? liveStatus : "Live"}
                        </span>
                        <button
                          type="button"
                          className="ai-orb-round"
                          aria-label={voiceMode ? "Stop voice conversation" : "Start voice conversation"}
                          aria-pressed={voiceMode}
                          onClick={() => {
                            if (!voiceMuted()) unlockSpeech();
                            toggleVoice();
                          }}
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                            <rect x="9" y="3" width="6" height="11" rx="3" />
                            <path d="M6 11a6 6 0 0 0 12 0M12 17v4" />
                          </svg>
                        </button>
                        <button type="submit" className="ai-orb-send" aria-label="Send" disabled={busy}>
                          Send
                        </button>
                      </form>
                    </div>
                  </div>
                ) : (
                  <>
                    <div
                      className={`ai-drawer-body${personaAnna ? " anna-log" : ""}`}
                      ref={logRef}
                      onClick={(event) => {
                        if ((event.target as HTMLElement).closest("button, input, a, textarea, label")) return;
                        setMenuOpen(false);
                        setMoreOpen(false);
                        setAttachOpen(false);
                        setReplyMore(null);
                        if (voiceMode && (state === "speaking" || state === "thinking")) interruptVoice();
                      }}
                    >
                      {showPricing && personaAnna && !pricingHeld ? (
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
                      ) : pane === "reminders" ? (
                        <section className="ai-orb-reminders" aria-label="Reminders">
                          <div className="ai-orb-pane-head">
                            <strong>Reminders</strong>
                            <button type="button" className="ai-quiet" onClick={() => setPane("chat")}>
                              Back to chat
                            </button>
                          </div>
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
                              {reminderDueFromInput(customDue) ? (
                                <span className="ai-orb-due-mt">{formatReminderDue(reminderDueFromInput(customDue))}</span>
                              ) : null}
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
                            <button
                              type="submit"
                              className="ai-quiet"
                              disabled={addingReminder || !customTitle.trim() || !reminderDueFromInput(customDue) || remindersPending}
                            >
                              {addingReminder ? "Adding…" : "Add"}
                            </button>
                          </form>
                        </section>
                      ) : (
                        <>
                          {remainingRuns != null ? (
                            <p className="ai-orb-quota">{remainingRuns} included runs left</p>
                          ) : null}
                          {speechNotice ? (
                            <p className="ai-orb-speech-notice" role="status">
                              {speechNotice}
                            </p>
                          ) : null}
                          {personaAnna && !pricingHeld && paidFeature && !paidFeature.approved ? (
                            <p className="anna-price-link">
                              <button type="button" className="bl-link" onClick={() => setShowPricing(true)}>
                                See Anna pricing and details
                              </button>
                            </p>
                          ) : null}
                          {welcomeOpen && !personaAnna ? (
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
                              <div>
                                {line.role === "user" ? (
                                  <div className="ai-orb-line">
                                    {line.attachments?.length ? (
                                      <div className="ai-orb-thumbs">
                                        {line.attachments.map((photo) => (
                                          <img key={photo.dataUrl.slice(-24)} src={photo.dataUrl} alt={photo.name} />
                                        ))}
                                      </div>
                                    ) : null}
                                    {line.text ? <p>{line.text}</p> : null}
                                  </div>
                                ) : (
                                  <AssistantReplyBody line={line} />
                                )}
                                {finishedAssistant(line) ? (
                                  <button type="button" className="ai-go ai-orb-reply-retry" onClick={() => retryLine(line)} disabled={busy}>
                                    Retry
                                  </button>
                                ) : null}
                                {line.role === "assistant" && line.choices?.length ? (
                                  <div className="ai-orb-choice-pills" role="group" aria-label="Quick choices">
                                    {line.choices.map((choice) => (
                                      <button
                                        key={`${choice.label}-${choice.prompt}-${choice.barnId ?? ""}`}
                                        type="button"
                                        className="ai-orb-choice"
                                        disabled={busy || line.choicesUsed}
                                        onClick={() => {
                                          const prompt = (choice.prompt || choice.label).trim();
                                          if (!prompt) return;
                                          setLines((all) => all.map((row) => (row.id === line.id ? { ...row, choicesUsed: true } : row)));
                                          void send(prompt, false, choice.barnId ? { choiceStableId: choice.barnId } : {});
                                        }}
                                      >
                                        {choice.label}
                                      </button>
                                    ))}
                                  </div>
                                ) : null}
                                {line.role === "assistant" && line.chips?.length ? (
                                  <div className="ai-orb-reply-chips" role="group" aria-label="Page links">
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
                                {finishedAssistant(line) ? (
                                  <div className="ai-orb-feedback" role="toolbar" aria-label="Reply actions">
                                    <button
                                      type="button"
                                      className="ai-orb-icon"
                                      aria-label={speakingId === line.id ? "Stop speaking" : "Read aloud"}
                                      onClick={() => speakLine(line)}
                                    >
                                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                                        <path d="M4 10v4h3l4 3V7L7 10H4z" />
                                        <path d="M16 9.5a4 4 0 0 1 0 5M18.5 7a7 7 0 0 1 0 10" />
                                      </svg>
                                    </button>
                                    <button type="button" className="ai-orb-icon ai-orb-copy" aria-label={copiedId === line.id ? "Copied" : "Copy"} onClick={() => void copyReply(line)}>
                                      {copiedId === line.id ? (
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                                          <path d="m5 12 5 5 9-10" />
                                        </svg>
                                      ) : (
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                                          <rect x="8" y="8" width="11" height="11" rx="2" />
                                          <path d="M5 16V6a2 2 0 0 1 2-2h10" />
                                        </svg>
                                      )}
                                    </button>
                                    <button type="button" className="ai-orb-icon" aria-label="Helpful" aria-pressed={line.rating === "up"} onClick={() => void rate(line, "up")}>
                                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                                        <path d="M7 11v9H4v-9h3zm3 9h7.2a2 2 0 0 0 2-1.6l1.2-6A2 2 0 0 0 18.4 10H14l.6-3.2A2 2 0 0 0 12.6 4L10 11" />
                                      </svg>
                                    </button>
                                    <button type="button" className="ai-orb-icon" aria-label="Not helpful" aria-pressed={line.rating === "down"} onClick={() => void rate(line, "down")}>
                                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                                        <path d="M17 13V4h3v9h-3zm-3-9H6.8a2 2 0 0 0-2 1.6l-1.2 6A2 2 0 0 0 5.6 14H10l-.6 3.2A2 2 0 0 0 11.4 20L14 13" />
                                      </svg>
                                    </button>
                                    <button
                                      type="button"
                                      className="ai-orb-icon"
                                      aria-label="More"
                                      aria-expanded={replyMore === line.id}
                                      onClick={() => setReplyMore((current) => (current === line.id ? null : line.id))}
                                    >
                                      …
                                    </button>
                                    {replyMore === line.id ? (
                                      <div className="ai-orb-reply-more" role="menu">
                                        <button
                                          type="button"
                                          role="menuitem"
                                          onClick={() => {
                                            setReplyMore(null);
                                            setPane("reminders");
                                          }}
                                        >
                                          Reminders
                                        </button>
                                      </div>
                                    ) : null}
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
                          {state === "thinking" && !lastAssistant?.id.startsWith("a-live-") ? (
                            <div className="ai-orb-msg ai-orb-thinking" role="status" aria-live="polite" data-live-status={liveStatus}>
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
                          {state === "thinking" && lastAssistant?.id.startsWith("a-live-") ? (
                            <div className="ai-orb-stream-status" role="status" aria-live="polite" data-live-status={liveStatus}>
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
                            <div className="anna-card ai-orb-confirm" role="group" aria-label={personaAnna ? "Confirm with Anna" : "Confirm with Stayblz AI"}>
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
                          ) : settled ? (
                            <div
                              className={`anna-card ai-orb-confirm is-${settled.outcome}`}
                              role="status"
                              aria-label={settled.outcome === "confirmed" ? "Confirmed" : "Canceled"}
                            >
                              <strong>{settled.action.title}</strong>
                              <p>{settled.action.summary}</p>
                              <p className="ai-orb-confirm-state">{settled.outcome === "confirmed" ? "Confirmed" : "Canceled"}</p>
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
                              <p className="ai-orb-line">{walkthroughHelp}</p>
                            </div>
                          ) : null}
                          {error && !(muted && error === VOICE_PLAYBACK_ERROR) ? (
                            <div className="ai-orb-fail" role="alert">
                              <p>{error}</p>
                              {failedAsk ? (
                                <button type="button" className="ai-go" onClick={() => void send(failedAsk, true, pendingSend.current)} disabled={busy}>
                                  Retry
                                </button>
                              ) : failedAction ? (
                                <button
                                  type="button"
                                  className="ai-go"
                                  onClick={() => void (failedAction === "cancel" ? cancelPending() : confirm())}
                                  disabled={busy}
                                >
                                  Retry
                                </button>
                              ) : null}
                            </div>
                          ) : null}
                        </>
                      )}
                    </div>
                    {pane === "chat" && !showPricing ? (
                      <div className="ai-orb-foot">
                        {pendingPhotos.length ? (
                          <div className="ai-orb-pending-photos">
                            {pendingPhotos.map((photo, index) => (
                              <figure key={`${photo.name}-${index}`}>
                                <img src={photo.dataUrl} alt={photo.name} />
                                <button
                                  type="button"
                                  aria-label={`Remove ${photo.name}`}
                                  onClick={() => setPendingPhotos((all) => all.filter((_, i) => i !== index))}
                                >
                                  ×
                                </button>
                              </figure>
                            ))}
                          </div>
                        ) : null}
                        {attachOpen ? (
                          <div className="ai-orb-attach" role="menu" aria-label="Add attachment">
                            <button type="button" role="menuitem" onClick={() => cameraInputRef.current?.click()}>
                              Take Photo
                            </button>
                            <button type="button" role="menuitem" onClick={() => libraryInputRef.current?.click()}>
                              Photo Library
                            </button>
                          </div>
                        ) : null}
                        <input
                          ref={cameraInputRef}
                          className="ai-orb-file"
                          type="file"
                          accept="image/*"
                          capture="environment"
                          aria-label="Take Photo"
                          onChange={(event) => {
                            void addPhotos(event.target.files);
                            event.target.value = "";
                          }}
                        />
                        <input
                          ref={libraryInputRef}
                          className="ai-orb-file"
                          type="file"
                          accept="image/*"
                          aria-label="Photo Library"
                          onChange={(event) => {
                            void addPhotos(event.target.files);
                            event.target.value = "";
                          }}
                        />
                        <form
                          className="ai-orb-compose anna-compose"
                          onSubmit={(event) => {
                            event.preventDefault();
                            if (!voiceMuted()) unlockSpeech();
                            void send(draft);
                          }}
                        >
                          <span className="ai-orb-wave" aria-hidden="true" />
                          <button
                            type="button"
                            className="ai-orb-round"
                            aria-label="Add attachment"
                            aria-expanded={attachOpen}
                            onClick={() => setAttachOpen((current) => !current)}
                          >
                            +
                          </button>
                          <button type="button" className="ai-orb-round" aria-label="Live Camera" onClick={openLiveVision}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                              <path d="M4 8h3l2-2h6l2 2h3v10H4V8z" />
                              <circle cx="12" cy="13" r="3.2" />
                            </svg>
                          </button>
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
                          <button
                            type="button"
                            className="ai-orb-round"
                            onClick={() => {
                              if (!voiceMuted()) unlockSpeech();
                              toggleVoice();
                            }}
                            disabled={busy && !voiceMode}
                            aria-pressed={voiceMode || state === "listening"}
                            aria-label={voiceMode ? "Stop voice conversation" : "Start voice conversation"}
                          >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                              <rect x="9" y="3" width="6" height="11" rx="3" />
                              <path d="M6 11a6 6 0 0 0 12 0M12 17v4" />
                            </svg>
                          </button>
                          <button
                            type="submit"
                            className={`ai-orb-send${state === "thinking" ? " is-busy" : ""}`}
                            disabled={busy || !canSend}
                            aria-label="Send"
                            aria-busy={state === "thinking" || undefined}
                          >
                            {state === "thinking" ? <span className="ai-orb-send-spin" aria-hidden="true" /> : "Send"}
                          </button>
                        </form>
                      </div>
                    ) : null}
                  </>
                )}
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
