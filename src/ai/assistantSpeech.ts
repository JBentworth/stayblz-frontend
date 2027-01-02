type SpeechRecResult = {
  isFinal?: boolean;
  [index: number]: { transcript: string };
};

type SpeechRec = {
  start: () => void;
  stop?: () => void;
  abort?: () => void;
  continuous?: boolean;
  interimResults?: boolean;
  lang?: string;
  onresult: ((event: { resultIndex?: number; results: { length: number; [index: number]: SpeechRecResult } }) => void) | null;
  onend: (() => void) | null;
  onerror?: ((event?: { error?: string }) => void) | null;
};

export type ListenHandle = { stop: () => void };

export type ListenOptions = {
  continuous?: boolean;
  interim?: boolean;
  lang?: string;
  onFinal?: (said: string) => void;
  onError?: (code: string) => void;
};

export const MIC_RELEASE_MS = 120;

const heldUtterances: SpeechSynthesisUtterance[] = [];
const pendingSpeechTimers = new Set<number>();
let micStoppedAt = 0;
let keepAliveTimer: number | null = null;
let audioContext: AudioContext | null = null;
let speechGeneration = 0;
let playbackSeq = 0;
let speechMuted = false;
let currentAudio: HTMLAudioElement | null = null;
let currentAudioUrl: string | null = null;
let ttsAbort: AbortController | null = null;
const TTS_TIMEOUT_MS = 12_000;
const PREFERRED_VOICE = /samantha|ava|allison|google us english|natural|neural|online|premium/i;
const LOW_QUALITY_VOICE = /compact|novelty|whisper|zarvox|trinoids|bad news|good news|bells|cellos|boing|bubbles|deranged|hysterical/i;

export const MUTE_KEY = "stayblz.ai.orb-mute";
export const NATURAL_VOICE_NOTICE = "Natural voice unavailable — using device voice";
const SPEECH_NOTICE_KEY = "stayblz.ai.naturalVoiceNotice";

type SpeechUnavailableListener = () => void;
const speechUnavailableListeners = new Set<SpeechUnavailableListener>();
let speechUnavailableNoted = false;

function readSpeechNoticeSeen(): boolean {
  if (speechUnavailableNoted) return true;
  try {
    return sessionStorage.getItem(SPEECH_NOTICE_KEY) === "1";
  } catch {
    return speechUnavailableNoted;
  }
}

function markSpeechNoticeSeen() {
  speechUnavailableNoted = true;
  try {
    sessionStorage.setItem(SPEECH_NOTICE_KEY, "1");
  } catch {
    /* Session storage blocked: the in-memory flag still keeps this visit to one notice. */
  }
}

/** True the first time this session should show the natural-voice fallback notice. */
export function takeNaturalVoiceNotice(): boolean {
  if (readSpeechNoticeSeen()) return false;
  markSpeechNoticeSeen();
  return true;
}

export function subscribeNaturalVoiceNotice(listener: SpeechUnavailableListener): () => void {
  speechUnavailableListeners.add(listener);
  return () => {
    speechUnavailableListeners.delete(listener);
  };
}

function noteSpeechUnavailable() {
  if (!takeNaturalVoiceNotice()) return;
  for (const listener of speechUnavailableListeners) listener();
}

async function speechUnavailableResponse(res: Response): Promise<boolean> {
  if (res.status !== 503) return false;
  try {
    const data: unknown = await res.clone().json();
    if (!data || typeof data !== "object") return true;
    const bag = data as Record<string, unknown>;
    const code = String(bag.code ?? "").toLowerCase();
    const nested = bag.details && typeof bag.details === "object" ? String((bag.details as Record<string, unknown>).code ?? "").toLowerCase() : "";
    return !code || code === "speech_unavailable" || nested === "speech_unavailable";
  } catch {
    return true;
  }
}

function readStoredMute(): string | null {
  try {
    const local = localStorage.getItem(MUTE_KEY);
    if (local === "1" || local === "0") return local;
  } catch {
    /* Private mode can block localStorage. */
  }
  try {
    const savedMute = sessionStorage.getItem(MUTE_KEY);
    if (savedMute === "1" || savedMute === "0") {
      try {
        localStorage.setItem(MUTE_KEY, savedMute);
      } catch {
        /* Keep the earlier stored value if localStorage is blocked. */
      }
      return savedMute;
    }
  } catch {
    /* Storage blocked: mute stays in memory for this page. */
  }
  return null;
}

export function readMuted(): boolean {
  return readStoredMute() === "1";
}

