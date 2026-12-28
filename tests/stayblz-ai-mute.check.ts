import assert from "node:assert/strict";
import { test } from "node:test";

type FakeUtterance = {
  text: string;
  volume: number;
  rate: number;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

const spoken: string[] = [];
const session = new Map<string, string>();
let failSpeak = true;

function installBrowser() {
  spoken.length = 0;
  class SpeechSynthesisUtterance {
    text: string;
    volume = 1;
    rate = 1;
    onend: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(text: string) {
      this.text = text;
    }
  }
  const speechSynthesis = {
    speaking: false,
    pending: false,
    cancel() {},
    resume() {},
    getVoices() {
      return [{ lang: "en-US", name: "Samantha", localService: true }];
    },
    speak(utterance: FakeUtterance) {
      spoken.push(utterance.text);
      queueMicrotask(() => {
        if (failSpeak) utterance.onerror?.();
        else utterance.onend?.();
      });
    },
  };
  const win = globalThis as typeof globalThis & Record<string, unknown>;
  Object.defineProperty(globalThis, "window", { value: win, configurable: true });
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: async () => ({
      ok: false,
      status: 404,
      headers: { get: () => "application/json" },
      json: async () => ({ error: "Not found" }),
      blob: async () => new Blob(),
    }),
  });
  Object.defineProperty(globalThis, "speechSynthesis", { value: speechSynthesis, configurable: true });
  Object.defineProperty(globalThis, "SpeechSynthesisUtterance", { value: SpeechSynthesisUtterance, configurable: true });
  Object.defineProperty(win, "speechSynthesis", { value: speechSynthesis, configurable: true });
  Object.defineProperty(win, "SpeechSynthesisUtterance", { value: SpeechSynthesisUtterance, configurable: true });
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem(key: string) {
        return session.has(key) ? session.get(key)! : null;
      },
      setItem(key: string, value: string) {
        session.set(key, value);
      },
    },
  });
}

installBrowser();

const speech = await import("../src/ai/assistantSpeech.ts");

function resetMute(muted: boolean) {
  session.clear();
  failSpeak = true;
  speech.writeMuted(muted);
  speech.setSpeechMuted(muted);
  spoken.length = 0;
}

test("muted speech never calls speechSynthesis.speak or the failure callback", async () => {
  resetMute(true);
  let failed = 0;
  let ended = 0;
  speech.unlockSpeech();
  speech.speakReply(
    "The farrier comes Friday.",
    () => {
      ended += 1;
    },
    () => {
      failed += 1;
    },
  );
  const queue = speech.createSpeechQueue(
    () => undefined,
    () => {
      failed += 1;
    },
  );
  queue.enqueue("The mare is due in April.");
  queue.flush("Claiming keeps the horse racing now.");
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(speech.isSpeechMuted(), true);
  assert.deepEqual(spoken, []);
  assert.equal(failed, 0);
  assert.equal(ended, 1);
});

test("sessionStorage mute blocks playback even if playback is attempted", async () => {
  resetMute(false);
  session.set("stayblz.ai.orb-mute", "1");
  let failed = 0;
  speech.unlockSpeech();
  speech.speakReply(
    "A 2YO needs more time and training.",
    () => undefined,
    () => {
      failed += 1;
    },
  );
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(speech.readMuted(), true);
  assert.equal(speech.isSpeechMuted(), true);
  assert.deepEqual(spoken, []);
  assert.equal(failed, 0);
});

test("turning mute on before a rejected utterance settles swallows the error callback", async () => {
  resetMute(false);
  let failed = 0;
  speech.speakReply(
    "The farrier comes Friday.",
    () => undefined,
    () => {
      failed += 1;
    },
  );
  speech.setSpeechMuted(true);
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(failed, 0);
  assert.equal(speech.isSpeechMuted(), true);
});

test("unmuted rejected playback still reports failure", async () => {
  resetMute(false);
  let failed = 0;
  speech.speakReply(
    "The farrier comes Friday.",
    () => undefined,
    () => {
      failed += 1;
    },
  );
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(failed, 1);
  assert.equal(spoken.includes("The farrier comes Friday."), true);
});
