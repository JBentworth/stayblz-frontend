type SpeechRec = {
  start: () => void;
  stop?: () => void;
  onresult: ((event: { results: { [index: number]: { [index: number]: { transcript: string } } } }) => void) | null;
  onend: (() => void) | null;
  onerror?: (() => void) | null;
};

function speechCtor(): (new () => SpeechRec) | null {
  if (typeof window === "undefined") return null;
  const host = window as unknown as { webkitSpeechRecognition?: new () => SpeechRec; SpeechRecognition?: new () => SpeechRec };
  return host.SpeechRecognition || host.webkitSpeechRecognition || null;
}

export function speechSupported(): boolean {
  return !!speechCtor();
}

export function startListening(onText: (said: string) => void, onEnd: () => void): { stop: () => void } | null {
  const Ctor = speechCtor();
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.onresult = (event) => {
    const said = event.results[0]?.[0]?.transcript ?? "";
    if (said) onText(said);
  };
  rec.onend = onEnd;
  rec.onerror = onEnd;
  rec.start();
  return {
    stop: () => {
      try {
        rec.stop?.();
      } catch {
        /* The browser already ended the session. */
      }
    },
  };
}

export function stopSpeaking() {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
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