export function writeMuted(muted: boolean) {
  speechMuted = muted;
  const value = muted ? "1" : "0";
  try {
    localStorage.setItem(MUTE_KEY, value);
  } catch {
    /* Storage blocked: mute stays in memory for this page. */
  }
  try {
    sessionStorage.setItem(MUTE_KEY, value);
  } catch {
    /* Session storage is optional once localStorage holds the choice. */
  }
}

export function subscribeMuted(onChange: (muted: boolean) => void) {
  if (typeof window === "undefined") return () => undefined;
  const hear = (event: StorageEvent) => {
    if (event.key !== MUTE_KEY && event.key !== null) return;
    const next = readMuted();
    speechMuted = next;
    if (next) cancelSpeechPlayback();
    onChange(next);
  };
  window.addEventListener("storage", hear);
  return () => window.removeEventListener("storage", hear);
}

function playbackMuted() {
  return speechMuted || readMuted();
}

function scheduleSpeech(fn: () => void, wait: number) {
  if (typeof window === "undefined") {
    fn();
    return;
  }
  const id = window.setTimeout(() => {
    pendingSpeechTimers.delete(id);
    fn();
  }, wait);
  pendingSpeechTimers.add(id);
}

function clearSpeechTimers() {
  if (typeof window === "undefined") {
    pendingSpeechTimers.clear();
    return;
  }
  for (const id of pendingSpeechTimers) window.clearTimeout(id);
  pendingSpeechTimers.clear();
}

export function isSpeechMuted() {
  return playbackMuted();
}

export function setSpeechMuted(muted: boolean) {
  writeMuted(muted);
  if (muted) cancelSpeechPlayback();
}

export function cancelSpeechPlayback() {
  speechGeneration += 1;
  playbackSeq += 1;
  clearSpeechTimers();
  stopSpeaking();
}

function beginPlayback() {
  playbackSeq += 1;
  stopNeuralPlayback();
  if (typeof window !== "undefined" && window.speechSynthesis) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* The browser already stopped speaking. */
    }
  }
  return playbackSeq;
}

function playbackLive(seq: number, generation: number) {
  return seq === playbackSeq && generation === speechGeneration && !playbackMuted();
}

function speechCtor(): (new () => SpeechRec) | null {
  if (typeof window === "undefined") return null;
  const host = window as unknown as { webkitSpeechRecognition?: new () => SpeechRec; SpeechRecognition?: new () => SpeechRec };
  return host.SpeechRecognition || host.webkitSpeechRecognition || null;
}

export function speechSupported(): boolean {
  return !!speechCtor();
}

export function markMicStopped() {
  micStoppedAt = Date.now();
}

export function micReleaseDelay() {
  if (!micStoppedAt) return 0;
  return Math.max(0, MIC_RELEASE_MS - (Date.now() - micStoppedAt));
}

function holdUtterance(utterance: SpeechSynthesisUtterance) {
  heldUtterances.push(utterance);
}

function releaseUtterance(utterance: SpeechSynthesisUtterance) {
  const index = heldUtterances.indexOf(utterance);
  if (index >= 0) heldUtterances.splice(index, 1);
}

function isEnUs(lang: string) {
  return /^en[-_]us\b/i.test(lang.trim());
}

function voiceScore(voice: { name?: string; lang?: string; localService?: boolean }): number {
  const lang = voice.lang ?? "";
  const name = voice.name ?? "";
  if (LOW_QUALITY_VOICE.test(name)) return -1000;
  if (!isEnUs(lang) && !/^en\b/i.test(lang) && !/english/i.test(name)) return -1000;
  let score = 0;
  if (isEnUs(lang)) score += 100;
  else if (/^en[-_](gb|au|in|za|ie|nz)\b/i.test(lang) || /uk english|australian|indian/i.test(name)) score -= 40;
  if (PREFERRED_VOICE.test(name)) score += 50;
  if (voice.localService) score += 2;
  return score;
}

export function pickNaturalEnglishVoice<T extends { name?: string; lang?: string; localService?: boolean }>(voices: T[]): T | null {
  let best: T | null = null;
  let bestScore = 0;
  for (const voice of voices) {
    const score = voiceScore(voice);
    if (score > bestScore) {
      best = voice;
      bestScore = score;
    }
  }
  return bestScore > 0 ? best : null;
}

function englishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !window.speechSynthesis?.getVoices) return null;
  return pickNaturalEnglishVoice(window.speechSynthesis.getVoices() ?? []);
}

