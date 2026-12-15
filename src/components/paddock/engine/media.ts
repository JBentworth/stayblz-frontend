/**
 * This browser's camera, microphone and screen for Stayblz Paddock. Plain TypeScript (no React):
 * the green room and the call share one instance, so the camera never restarts on joining.
 *
 * Camera off = the camera is released (its light goes off). Mic off = muted, still open, so
 * unmuting is instant and "you're talking while muted" can be noticed.
 *
 * Phones differ from computers, and this file follows the phone's rules everywhere:
 * - Only one camera can be open at a time, so the old one is let go before the next one opens, and it is
 *   opened again if the new one fails. `camOn` is true only while there is a camera track.
 * - A call, Siri or another app takes the camera away (the track goes quiet or ends). `want` remembers what the
 *   person chose, and `recover` opens the device again when they come back to Stayblz.
 * - A permission question can stay unanswered for ever. After WAIT_MS the buttons work again; a late "Allow" still counts.
 */
import { installPlatform } from "../../../install/installState";
import { isInstalledApp } from "../../../pwa";

export type MediaProblem = "blocked" | "missing" | "busy" | "failed" | "insecure" | "waiting";
/** Which way a phone's camera points ("" = a computer's camera, or not known). */
export type Facing = "user" | "environment" | "";
export interface DeviceChoice {
  audioinput: string;
  videoinput: string;
  audiooutput: string;
}
export interface DeviceLists {
  audioinput: MediaDeviceInfo[];
  videoinput: MediaDeviceInfo[];
  audiooutput: MediaDeviceInfo[];
}

const CHOICE_KEY = "stayblz.paddock.devices";
const FACING_KEY = "stayblz.paddock.facing";
/** How long to wait for an answer (a permission question, a camera that doesn't start) before the buttons work again. */
const WAIT_MS = 10_000;
/** After coming back to the page: give the phone a moment to hand the camera back by itself. */
const RECOVER_MS = 700;

function readFacing(): Facing {
  try {
    return localStorage.getItem(FACING_KEY) === "environment" ? "environment" : "";
  } catch {
    return "";
  }
}
function readChoice(): DeviceChoice {
  try {
    const raw = JSON.parse(localStorage.getItem(CHOICE_KEY) ?? "{}");
    return {
      audioinput: typeof raw.audioinput === "string" ? raw.audioinput : "",
      videoinput: typeof raw.videoinput === "string" ? raw.videoinput : "",
      audiooutput: typeof raw.audiooutput === "string" ? raw.audiooutput : "",
    };
  } catch {
    return { audioinput: "", videoinput: "", audiooutput: "" };
  }
}

export function problemOf(error: unknown): MediaProblem {
  const name = error instanceof DOMException || error instanceof Error ? error.name : "";
  if (name === "InsecureContext") return "insecure";
  if (name === "StillWaiting") return "waiting";
  if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") return "blocked";
  if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError") return "missing";
  if (name === "NotReadableError" || name === "AbortError" || name === "TrackStartError") return "busy";
  return "failed";
}
/** How to allow the camera again: it's in a different place on every kind of device. */
function unblock(what: string) {
  const platform = installPlatform();
  if (platform.startsWith("ios"))
    return isInstalledApp()
      ? `Your iPhone is blocking the ${what}. Close Stayblz completely, open it again and tap Allow when it asks. Still blocked? Open the Settings app, find Safari, and allow Camera and Microphone.`
      : `Your iPhone is blocking the ${what}. Tap the button beside the web address, open the website settings, and allow Camera and Microphone. Then reload this page.`;
  if (platform === "android") return `Your phone is blocking the ${what}. Tap the icon beside the web address, then Permissions, allow the ${what}, and try again.`;
  return `Your browser is blocking the ${what}. Allow it from the icon in the address bar, then try again.`;
}
const onPhone = () => /^(ios|android)/.test(installPlatform());
export const problemText: Record<MediaProblem, (what: string) => string> = {
  blocked: unblock,
  missing: (what) => (onPhone() ? `Your phone didn't offer a ${what}. Close other apps that may be using it, then try again.` : `No ${what} was found. Plug one in, or check your computer's settings.`),
  busy: (what) => `Your ${what} is being used by another app or call. Close it, then try again.`,
  failed: (what) => `The ${what} couldn't start. Try again, or pick another device in settings.`,
  insecure: () => "Cameras and microphones only work on a secure (https) page.",
  waiting: (what) => `Still waiting for the ${what}. If you see a question about it, tap Allow. Otherwise try again.`,
};

