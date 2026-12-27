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
let speechMuted = false;

const MUTE_KEY = "stayblz.ai.orb-mute";

export function readMuted(): boolean {
  try {
    return sessionStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeMuted(muted: boolean) {
  speechMuted = muted;
  try {
    sessionStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    /* Storage blocked: mute stays in memory for this page. */
  }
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
  clearSpeechTimers();
  stopSpeaking();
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

function englishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !window.speechSynthesis?.getVoices) return null;
  const voices = window.speechSynthesis.getVoices() ?? [];
  return (
    voices.find((voice) => /^en(-|_)/i.test(voice.lang) && voice.localService) ||
    voices.find((voice) => /^en(-|_)/i.test(voice.lang)) ||
    voices.find((voice) => /english/i.test(voice.name)) ||
    null
  );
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

function speakUtterance(text: string, onEnd?: () => void, onFail?: () => void) {
  if (playbackMuted() || typeof window === "undefined" || !window.speechSynthesis || !text.trim()) {
    onEnd?.();
    return;
  }
  const token = speechGeneration;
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
    if (token !== speechGeneration || playbackMuted()) {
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
  watch = window.setTimeout(() => {
    pendingSpeechTimers.delete(watch);
    if (!settled && !window.speechSynthesis.speaking && !window.speechSynthesis.pending) finish(true);
  }, 1600);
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

export function speakReply(text: string, onEnd?: () => void, onFail?: () => void) {
  if (playbackMuted() || typeof window === "undefined" || !window.speechSynthesis || !text.trim()) {
    onEnd?.();
    return;
  }
  const token = speechGeneration;
  const chunks = chunkSpeech(text);
  const speakChunk = (index: number) => {
    if (token !== speechGeneration || playbackMuted()) {
      onEnd?.();
      return;
    }
    const chunk = chunks[index];
    if (!chunk) {
      onEnd?.();
      return;
    }
    speakUtterance(
      chunk,
      () => speakChunk(index + 1),
      () => {
        if (token !== speechGeneration || playbackMuted()) {
          onEnd?.();
          return;
        }
        onFail?.();
        onEnd?.();
      },
    );
  };
  const wait = micReleaseDelay();
  if (wait > 0) scheduleSpeech(() => speakChunk(0), wait);
  else speakChunk(0);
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
    if (typeof window === "undefined" || !window.speechSynthesis) {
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