function stopNeuralPlayback() {
  if (ttsAbort) {
    ttsAbort.abort();
    ttsAbort = null;
  }
  if (currentAudio) {
    currentAudio.onended = null;
    currentAudio.onerror = null;
    try {
      currentAudio.pause();
    } catch {
      /* The browser already stopped the clip. */
    }
    currentAudio.removeAttribute("src");
    try {
      currentAudio.load();
    } catch {
      /* Ignore a failed reset. */
    }
    currentAudio = null;
  }
  if (currentAudioUrl) {
    URL.revokeObjectURL(currentAudioUrl);
    currentAudioUrl = null;
  }
}

async function fetchNeuralSpeech(text: string, signal: AbortSignal): Promise<Blob | null> {
  try {
    const res = await fetch("/api/ai/assistant/speech", {
      method: "POST",
      credentials: "include",
      signal,
      headers: { "Content-Type": "application/json", Accept: "audio/mpeg, audio/wav, audio/*" },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) {
      if (await speechUnavailableResponse(res)) noteSpeechUnavailable();
      return null;
    }
    const type = (res.headers.get("content-type") ?? "").toLowerCase();
    if (type && !type.startsWith("audio/") && !type.includes("octet-stream")) return null;
    const blob = await res.blob();
    return blob.size ? blob : null;
  } catch {
    return null;
  }
}

function playNeuralBlob(blob: Blob, seq: number, generation: number, onEnd?: () => void, onFail?: () => void) {
  if (typeof window === "undefined" || !playbackLive(seq, generation)) {
    onEnd?.();
    return;
  }
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  currentAudio = audio;
  currentAudioUrl = url;
  let settled = false;
  const finish = (failed: boolean) => {
    if (settled) return;
    settled = true;
    if (currentAudio === audio) {
      currentAudio = null;
      if (currentAudioUrl === url) {
        URL.revokeObjectURL(url);
        currentAudioUrl = null;
      }
    }
    if (!playbackLive(seq, generation)) {
      onEnd?.();
      return;
    }
    if (failed) {
      if (onFail && !playbackMuted()) onFail();
      else onEnd?.();
      return;
    }
    onEnd?.();
  };
  audio.onended = () => finish(false);
  audio.onerror = () => finish(true);
  void audio.play().catch(() => finish(true));
}

function stopKeepAlive() {
  if (keepAliveTimer == null || typeof window === "undefined") return;
  window.clearInterval(keepAliveTimer);
  keepAliveTimer = null;
}

function startKeepAlive() {
  if (typeof window === "undefined" || !window.speechSynthesis || playbackMuted()) return;
  stopKeepAlive();
  keepAliveTimer = window.setInterval(() => {
    try {
      if (window.speechSynthesis.speaking) window.speechSynthesis.resume();
    } catch {
      /* iOS can throw if the session already ended. */
    }
  }, 4000);
}

function unlockAudioContext() {
  if (typeof window === "undefined") return;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return;
  try {
    audioContext ??= new Ctor();
    if (audioContext.state === "suspended") void audioContext.resume();
  } catch {
    /* Playback still uses speechSynthesis if AudioContext is blocked. */
  }
}

export function startListening(onText: (said: string) => void, onEnd: () => void, options: ListenOptions = {}): ListenHandle | null {
  const Ctor = speechCtor();
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.continuous = options.continuous === true;
  rec.interimResults = options.interim !== false;
  rec.lang = options.lang || (typeof navigator !== "undefined" ? navigator.language : "") || "en-US";
  let lastFinal = "";
  rec.onresult = (event) => {
    const results = event.results;
    let interim = "";
    let finalText = "";
    const start = typeof event.resultIndex === "number" ? event.resultIndex : 0;
    for (let i = start; i < results.length; i += 1) {
      const piece = results[i]?.[0]?.transcript ?? "";
      if (!piece) continue;
      if (results[i]?.isFinal) finalText += piece;
      else interim += piece;
    }
    const live = `${finalText || lastFinal}${interim}`.trim() || results[0]?.[0]?.transcript || "";
    if (live) onText(live);
    if (finalText.trim()) {
      lastFinal = finalText.trim();
      options.onFinal?.(lastFinal);
    }
  };
  rec.onend = onEnd;
  rec.onerror = (event) => {
    const code = event?.error || "error";
    options.onError?.(code);
    onEnd();
  };
  try {
    rec.start();
  } catch {
    options.onError?.("start_failed");
    onEnd();
    return null;
  }
  return {
    stop: () => {
      try {
        rec.onend = null;
        rec.onerror = null;
        rec.stop?.();
      } catch {
        try {
          rec.abort?.();
        } catch {
          /* The browser already ended the session. */
        }
      }
      markMicStopped();
    },
  };
}

export function stopSpeaking() {
  stopKeepAlive();
  heldUtterances.length = 0;
  stopNeuralPlayback();
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* The browser already stopped speaking. */
  }
}