export const canShareScreen = () =>
  typeof navigator !== "undefined" && !!navigator.mediaDevices && "getDisplayMedia" in navigator.mediaDevices;
export const canPickSpeaker = () => typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;

export class LocalMedia {
  micTrack: MediaStreamTrack | null = null;
  camTrack: MediaStreamTrack | null = null;
  screenTrack: MediaStreamTrack | null = null;
  /** Sound from a shared tab (a race replay), when the browser offers it. */
  screenAudioTrack: MediaStreamTrack | null = null;
  /** What the self view shows. Rebuilt when the camera changes. */
  camStream: MediaStream | null = null;
  screenStream: MediaStream | null = null;
  micOn = false;
  camOn = false;
  /** What the person chose, whatever the device is doing right now. Only their own taps (and a host) change it. */
  want = { mic: false, cam: false };
  /** Asked for and not answered yet ("Starting…"). */
  starting = { mic: false, cam: false };
  /** The camera is on, but the phone paused it (a call came in, or another app took it): nothing is being filmed. */
  camPaused = false;
  problems: { mic: MediaProblem | null; cam: MediaProblem | null; screen: MediaProblem | null } = { mic: null, cam: null, screen: null };
  devices: DeviceLists = { audioinput: [], videoinput: [], audiooutput: [] };
  choice: DeviceChoice = readChoice();
  private facing: Facing = readFacing();
  /** Mirror the self view (not what others see). */
  mirror = true;
  private listeners = new Set<() => void>();
  private audio: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private analysedTrack: MediaStreamTrack | null = null;
  private levelBuffer: Uint8Array<ArrayBuffer> | null = null;
  private busy: Promise<unknown> = Promise.resolve();
  private stopped = false;
  private recoverTimer = 0;
  /** When each device was last reopened by itself: once per 10 seconds, so a broken one can't loop. */
  private reopenedAt = { mic: 0, cam: 0 };
  private permissions: PermissionStatus[] = [];
  private onDeviceChange = () => void this.refreshDevices();
  private onReturn = () => {
    if (document.visibilityState === "visible") this.recoverSoon();
  };
  onScreenEnded: (() => void) | null = null;
  /** The device that was picked last didn't start, so the one before it is in use again. */
  switchFailed: "mic" | "cam" | null = null;
  /** The person switched the camera or microphone themselves (before the call: remembered for next time). */
  onChoice: ((kind: "mic" | "cam", on: boolean) => void) | null = null;
  /** In a call: may this be opened again without a tap? Not when a host switched it off for everyone meanwhile. */
  mayReopen: ((kind: "mic" | "cam") => boolean) | null = null;

  constructor() {
    navigator.mediaDevices?.addEventListener?.("devicechange", this.onDeviceChange);
    document.addEventListener("visibilitychange", this.onReturn);
    window.addEventListener("pageshow", this.onReturn);
    void this.watchPermissions();
  }

  /** Allowed later in the browser's settings: start without another tap. */
  private async watchPermissions() {
    for (const [name, kind] of [["camera", "cam"], ["microphone", "mic"]] as const)
      try {
        const status = await navigator.permissions.query({ name: name as PermissionName });
        if (this.stopped) return;
        status.onchange = () => {
          if (status.state !== "granted" || this.problems[kind] !== "blocked") return;
          this.problems[kind] = null;
          this.recoverSoon();
        };
        this.permissions.push(status);
      } catch {
        /* Not every browser can tell. */
      }
  }

  private changes = 0;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  /** Bumps on every change (for React's useSyncExternalStore). */
  version = () => this.changes;
  private emit() {
    this.changes++;
    this.listeners.forEach((listener) => listener());
  }
  /** One change at a time: quick double-clicks can't open two cameras. */
  private serial<T>(work: () => Promise<T>): Promise<T> {
    const next = this.busy.then(work, work);
    this.busy = next.catch(() => undefined);
    return next;
  }

  private saveChoice() {
    try {
      localStorage.setItem(CHOICE_KEY, JSON.stringify(this.choice));
      localStorage.setItem(FACING_KEY, this.facing);
    } catch {
      /* Remembering devices is a convenience. */
    }
  }

