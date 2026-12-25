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

function speechCtor(): (new () => SpeechRec) | null {
  if (typeof window === "undefined") return null;
  const host = window as unknown as { webkitSpeechRecognition?: new () => SpeechRec; SpeechRecognition?: new () => SpeechRec };
  return host.SpeechRecognition || host.webkitSpeechRecognition || null;
}

export function speechSupported(): boolean {
  return !!speechCtor();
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
    },
  };
}

export function stopSpeaking() {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
}

export function unlockSpeech() {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    const warm = new SpeechSynthesisUtterance(" ");
    warm.volume = 0;
    warm.rate = 2;
    window.speechSynthesis.speak(warm);
  } catch {
    /* iOS still needs a later tap if this unlock is blocked. */
  }
}

export function speakReply(text: string, onEnd?: () => void) {
  if (typeof window === "undefined" || !window.speechSynthesis || !text.trim()) {
    onEnd?.();
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();
  window.speechSynthesis.speak(utterance);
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

export function createSpeechQueue(onIdle?: () => void): SpeechQueue {
  const waiting: string[] = [];
  let speaking = false;
  let closed = false;
  let flushed = false;

  const speakNext = () => {
    if (closed) return;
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
    const utterance = new SpeechSynthesisUtterance(next);
    utterance.onend = () => speakNext();
    utterance.onerror = () => speakNext();
    window.speechSynthesis.speak(utterance);
  };

  return {
    enqueue(text: string) {
      const said = text.trim();
      if (!said || closed) return;
      flushed = false;
      waiting.push(said);
      if (!speaking) speakNext();
    },
    flush(text?: string) {
      if (closed) return;
      const rest = text?.trim();
      if (rest) waiting.push(rest);
      flushed = true;
      if (!speaking) speakNext();
    },
    cancel() {
      closed = true;
      waiting.length = 0;
      speaking = false;
      flushed = false;
      stopSpeaking();
    },
    pending() {
      return speaking || waiting.length > 0;
    },
  };
}

const MUTE_KEY = "stayblz.ai.orb-mute";

export function readMuted(): boolean {
  try {
    return sessionStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeMuted(muted: boolean) {
  try {
    sessionStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    /* Storage blocked: mute stays in memory for this page. */
  }
}