export function unlockSpeech() {
  if (typeof window === "undefined" || playbackMuted()) return;
  unlockAudioContext();
  if (!window.speechSynthesis) return;
  try {
    window.speechSynthesis.resume();
    const warm = new SpeechSynthesisUtterance(" ");
    warm.volume = 0;
    warm.rate = 2;
    holdUtterance(warm);
    warm.onend = () => releaseUtterance(warm);
    warm.onerror = () => releaseUtterance(warm);
    window.speechSynthesis.speak(warm);
  } catch {
    /* iOS still needs a later tap if this unlock is blocked. */
  }
}

function speakBrowserUtterance(text: string, onEnd?: () => void, onFail?: () => void, retried = false) {
  if (playbackMuted() || typeof window === "undefined" || !window.speechSynthesis || !text.trim()) {
    if (onFail && !playbackMuted()) onFail();
    else onEnd?.();
    return;
  }
  if (!retried && window.speechSynthesis.getVoices && window.speechSynthesis.getVoices().length === 0) {
    const generation = speechGeneration;
    const retry = () => {
      window.speechSynthesis.removeEventListener("voiceschanged", retry);
      if (generation !== speechGeneration) {
        onEnd?.();
        return;
      }
      speakBrowserUtterance(text, onEnd, onFail, true);
    };
    window.speechSynthesis.addEventListener("voiceschanged", retry);
    const wait = window.setTimeout(retry, 700);
    pendingSpeechTimers.add(wait);
    return;
  }
  const generation = speechGeneration;
  const seq = playbackSeq;
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = englishVoice();
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang || "en-US";
  holdUtterance(utterance);
  let settled = false;
  let watch = 0;
  const finish = (failed: boolean) => {
    if (settled) return;
    settled = true;
    if (watch) {
      window.clearTimeout(watch);
      pendingSpeechTimers.delete(watch);
    }
    releaseUtterance(utterance);
    if (!heldUtterances.length) stopKeepAlive();
    if (!playbackLive(seq, generation)) {
      onEnd?.();
      return;
    }
    if (failed) {
      if (!retried) {
        speakBrowserUtterance(text, onEnd, onFail, true);
        return;
      }
      if (onFail && !playbackMuted()) onFail();
      else onEnd?.();
      return;
    }
    onEnd?.();
  };
  watch = window.setTimeout(() => {
    pendingSpeechTimers.delete(watch);
    if (!settled && !window.speechSynthesis.speaking && !window.speechSynthesis.pending) finish(true);
  }, 4000);
  pendingSpeechTimers.add(watch);
  utterance.onend = () => finish(false);
  utterance.onerror = () => finish(true);
  try {
    if (playbackMuted()) {
      finish(false);
      return;
    }
    window.speechSynthesis.cancel();
    window.speechSynthesis.resume();
    startKeepAlive();
    window.speechSynthesis.speak(utterance);
  } catch {
    finish(true);
  }
}

function speakUtterance(text: string, onEnd?: () => void, onFail?: () => void) {
  if (playbackMuted() || typeof window === "undefined" || !text.trim()) {
    onEnd?.();
    return;
  }
  const generation = speechGeneration;
  const seq = beginPlayback();
  const controller = new AbortController();
  ttsAbort = controller;
  const timeout = window.setTimeout(() => controller.abort(), TTS_TIMEOUT_MS);
  pendingSpeechTimers.add(timeout);
  void fetchNeuralSpeech(text, controller.signal).then((blob) => {
    window.clearTimeout(timeout);
    pendingSpeechTimers.delete(timeout);
    if (ttsAbort === controller) ttsAbort = null;
    if (!playbackLive(seq, generation)) {
      onEnd?.();
      return;
    }
    if (blob) {
      playNeuralBlob(blob, seq, generation, onEnd, () => speakBrowserUtterance(text, onEnd, onFail));
      return;
    }
    speakBrowserUtterance(text, onEnd, onFail);
  });
}

function speakBrowserChunks(text: string, seq: number, generation: number, onEnd?: () => void, onFail?: () => void) {
  const chunks = chunkSpeech(text);
  const speakChunk = (index: number) => {
    if (!playbackLive(seq, generation)) {
      onEnd?.();
      return;
    }
    const chunk = chunks[index];
    if (!chunk) {
      onEnd?.();
      return;
    }
    speakBrowserUtterance(
      chunk,
      () => speakChunk(index + 1),
      () => {
        if (!playbackLive(seq, generation)) {
          onEnd?.();
          return;
        }
        onFail?.();
        onEnd?.();
      },
    );
  };
  speakChunk(0);
}