  async refreshDevices() {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      this.devices = {
        audioinput: all.filter((d) => d.kind === "audioinput" && d.deviceId),
        videoinput: all.filter((d) => d.kind === "videoinput" && d.deviceId),
        audiooutput: all.filter((d) => d.kind === "audiooutput" && d.deviceId),
      };
      this.emit();
    } catch {
      /* Device names are optional. */
    }
  }

  private audioConstraints(): MediaTrackConstraints {
    return {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      ...(this.choice.audioinput ? { deviceId: { ideal: this.choice.audioinput } } : {}),
    };
  }
  /**
   * The remembered camera, or the one facing the person. Phones change camera ids between visits, so for an id that
   * isn't in the list (yet) which way it points goes along: an id nobody knows any more must not open the back camera.
   */
  private videoConstraints(): MediaTrackConstraints {
    const known = this.devices.videoinput.some((d) => d.deviceId === this.choice.videoinput);
    return {
      width: { ideal: 960 },
      height: { ideal: 540 },
      frameRate: { ideal: 24, max: 30 },
      ...(known ? {} : { facingMode: { ideal: this.facing || "user" } }),
      ...(this.choice.videoinput ? { deviceId: { ideal: this.choice.videoinput } } : {}),
    };
  }

  /** Ask the browser, but never wait for ever: after WAIT_MS this gives up and a late answer is used by `late`. */
  private async ask(constraints: MediaStreamConstraints): Promise<MediaStream> {
    if (!window.isSecureContext) throw Object.assign(new Error("insecure"), { name: "InsecureContext" });
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error("missing"), { name: "NotFoundError" });
    const asking = navigator.mediaDevices.getUserMedia(constraints);
    let gaveUp = false;
    let timer = 0;
    const limit = new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => {
        gaveUp = true;
        reject(Object.assign(new Error("waiting"), { name: "StillWaiting" }));
      }, WAIT_MS);
    });
    asking.then(
      (stream) => gaveUp && void this.late(stream),
      (error) => {
        if (!gaveUp || this.stopped) return;
        for (const kind of ["mic", "cam"] as const) if ((kind === "mic" ? constraints.audio : constraints.video) && this.problems[kind] === "waiting") this.setProblem(kind, error);
        this.emit();
      },
    );
    try {
      return await Promise.race([asking, limit]);
    } finally {
      window.clearTimeout(timer);
    }
  }

  /** "Allow" tapped after we stopped waiting: use it if it's still wanted and nothing else started meanwhile. */
  private late(stream: MediaStream) {
    return this.serial(async () => {
      for (const track of stream.getTracks()) {
        const audio = track.kind === "audio";
        if (this.stopped || !(audio ? this.want.mic : this.want.cam) || (audio ? this.micTrack : this.camTrack)) track.stop();
        else if (audio) this.useMic(track, true);
        else this.useCam(track);
      }
      await this.refreshDevices();
      this.emit();
    });
  }

  private setProblem(kind: "mic" | "cam" | "screen", error: unknown) {
    this.problems[kind] = problemOf(error);
  }

  /**
   * The green room's first ask. Camera and microphone go in one question, so a phone asks once; if that fails
   * each is asked for on its own, because one can be missing or blocked while the other works.
   */
  start(want: { mic: boolean; cam: boolean }) {
    this.want = { ...want };
    return this.serial(async () => {
      if (this.stopped) return;
      const mic = want.mic && !this.micTrack;
      const cam = want.cam && !this.camTrack;
      let together = false;
      if (mic && cam) {
        this.starting = { mic: true, cam: true };
        this.emit();
        try {
          const stream = await this.ask({ audio: this.audioConstraints(), video: this.videoConstraints() });
          together = true;
          const [audio, video] = [stream.getAudioTracks()[0], stream.getVideoTracks()[0]];
          if (this.stopped) stream.getTracks().forEach((t) => t.stop());
          else {
            if (audio) this.useMic(audio, true);
            if (video) this.useCam(video);
          }
        } catch (error) {
          // The question is still open, or was closed without an answer: asking twice more wouldn't help.
          if (problemOf(error) === "waiting" || /dismissed/i.test((error as Error)?.message ?? "")) {
            together = true;
            this.setProblem("mic", error);
            this.setProblem("cam", error);
          }
        }
        this.starting = { mic: false, cam: false };
      }
      // Switched off again while the question was open.
      if (!this.want.cam) this.closeCam();
      if (this.micTrack && !this.want.mic) this.micTrack.enabled = this.micOn = false;
      if (!together) {
        if (mic && this.want.mic) await this.openMic(true);
        if (cam && this.want.cam) await this.openCam();
      }
      await this.refreshDevices();
      this.emit();
    });
  }

  private useMic(track: MediaStreamTrack, on: boolean) {
    this.micTrack?.stop();
    this.micTrack = track;
    track.enabled = on;
    this.micOn = on;
    this.problems.mic = null;
    track.addEventListener("ended", () => {
      if (this.micTrack !== track) return;
      this.micTrack = null;
      this.micOn = false;
      this.lost("mic");
    });
    this.watchLevel(track);
  }

  private useCam(track: MediaStreamTrack) {
    this.camTrack?.stop();
    this.camTrack = track;
    track.contentHint = "motion";
    this.camStream = new MediaStream([track]);
    this.camOn = true;
    this.camPaused = track.muted;
    this.problems.cam = null;
    const { facingMode } = track.getSettings?.() ?? {};
    if (facingMode) this.mirror = facingMode !== "environment";
    const paused = () => {
      if (this.camTrack !== track || this.camPaused === track.muted) return;
      this.camPaused = track.muted;
      this.emit();
      if (track.muted && document.visibilityState === "visible" && Date.now() - this.reopenedAt.cam > 10_000) this.recoverSoon();
    };
    track.addEventListener("mute", paused);
    track.addEventListener("unmute", paused);
    track.addEventListener("ended", () => {
      if (this.camTrack !== track) return;
      this.closeCam();
      this.lost("cam");
    });
  }

  private closeCam() {
    this.camTrack?.stop();
    this.camTrack = null;
    this.camStream = null;
    this.camOn = false;
    this.camPaused = false;
  }

  /** The phone took the device away. On screen: try to get it back. In the background: `onReturn` does it. */
  private lost(kind: "mic" | "cam") {
    if (this.want[kind] && document.visibilityState === "visible") {
      if (Date.now() - this.reopenedAt[kind] > 10_000) this.recoverSoon();
      else this.problems[kind] = "failed";
    }
    this.emit();
  }

  /** Back on screen: a camera or microphone that was on, and that the phone stopped meanwhile, is opened again. */
  private recoverSoon() {
    window.clearTimeout(this.recoverTimer);
    this.recoverTimer = window.setTimeout(() => {
      void this.serial(async () => {
        if (this.stopped || document.visibilityState !== "visible") return;
        const gone = (kind: "mic" | "cam") => {
          const track = kind === "mic" ? this.micTrack : this.camTrack;
          // A person who said no isn't asked again by us; watchPermissions and the buttons cover a change of mind.
          const no = ["blocked", "insecure", "missing"].includes(this.problems[kind] ?? "");
          if (!this.want[kind] || no || (track && track.readyState !== "ended" && !track.muted)) return false;
          if (this.mayReopen?.(kind) !== false) return true;
          // The host's "off" stands, also after they allow it again: the person turns it on themselves.
          this.want[kind] = false;
          return false;
        };
        if (gone("cam")) {
          this.reopenedAt.cam = Date.now();
          await this.openCam();
        }
        if (gone("mic")) {
          this.reopenedAt.mic = Date.now();
          await this.openMic(true);
        }
        if (this.audio && this.audio.state !== "running") void this.audio.resume().catch(() => undefined);
        this.emit();
      });
    }, RECOVER_MS);
  }

  private async openMic(on: boolean) {
    this.starting.mic = true;
    this.emit();
    // Let go of the old one first: phones give a microphone to one request at a time.
    this.micTrack?.stop();
    this.analysedTrack?.stop();
    this.micTrack = this.analysedTrack = null;
    this.micOn = false;
    try {
      const track = (await this.ask({ audio: this.audioConstraints() })).getAudioTracks()[0];
      if (this.stopped) track?.stop();
      else if (!track) this.problems.mic = "missing";
      else this.useMic(track, on);
    } catch (error) {
      this.setProblem("mic", error);
    }
    this.starting.mic = false;
  }

  private async openCam(video = this.videoConstraints()) {
    this.starting.cam = true;
    this.emit();
    this.closeCam();
    try {
      const track = (await this.ask({ video })).getVideoTracks()[0];
      if (this.stopped) track?.stop();
      else if (!track) this.problems.cam = "missing";
      else this.useCam(track);
    } catch (error) {
      this.setProblem("cam", error);
    }
    this.starting.cam = false;
    return this.camOn;
  }

  setMic(on: boolean) {
    this.want.mic = on;
    this.onChoice?.("mic", on);
    return this.serial(async () => {
      if (this.stopped) return false;
      if (on && (!this.micTrack || this.micTrack.readyState === "ended")) {
        await this.openMic(true);
        await this.refreshDevices();
      } else if (this.micTrack) {
        this.micTrack.enabled = on;
        this.micOn = on;
      }
      if (!on) this.problems.mic = null;
      this.emit();
      return this.micOn;
    });
  }

  setCam(on: boolean) {
    this.want.cam = on;
    this.onChoice?.("cam", on);
    return this.serial(async () => {
      if (this.stopped) return false;
      if (!on) {
        this.closeCam();
        this.problems.cam = null;
      } else if (!this.camTrack || this.camTrack.readyState === "ended" || this.camTrack.muted) {
        await this.openCam();
        await this.refreshDevices();
      }
      this.emit();
      return this.camOn;
    });
  }

  /**
   * Pick a device. The new one replaces the old in the call without a reconnect. False when it didn't start:
   * the camera or microphone that was working is then opened again.
   */
  choose(kind: keyof DeviceChoice, deviceId: string) {
    return this.serial(async () => {
      if (this.stopped) return false;
      const before = this.choice[kind];
      this.switchFailed = null;
      this.choice = { ...this.choice, [kind]: deviceId };
      let ok = true;
      if (kind === "audioinput" && this.micTrack) {
        const on = this.micOn;
        await this.openMic(on);
        ok = !!this.micTrack;
        if (!ok) {
          this.choice = { ...this.choice, audioinput: before };
          await this.openMic(on);
        }
      }
      if (kind === "videoinput" && this.camTrack) ok = await this.swapCam({ ...this.videoConstraints(), facingMode: undefined, deviceId: { exact: deviceId } }, before);
      if (!ok) this.switchFailed = kind === "audioinput" ? "mic" : "cam";
      this.saveChoice();
      this.emit();
      return ok;
    });
  }

  /** Open another camera; if it doesn't start, go back to the one that worked. Remembers which way it points. */
  private async swapCam(video: MediaTrackConstraints, before: string) {
    const ok = await this.openCam(video);
    if (!ok) {
      this.choice = { ...this.choice, videoinput: before };
      await this.openCam();
      return false;
    }
    const settings = (this.camTrack as MediaStreamTrack | null)?.getSettings?.() ?? {};
    this.choice = { ...this.choice, videoinput: settings.deviceId ?? "" };
    this.facing = settings.facingMode === "environment" ? "environment" : settings.facingMode === "user" ? "user" : "";
    return true;
  }

  setMirror(on: boolean) {
    this.mirror = on;
    this.emit();
  }

  /** More than one camera, and one is running: "Switch camera" makes sense. */
  canFlip = () => this.camOn && this.devices.videoinput.length > 1;

  /**
   * Phones: front ↔ back camera. Asked for by direction: an iPhone lists every back lens as its own camera, so
   * stepping through the list would take several taps to come round. Computers step to the next camera.
   */
  flipCamera() {
    return this.serial(async () => {
      if (this.stopped || !this.canFlip()) return false;
      this.switchFailed = null;
      const { facingMode, deviceId } = this.camTrack?.getSettings?.() ?? {};
      const { facingMode: _facing, deviceId: _device, ...size } = this.videoConstraints();
      const cams = this.devices.videoinput;
      const next = cams[(cams.findIndex((d) => d.deviceId === deviceId) + 1) % cams.length];
      const ok = await this.swapCam(
        facingMode === "user" || facingMode === "environment"
          ? { ...size, facingMode: { exact: facingMode === "user" ? "environment" : "user" } }
          : { ...size, deviceId: { exact: next.deviceId } },
        this.choice.videoinput,
      );
      if (!ok) this.switchFailed = "cam";
      this.saveChoice();
      this.emit();
      return ok;
    });
  }

  startScreen() {
    return this.serial(async () => {
      if (this.screenTrack) return true;
      try {
        // Tab sound comes along when the person ticks "Also share tab audio" (Chrome, Edge).
        // This Paddock tab itself isn't offered: sharing it shows an endless mirror.
        const options = {
          video: { frameRate: { ideal: 15, max: 30 } },
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
          selfBrowserSurface: "exclude",
          surfaceSwitching: "include",
          systemAudio: "exclude",
        } as DisplayMediaStreamOptions;
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getDisplayMedia(options);
        } catch (error) {
          // Some browsers refuse a request that includes sound; ask again for the picture only.
          // (Cancelling the picker is "NotAllowedError" and is not asked again.)
          const name = (error as Error)?.name;
          if (name !== "TypeError" && name !== "NotSupportedError" && name !== "OverconstrainedError") throw error;
          stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 30 } }, audio: false });
        }
        const track = stream.getVideoTracks()[0];
        if (!track) return false;
        track.contentHint = "detail";
        this.screenTrack = track;
        this.screenStream = new MediaStream([track]);
        const sound = stream.getAudioTracks()[0] ?? null;
        if (sound) sound.contentHint = "music";
        this.screenAudioTrack = sound;
        this.problems.screen = null;
        // "Stop sharing" in the browser's own bar.
        track.addEventListener("ended", () => {
          if (this.screenTrack !== track) return;
          this.screenTrack = null;
          this.screenStream = null;
          this.screenAudioTrack?.stop();
          this.screenAudioTrack = null;
          this.emit();
          this.onScreenEnded?.();
        });
        this.emit();
        return true;
      } catch (error) {
        // Closing the picker isn't a problem worth showing.
        if (problemOf(error) !== "blocked" || (error as Error).message?.includes("Permission denied by system"))
          this.setProblem("screen", error);
        this.emit();
        return false;
      }
    });
  }

  stopScreen() {
    if (!this.screenTrack) return;
    this.screenTrack.stop();
    this.screenAudioTrack?.stop();
    this.screenTrack = null;
    this.screenAudioTrack = null;
    this.screenStream = null;
    this.emit();
  }

  /** Mic level 0–1, read from a copy of the mic so it still works while muted. */
  level(): number {
    if (!this.analyser || !this.levelBuffer) return 0;
    this.analyser.getByteTimeDomainData(this.levelBuffer);
    let sum = 0;
    for (const v of this.levelBuffer) {
      const x = (v - 128) / 128;
      sum += x * x;
    }
    return Math.min(1, Math.sqrt(sum / this.levelBuffer.length) * 4);
  }

  private watchLevel(track: MediaStreamTrack) {
    try {
      this.audio ??= new AudioContext();
      if (this.audio.state === "suspended") void this.audio.resume().catch(() => undefined);
      this.analysedTrack?.stop();
      const copy = track.clone();
      copy.enabled = true;
      this.analysedTrack = copy;
      const source = this.audio.createMediaStreamSource(new MediaStream([copy]));
      const analyser = this.audio.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      this.analyser = analyser;
      this.levelBuffer = new Uint8Array(new ArrayBuffer(analyser.fftSize));
    } catch {
      this.analyser = null;
    }
  }
  /** The browser allows sound after a click; call from Join. */
  resumeAudio() {
    void this.audio?.resume().catch(() => undefined);
  }

  stop() {
    this.stopped = true;
    window.clearTimeout(this.recoverTimer);
    navigator.mediaDevices?.removeEventListener?.("devicechange", this.onDeviceChange);
    document.removeEventListener("visibilitychange", this.onReturn);
    window.removeEventListener("pageshow", this.onReturn);
    for (const status of this.permissions) status.onchange = null;
    for (const track of [this.micTrack, this.camTrack, this.screenTrack, this.screenAudioTrack, this.analysedTrack]) track?.stop();
    this.micTrack = this.camTrack = this.screenTrack = this.screenAudioTrack = this.analysedTrack = null;
    this.camStream = this.screenStream = null;
    this.micOn = this.camOn = this.camPaused = false;
    this.starting = { mic: false, cam: false };
    void this.audio?.close().catch(() => undefined);
    this.audio = null;
    this.emit();
    this.listeners.clear();
  }
}