export function speakReply(text: string, onEnd?: () => void, onFail?: () => void) {
  if (playbackMuted() || typeof window === "undefined" || !text.trim()) {
    onEnd?.();
    return;
  }
  const generation = speechGeneration;
  const start = () => {
    if (generation !== speechGeneration || playbackMuted()) {
      onEnd?.();
      return;
    }
    const seq = beginPlayback();
    const controller = new AbortController();
    ttsAbort = controller;
    const timeout = window.setTimeout(() => controller.abort(), TTS_TIMEOUT_MS);
    pendingSpeechTimers.add(timeout);
    void fetchNeuralSpeech(text, controller.signal).then((blob) => {
      window.clearTimeout(timeout);
      pendingSpeechTimers.delete(timeout);
      if (ttsAbort === controller) ttsAbort = null;
      if (!playbackLive(seq, generation)) {
        onEnd?.();
        return;
      }
      if (blob) {
        playNeuralBlob(blob, seq, generation, onEnd, () => speakBrowserChunks(text, seq, generation, onEnd, onFail));
        return;
      }
      speakBrowserChunks(text, seq, generation, onEnd, onFail);
    });
  };
  const wait = micReleaseDelay();
  if (wait > 0) scheduleSpeech(start, wait);
  else start();
}

export function chunkSpeech(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const taken = takeCompleteSentences(`${trimmed} `);
  const sentences = taken.sentences.length ? taken.sentences : [trimmed];
  if (taken.rest.trim()) sentences.push(taken.rest.trim());
  const chunks: string[] = [];
  for (const sentence of sentences) {
    if (sentence.length <= 220) {
      chunks.push(sentence);
      continue;
    }
    let rest = sentence;
    while (rest.length > 220) {
      const slice = rest.slice(0, 220);
      const breakAt = Math.max(slice.lastIndexOf(" "), 80);
      chunks.push(rest.slice(0, breakAt).trim());
      rest = rest.slice(breakAt).trim();
    }
    if (rest) chunks.push(rest);
  }
  return chunks;
}

export function takeCompleteSentences(buffer: string): { sentences: string[]; rest: string } {
  const sentences: string[] = [];
  let rest = buffer;
  const sentenceEnd = /([.!?]+)(["')\]]*)(\s+|$)/;
  while (rest) {
    const match = sentenceEnd.exec(rest);
    if (!match || match.index == null) break;
    const end = match.index + match[0].length;
    const sentence = rest.slice(0, end).trim();
    rest = rest.slice(end);
    if (sentence) sentences.push(sentence);
  }
  return { sentences, rest };
}

export type SpeechQueue = {
  enqueue: (text: string) => void;
  flush: (text?: string) => void;
  cancel: () => void;
  pending: () => boolean;
};

export function createSpeechQueue(onIdle?: () => void, onFail?: () => void): SpeechQueue {
  const waiting: string[] = [];
  let speaking = false;
  let closed = false;
  let flushed = false;
  let generation = 0;

  const speakNext = () => {
    if (closed || playbackMuted()) return;
    if (typeof window === "undefined") {
      waiting.length = 0;
      speaking = false;
      if (flushed) onIdle?.();
      return;
    }
    const next = waiting.shift();
    if (!next) {
      speaking = false;
      if (flushed) onIdle?.();
      return;
    }
    speaking = true;
    const token = generation;
    const run = () => {
      if (closed || token !== generation) return;
      speakUtterance(
        next,
        () => {
          if (closed || token !== generation) return;
          speakNext();
        },
        () => {
          if (closed || token !== generation) return;
          if (!playbackMuted()) onFail?.();
          speakNext();
        },
      );
    };
    const wait = micReleaseDelay();
    if (wait > 0) scheduleSpeech(run, wait);
    else run();
  };

  return {
    enqueue(text: string) {
      const said = text.trim();
      if (!said || closed || playbackMuted()) return;
      flushed = false;
      waiting.push(said);
      if (!speaking) speakNext();
    },
    flush(text?: string) {
      if (closed || playbackMuted()) return;
      const rest = text?.trim();
      if (rest) waiting.push(...chunkSpeech(rest));
      flushed = true;
      if (!speaking) speakNext();
    },
    cancel() {
      closed = true;
      generation += 1;
      waiting.length = 0;
      speaking = false;
      flushed = false;
      cancelSpeechPlayback();
    },
    pending() {
      return speaking || waiting.length > 0;
    },
  };
}

speechMuted = readMuted();
