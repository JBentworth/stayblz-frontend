/**
 * One Stayblz Paddock call: this browser's media + the API line + a direct link to each person.
 * Plain TypeScript with a subscribe/getView pair, so React only draws what it's given and nothing
 * here depends on which page is open (the call carries on while you browse Stayblz).
 */
import { ApiError } from "../../../api";
import { systemAlert } from "../../../notifications/systemAlert";
import {
  knockApi,
  leaveBeacon,
  must,
  OPEN_RULES,
  paddockApi,
  type FeedItem,
  type GoneReason,
  type JoinAnswer,
  type Knock,
  type PeerRole,
  type PeerState,
  type RoomRules,
  type RuleKey,
  type Snapshot,
  type WirePeer,
} from "../paddockApi";
import { canPickSpeaker, problemText, type DeviceChoice, type LocalMedia } from "./media";
import { camQualityFor, PeerLink, type LinkStatus, type Quality } from "./peer";
import { LiveChannel } from "./signaling";
import { MAX_PEOPLE } from "../brand";
import { play } from "./sounds";
import { callStore, type ActiveCall } from "./store";

export type CallPhase = "in" | "left" | "ended" | "removed" | "failed";

export interface Person {
  id: string;
  name: string;
  role: PeerRole;
  guest: boolean;
  /** Stayblz members (profile picture); null for guests. */
  accountId: string | null;
  me: boolean;
  /** Saddlecloth number by arrival, from 1. */
  number: number;
  state: PeerState;
  joinedAt: number;
  /** Camera video to show, or null (off, or nothing arriving yet). */
  cam: MediaStream | null;
  screen: MediaStream | null;
  link: LinkStatus | "self";
  quality: Quality | null;
  speaking: boolean;
}
export interface ChatLine {
  id: string;
  from: string;
  name: string;
  text: string;
  at: number;
  mine: boolean;
  status: "sending" | "sent" | "failed";
}
export interface Toast {
  id: string;
  kind: "info" | "knock" | "chat" | "hand" | "warn";
  text: string;
  knockId?: string;
}
export interface FloatingReaction {
  id: string;
  emoji: string;
  name: string;
}
export interface CallView {
  phase: CallPhase;
  endMessage: string;
  code: string;
  title: string;
  role: PeerRole;
  canManage: boolean;
  locked: boolean;
  guestsAllowed: boolean;
  /** The host's "let everyone…" switches. */
  rules: RoomRules;
  /** What you may do (hosts and co-hosts: everything). */
  allowed: RoomRules;
  /** Shown large for everyone by a host. */
  spotlight: string | null;
  /** Stayblz members being rung for this call. */
  ringing: { name: string; until: number }[];
  startedAt: number;
  /** When this browser joined (its own clock). */
  joinedAt: number;
  maxPeople: number;
  me: Person;
  people: Person[];
  knocks: Knock[];
  chat: ChatLine[];
  unread: number;
  reactions: FloatingReaction[];
  toasts: Toast[];
  activeSpeaker: string | null;
  trouble: boolean;
  rejoining: boolean;
  audioBlocked: boolean;
  relayAvailable: boolean;
  relayInUse: boolean;
  mic: boolean;
  cam: boolean;
  screen: boolean;
  /** Your shared tab's sound is going out too. */
  screenSound: boolean;
  hand: boolean;
  media: LocalMedia;
  speaker: string;
  /** Signed in (can ring and add people). */
  member: boolean;
}

interface Remote {
  wire: WirePeer;
  link: PeerLink;
  audio: HTMLAudioElement | null;
  audioStream: MediaStream | null;
  screenAudio: HTMLAudioElement | null;
  screenAudioStream: MediaStream | null;
  analyser: AnalyserNode | null;
  level: number;
  speakingUntil: number;
}

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const SPEAKING_LEVEL = 0.05;
const manages = (p: { role: PeerRole }) => p.role === "host" || p.role === "cohost";
const RULE_OFF: Record<RuleKey, string> = {
  mic: "The host turned off microphones for everyone. Raise your hand if you'd like to talk.",
  cam: "The host turned off cameras for everyone.",
  present: "The host turned off presenting for everyone.",
  chat: "The host turned off chat for everyone.",
  react: "The host turned off reactions for everyone.",
};

export const peerKey = (code: string) => `stayblz.paddock.peer.${code}`;
export const passKey = (code: string) => `stayblz.paddock.pass.${code}`;
/** Set before joining a call started from Stayblz Chat: ring the people in it once you're in. */
export const ringKey = (code: string) => `stayblz.paddock.ring.${code}`;
const session = {
  get(key: string) {
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string | null) {
    try {
      if (value === null) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, value);
    } catch {
      /* Remembering is a convenience. */
    }
  },
};

export class PaddockCall implements ActiveCall {
  readonly code: string;
  private seat: string;
  private peerId: string;
  private pass: string | null;
  private iceServers: RTCIceServer[];
  private relayAvailable: boolean;
  private channel: LiveChannel;
  private remotes = new Map<string, Remote>();
  private snapshot: Snapshot | null = null;
  private listeners = new Set<() => void>();
  private view: CallView;
  private emitQueued = false;
  private phase: CallPhase = "in";
  private endMessage = "";
  private chat: ChatLine[] = [];
  private unread = 0;
  private chatOpen = false;
  private toasts: Toast[] = [];
  private reactions: FloatingReaction[] = [];
  private seenKnocks = new Set<string>();
  private hand = false;
  private lastSent = "";
  private trouble = false;
  private rejoining = false;
  private audioBlocked = false;
  private activeSpeaker: string | null = null;
  private activeSince = 0;
  private audioContext: AudioContext | null = null;
  private levelTimer = 0;
  private mutedTalkSince = 0;
  private mutedHintAt = 0;
  private wakeLock: { release: () => Promise<void> } | null = null;
  private audioBox: HTMLDivElement;
  private unsubscribeMedia: () => void;
  private roomSize = 1;
  /** The full call page is showing (not the mini window). */
  private onPage = true;
  private talkingSince = 0;
  /** Host switches flip at once; the server's answer confirms (or undoes) them. */
  private ruleOverrides: Partial<RoomRules> = {};
  private lockOverride: boolean | null = null;
  /** When the call started, in this device's clock; kept through server restarts. */
  private startedAt = 0;
  private readonly joinedAt = Date.now();
  /** After a server restart, people re-join one by one: keep working links for a moment. */
  private epoch = "";
  private graceUntil = 0;
  private graceTimer = 0;

  constructor(
    code: string,
    answer: JoinAnswer,
    readonly media: LocalMedia,
    private readonly myName: string,
    /** Signed in to Stayblz (guests can't ring or add people). */
    readonly member = false,
  ) {
    this.code = code;
    this.seat = answer.seat;
    this.peerId = answer.peerId;
    this.pass = answer.pass ?? null;
    this.iceServers = answer.iceServers;
    this.relayAvailable = answer.relay;
    session.set(peerKey(code), this.peerId);
    if (this.pass) session.set(passKey(code), this.pass);
    this.audioBox = document.createElement("div");
    this.audioBox.hidden = true;
    this.audioBox.className = "pd-audio";
    document.body.appendChild(this.audioBox);
    this.channel = new LiveChannel(this.seat, {
      snapshot: (s) => this.onSnapshot(s),
      gone: (reason, message) => this.onGone(reason, message),
      trouble: (on) => {
        this.trouble = on;
        this.emit();
      },
    });
    this.channel.setBatchChars(answer.signalBatch);
    this.media.onScreenEnded = () => this.sendState();
    this.media.mayReopen = (kind) => this.buildAllowed()[kind];
    this.unsubscribeMedia = media.subscribe(() => {
      for (const r of this.remotes.values()) r.link.updateTracks();
      this.sendState();
      this.emit();
    });
    this.view = this.buildView();
  }

  start() {
    this.media.resumeAudio();
    this.channel.start();
    this.sendState();
    this.levelTimer = window.setInterval(() => this.watchLevels(), 250);
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("pagehide", this.onPageHide);
    void this.keepScreenOn();
    this.setupMediaSession();
    callStore.set(this);
    // A call started from Stayblz Chat rings the people in that chat once you're in.
    const ring = session.get(ringKey(this.code));
    if (ring !== null && this.member) {
      session.set(ringKey(this.code), null);
      window.setTimeout(() => void this.ring(undefined, ring !== "voice", true), 600);
    }
  }

  // ————— Store plumbing —————
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getView = () => this.view;
  isLive = () => this.phase === "in";
  private emit() {
    if (this.emitQueued) return;
    this.emitQueued = true;
    queueMicrotask(() => {
      this.emitQueued = false;
      this.view = this.buildView();
      this.listeners.forEach((listener) => listener());
    });
  }

  // ————— Incoming —————
  private onSnapshot(s: Snapshot) {
    const first = !this.snapshot;
    this.snapshot = s;
    // The server's clock may differ from ours; a restart starts its count again, ours doesn't.
    const start = s.room.startedAt - (s.now - Date.now());
    if (!this.startedAt || start < this.startedAt) this.startedAt = start;
    // A new inbox for me means the server forgot the room (a restart): others are re-joining too.
    if (this.epoch && s.you.epoch !== this.epoch) {
      this.graceUntil = Date.now() + 12_000;
      window.clearTimeout(this.graceTimer);
      this.graceTimer = window.setTimeout(() => this.pruneMissing(), 12_500);
    }
    this.epoch = s.you.epoch;
    // Everyone here except me gets a direct link.
    for (const wire of s.peers) {
      if (wire.id === this.peerId) continue;
      const existing = this.remotes.get(wire.id);
      if (existing) existing.wire = wire;
      else this.addRemote(wire);
    }
    this.pruneMissing();
    for (const signal of s.signals) {
      if (signal.type === "control") this.onControl((signal.data as { action?: string })?.action);
      else this.remotes.get(signal.from)?.link.handle(signal.type, signal.gen, signal.data);
    }
    this.gateAudio();
    const rules = s.room.rules ?? OPEN_RULES;
    for (const key of Object.keys(this.ruleOverrides) as RuleKey[]) if (rules[key] === this.ruleOverrides[key]) delete this.ruleOverrides[key];
    if (this.lockOverride === s.room.locked) this.lockOverride = null;
    this.onFeed(s.feed, first);
    if (s.you.role === "host" || s.you.role === "cohost")
      for (const k of s.knocks)
        if (!this.seenKnocks.has(k.id)) {
          this.seenKnocks.add(k.id);
          play("knock", this.media.choice.audiooutput);
          this.toast({ kind: "knock", text: `${k.name}${k.guest ? " (guest)" : ""} wants to join`, knockId: k.id }, 20_000);
          this.outside(`${k.name} wants to join`, `${s.room.title}: let them in from the call.`, `knock-${this.code}`);
        }
    this.emit();
  }

  /** While the call page is in the background (another tab, or the mini window), a system notification. */
  private outside(title: string, body: string, tag: string) {
    if (document.visibilityState === "visible" && document.hasFocus()) return;
    void systemAlert({ title, body, url: `/paddock/${this.code}`, tag, silent: true });
  }

  /**
   * Sound follows what the server says: when a host turned microphones off for everyone, a person who
   * isn't allowed to talk is silent here even if their browser keeps sending. Shared-tab sound plays
   * only while they're presenting.
   */
  private gateAudio() {
    const rules = this.snapshot?.room.rules ?? OPEN_RULES;
    for (const r of this.remotes.values()) {
      if (r.audio) r.audio.muted = !rules.mic && !manages(r.wire) && !r.wire.state.mic;
      if (r.screenAudio) r.screenAudio.muted = !r.wire.state.screen;
    }
  }

  private onFeed(feed: FeedItem[], first: boolean) {
    for (const item of feed) {
      const mine = item.from === this.peerId;
      if (item.kind === "chat") {
        const existing = this.chat.find((c) => c.id === item.id && c.from === item.from);
        if (existing) existing.status = "sent";
        else {
          this.chat.push({ id: item.id, from: item.from, name: item.name, text: item.text, at: item.at, mine, status: "sent" });
          if (!mine && !first) {
            if (!this.chatOpen) {
              this.unread++;
              this.toast({ kind: "chat", text: `${item.name}: ${item.text}` }, 5_000);
              this.outside(item.name, item.text.slice(0, 140), `chat-${this.code}`);
            }
            play("message", this.media.choice.audiooutput);
          }
        }
        if (this.chat.length > 300) this.chat.splice(0, this.chat.length - 300);
      } else if (item.kind === "reaction" && !mine) this.float(item.text, item.name);
      else if (item.kind === "notice" && !mine && !first) {
        this.toast({ kind: "info", text: item.text }, 4_000);
        play(item.text.endsWith("joined") ? "join" : "leave", this.media.choice.audiooutput);
      }
    }
  }

  /** `want` counts too: a phone may have taken the device away for a moment, and it must not come back on after this. */
  private onControl(action: string | undefined) {
    if (action === "mute" && (this.media.micOn || this.media.want.mic)) {
      void this.media.setMic(false);
      this.toast({ kind: "warn", text: "A host muted your microphone. Unmute when you want to talk." }, 6_000);
    } else if (action === "lower-hand" && this.hand) {
      this.hand = false;
      this.sendState();
      this.toast({ kind: "info", text: "A host lowered your hand." }, 4_000);
    } else if (action === "stop-screen" && this.media.screenTrack) {
      this.media.stopScreen();
      this.toast({ kind: "warn", text: "A host stopped your presentation." }, 5_000);
    } else if (action === "stop-cam" && (this.media.camOn || this.media.want.cam)) {
      void this.media.setCam(false);
      this.toast({ kind: "warn", text: "A host turned off your camera." }, 6_000);
    }
  }

  private async onGone(reason: GoneReason, message: string) {
    if (reason === "expired") return this.rejoin();
    this.finish(reason === "removed" ? "removed" : reason === "ended" ? "ended" : "left", message);
  }

  /** The seat lapsed (normal every 15 minutes, or after a server restart): join again quietly. */
  private async rejoin() {
    if (this.rejoining || this.phase !== "in") return;
    this.rejoining = true;
    this.emit();
    for (let attempt = 0; attempt < 8 && this.phase === "in"; attempt++) {
      try {
        const state = this.myState();
        const answer = this.pass
          ? must(await knockApi.rejoin(this.pass, this.peerId, undefined, state))
          : await paddockApi.join(this.code, this.peerId, undefined, state);
        this.seat = answer.seat;
        this.iceServers = answer.iceServers;
        this.relayAvailable = answer.relay;
        this.rejoining = false;
        this.lastSent = "";
        this.channel.setBatchChars(answer.signalBatch);
        this.channel.setSeat(answer.seat);
        this.sendState();
        this.emit();
        return;
      } catch (error) {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 429) {
          this.rejoining = false;
          return this.finish(error.code === "removed" ? "removed" : "failed", error.message);
        }
        await new Promise((resolve) => window.setTimeout(resolve, Math.min(10_000, 1000 * 2 ** attempt)));
      }
    }
    this.rejoining = false;
    if (this.phase === "in") this.finish("failed", "We lost the connection to Stayblz. Check your internet, then rejoin.");
  }

  // ————— People —————
  private addRemote(wire: WirePeer) {
    const remote: Remote = {
      wire,
      audio: null,
      audioStream: null,
      screenAudio: null,
      screenAudioStream: null,
      analyser: null,
      level: 0,
      speakingUntil: 0,
      link: new PeerLink({
        selfId: this.peerId,
        remoteId: wire.id,
        iceServers: this.iceServers,
        send: (type, gen, data) => this.channel.signal(wire.id, type, gen, data),
        local: () => ({
          audio: this.media.micTrack,
          cam: this.media.camTrack,
          screen: this.media.screenTrack,
          screenAudio: this.media.screenAudioTrack,
        }),
        onChange: () => {
          this.attachAudio(remote);
          this.emit();
        },
        camQuality: () => camQualityFor(this.roomSize),
      }),
    };
    this.remotes.set(wire.id, remote);
  }

  /** People no longer in the room lose their link (unless they're still connected during a restart's grace). */
  private pruneMissing() {
    if (this.phase !== "in" || !this.snapshot) return;
    const present = new Set(this.snapshot.peers.map((p) => p.id));
    const grace = Date.now() < this.graceUntil;
    for (const [id, remote] of this.remotes)
      if (!present.has(id) && !(grace && remote.link.status === "connected")) this.dropRemote(id, remote);
    if (this.remotes.size + 1 !== this.roomSize) {
      this.roomSize = this.remotes.size + 1;
      for (const r of this.remotes.values()) void r.link.applyBitrates();
    }
    this.emit();
  }

  private dropRemote(id: string, remote: Remote) {
    remote.link.close();
    remote.audio?.remove();
    remote.screenAudio?.remove();
    this.remotes.delete(id);
    if (this.activeSpeaker === id) this.activeSpeaker = null;
  }

  /** Sound plays from hidden audio elements (videos stay muted, so nothing plays twice). */
  private attachAudio(remote: Remote) {
    const tab = remote.link.streams.screenAudio;
    if (tab && tab !== remote.screenAudioStream) {
      remote.screenAudioStream = tab;
      remote.screenAudio ??= this.audioBox.appendChild(document.createElement("audio"));
      remote.screenAudio.className = "is-tab";
      remote.screenAudio.autoplay = true;
      remote.screenAudio.srcObject = tab;
      remote.screenAudio.muted = !remote.wire.state.screen;
      this.applySpeaker(remote.screenAudio);
      remote.screenAudio.play().catch(() => undefined);
    }
    const stream = remote.link.streams.audio;
    if (!stream || stream === remote.audioStream) return;
    remote.audioStream = stream;
    if (!remote.audio) {
      remote.audio = document.createElement("audio");
      remote.audio.className = "is-voice";
      remote.audio.autoplay = true;
      this.audioBox.appendChild(remote.audio);
    }
    remote.audio.srcObject = stream;
    this.applySpeaker(remote.audio);
    remote.audio.play().catch(() => {
      this.audioBlocked = true;
      this.emit();
    });
    this.gateAudio();
    try {
      this.audioContext ??= new AudioContext();
      const source = this.audioContext.createMediaStreamSource(stream);
      const analyser = this.audioContext.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      remote.analyser = analyser;
    } catch {
      remote.analyser = null;
    }
  }

  private applySpeaker(el: HTMLAudioElement) {
    const id = this.media.choice.audiooutput;
    if (!canPickSpeaker()) return;
    void (el as HTMLAudioElement & { setSinkId: (id: string) => Promise<void> }).setSinkId(id || "").catch(() => undefined);
  }

  /** The browser blocked sound until a click: the "Turn on sound" button calls this. */
  resumeAudio() {
    this.audioBlocked = false;
    void this.audioContext?.resume().catch(() => undefined);
    this.media.resumeAudio();
    for (const r of this.remotes.values()) {
      r.audio?.play().catch(() => {
        this.audioBlocked = true;
      });
      r.screenAudio?.play().catch(() => undefined);
    }
    this.emit();
  }

  private watchLevels() {
    if (this.phase !== "in") return;
    const now = performance.now();
    let changed = false;
    const buffer = new Uint8Array(new ArrayBuffer(512));
    let loudest: string | null = null;
    let loudestLevel = 0;
    for (const [id, r] of this.remotes) {
      if (!r.analyser || !r.wire.state.mic) {
        r.level = 0;
      } else {
        r.analyser.getByteTimeDomainData(buffer);
        let sum = 0;
        for (const v of buffer) sum += ((v - 128) / 128) ** 2;
        r.level = Math.sqrt(sum / buffer.length) * 4;
      }
      const wasSpeaking = r.speakingUntil > now;
      if (r.level > SPEAKING_LEVEL) r.speakingUntil = now + 700;
      if (wasSpeaking !== r.speakingUntil > now) changed = true;
      if (r.speakingUntil > now && r.level > loudestLevel) {
        loudest = id;
        loudestLevel = r.level;
      }
    }
    if (loudest && loudest !== this.activeSpeaker && now - this.activeSince > 900) {
      this.activeSpeaker = loudest;
      this.activeSince = now;
      changed = true;
    }
    // "You're muted" hint when someone talks into a muted mic for a moment.
    const myLevel = this.media.level();
    if (!this.media.micOn && this.media.micTrack && myLevel > 0.14) {
      this.mutedTalkSince ||= now;
      if (now - this.mutedTalkSince > 1200 && now - this.mutedHintAt > 30_000) {
        this.mutedHintAt = now;
        this.toast({ kind: "warn", text: "You're muted. Unmute (Ctrl+D) or hold Space to talk." }, 5_000);
      }
    } else this.mutedTalkSince = 0;
    const meSpeaking = this.media.micOn && myLevel > SPEAKING_LEVEL;
    if (meSpeaking !== this.view.me.speaking) changed = true;
    // Talking with your hand up: the hand comes down by itself, as your turn has come.
    if (this.hand && this.media.micOn && myLevel > 0.12) {
      this.talkingSince ||= now;
      if (now - this.talkingSince > 1800) {
        this.talkingSince = 0;
        this.setHand(false);
        this.toast({ kind: "info", text: "Your hand went down because you started talking." }, 4_000);
      }
    } else if (myLevel < 0.06) this.talkingSince = 0;
    if (changed) this.emit();
  }

  // ————— Outgoing —————
  /** What the others are told. A camera the phone has paused counts as off: they see your face card, not a frozen picture. */
  private myState() {
    return { mic: this.media.micOn, cam: this.media.camOn && !this.media.camPaused, screen: !!this.media.screenTrack, hand: this.hand };
  }
  private sendState() {
    if (this.phase !== "in") return;
    const state = this.myState();
    const key = JSON.stringify(state);
    if (key === this.lastSent) return;
    this.lastSent = key;
    this.channel.state(state);
  }

  /** False (with a note) when a host switched this off for everyone. */
  private may(rule: RuleKey) {
    if (this.buildAllowed()[rule]) return true;
    this.toast({ kind: "warn", text: RULE_OFF[rule] }, 5_000);
    return false;
  }
  private buildAllowed(): RoomRules {
    const s = this.snapshot;
    if (!s || s.you.role === "host" || s.you.role === "cohost") return OPEN_RULES;
    return s.room.rules ?? OPEN_RULES;
  }

  toggleMic = async () => {
    if (!this.media.micOn && !this.may("mic")) return;
    await this.media.setMic(!this.media.micOn);
    if (this.media.problems.mic) this.toast({ kind: "warn", text: problemMessage(this.media, "mic") }, 7_000);
  };
  toggleCam = async () => {
    if (!this.media.camOn && !this.may("cam")) return;
    const on = !this.media.camOn;
    await this.media.setCam(on);
    if (on && this.media.problems.cam) this.toast({ kind: "warn", text: problemMessage(this.media, "cam") }, 7_000);
  };
  /** Phones: front ↔ back camera. */
  flipCamera = async () => {
    if (!(await this.media.flipCamera())) this.switchFailed("cam");
  };
  /** The camera or microphone that was picked didn't start. The one before it is back, unless that failed too. */
  private switchFailed(kind: "mic" | "cam") {
    const what = kind === "mic" ? "microphone" : "camera";
    const back = kind === "mic" ? !!this.media.micTrack : this.media.camOn;
    this.note(back ? `That ${what} couldn't start, so you're back on the one you had.` : problemMessage(this.media, kind) || `The ${what} couldn't start. Try again.`, "warn");
  }
  toggleScreen = async () => {
    if (this.media.screenTrack) return this.media.stopScreen();
    if (!this.may("present")) return;
    const ok = await this.media.startScreen();
    if (!ok && this.media.problems.screen) this.toast({ kind: "warn", text: problemMessage(this.media, "screen") }, 7_000);
    else if (ok && !this.media.screenAudioTrack && this.view.people.length > 1)
      this.toast({ kind: "info", text: "You're presenting without sound. To share a race replay with sound, share a browser tab and tick “Also share tab audio”." }, 7_000);
  };
  /** Push to talk: hold Space while muted. */
  talk = (on: boolean) => {
    if (on && !this.buildAllowed().mic) return;
    void this.media.setMic(on);
  };
  setHand = (on: boolean) => {
    this.hand = on;
    if (on) play("hand", this.media.choice.audiooutput);
    this.sendState();
    this.emit();
  };
  react = (emoji: string) => {
    if (!this.may("react")) return;
    this.float(emoji, this.myName);
    void this.channel.post("/react", { emoji });
  };
  sendChat = (text: string) => {
    if (!this.may("chat")) return;
    const line: ChatLine = { id: uid(), from: this.peerId, name: this.myName, text, at: Date.now(), mine: true, status: "sending" };
    this.chat.push(line);
    this.emit();
    void this.deliver(line);
  };
  retryChat = (id: string) => {
    const line = this.chat.find((c) => c.id === id && c.mine);
    if (!line) return;
    line.status = "sending";
    this.emit();
    void this.deliver(line);
  };
  private async deliver(line: ChatLine) {
    const answer = await this.channel.post("/chat", { id: line.id, text: line.text });
    line.status = answer.status === 201 ? "sent" : "failed";
    if (answer.status !== 201 && answer.status !== 0) {
      const error = (answer.data as { error?: string } | null)?.error;
      if (error) this.toast({ kind: "warn", text: error }, 5_000);
    }
    this.emit();
  }
  setChatOpen = (open: boolean) => {
    this.chatOpen = open;
    if (open && this.unread) this.unread = 0;
    this.toasts = this.toasts.filter((t) => !(open && t.kind === "chat"));
    this.emit();
  };
  chooseDevice = async (kind: keyof DeviceChoice, id: string) => {
    if (!(await this.media.choose(kind, id)) && kind !== "audiooutput") this.switchFailed(kind === "audioinput" ? "mic" : "cam");
    if (kind === "audiooutput") for (const r of this.remotes.values()) if (r.audio) this.applySpeaker(r.audio);
  };
  retryLink = (peerId: string) => this.remotes.get(peerId)?.link.retry(true);

  // ————— Host tools —————
  private async host(body: Record<string, unknown>) {
    const answer = await this.channel.post<{ error?: string }>("/host", body);
    if (answer.status !== 200) this.toast({ kind: "warn", text: answer.data?.error ?? "That didn't work. Try again." }, 5_000);
    return answer.status === 200;
  }
  admit = (knockId: string, allow: boolean) => {
    this.dismissKnock(knockId);
    return this.host({ action: allow ? "admit" : "deny", knock: knockId });
  };
  admitAll = () => {
    this.toasts = this.toasts.filter((t) => t.kind !== "knock");
    return this.host({ action: "admit-all" });
  };
  mute = (peerId: string) => this.host({ action: "mute", peer: peerId });
  muteAll = () => this.host({ action: "mute-all" });
  lowerHand = (peerId: string) => this.host({ action: "lower-hand", peer: peerId });
  lowerAll = () => this.host({ action: "lower-all" });
  stopScreenOf = (peerId: string) => this.host({ action: "stop-screen", peer: peerId });
  removePerson = (peerId: string) => this.host({ action: "remove", peer: peerId });
  makeCohost = (peerId: string, on: boolean) => this.host({ action: "cohost", peer: peerId, on });
  lock = async (on: boolean) => {
    this.lockOverride = on;
    this.emit();
    const ok = await this.host({ action: "lock", on });
    if (!ok) {
      this.lockOverride = null;
      this.emit();
    }
    return ok;
  };
  stopCamOf = (peerId: string) => this.host({ action: "stop-cam", peer: peerId });
  setRule = async (rule: RuleKey, on: boolean) => {
    this.ruleOverrides = { ...this.ruleOverrides, [rule]: on };
    this.emit();
    const ok = await this.host({ action: "rules", rule, on });
    if (!ok) {
      delete this.ruleOverrides[rule];
      this.emit();
    }
    return ok;
  };
  spotlight = (peerId: string | null) => this.host({ action: "spotlight", peer: peerId });

  /** Ring the people named on this meeting who aren't here (or just `ids`). Signed-in members only. */
  ring = async (ids?: string[], video = true, quiet = false) => {
    if (!this.member) return [];
    try {
      const { rang } = await paddockApi.ring(this.code, { ids, video });
      if (rang.length) this.toast({ kind: "info", text: `Ringing ${listNames(rang.map((p) => p.name))}…` }, 4_000);
      else if (!quiet) this.toast({ kind: "info", text: "There's nobody to ring right now: everyone invited is here or already being rung." }, 5_000);
      return rang;
    } catch (error) {
      if (!quiet) this.toast({ kind: "warn", text: error instanceof Error ? error.message : "Ringing didn't work. Try again." }, 5_000);
      return [];
    }
  };
  /** Add Stayblz members to this meeting and ring them (hosts and co-hosts). Throws with a friendly message. */
  addPeople = async (ids: string[]) => {
    const answer = await paddockApi.invite(this.code, ids, true);
    const names = [...answer.rang, ...answer.invited].map((p) => p.name);
    if (names.length) this.toast({ kind: "info", text: answer.rang.length ? `Ringing ${listNames(names)}…` : `Added ${listNames(names)}.` }, 4_000);
    return answer;
  };
  /** The full call page is (or isn't) on screen; the mini window shows alerts otherwise. */
  setOnPage = (on: boolean) => {
    this.onPage = on;
  };
  get isOnPage() {
    return this.onPage;
  }
  endForAll = async () => {
    if (await this.host({ action: "end" })) this.finish("ended", "You ended the call for everyone.");
  };

  leave = async () => {
    if (this.phase !== "in") return;
    const seat = this.seat;
    this.finish("left", "You left the call.");
    const answer = await this.channel.post("/leave", { seat });
    if (answer.status === 0) leaveBeacon(seat);
  };

  // ————— Notices —————
  private toast(toast: Omit<Toast, "id">, ms: number) {
    const id = uid();
    this.toasts = [...this.toasts.filter((t) => t.text !== toast.text), { ...toast, id }].slice(-4);
    window.setTimeout(() => this.dismissToast(id), ms);
    this.emit();
  }
  /** A short note in the call ("Link copied."). */
  note = (text: string, kind: "info" | "warn" = "info") => this.toast({ kind, text }, kind === "warn" ? 7_000 : 3_500);
  dismissToast = (id: string) => {
    const before = this.toasts.length;
    this.toasts = this.toasts.filter((t) => t.id !== id);
    if (this.toasts.length !== before) this.emit();
  };
  private dismissKnock(knockId: string) {
    this.toasts = this.toasts.filter((t) => t.knockId !== knockId);
    this.emit();
  }
  private float(emoji: string, name: string) {
    const id = uid();
    this.reactions = [...this.reactions, { id, emoji, name }].slice(-12);
    window.setTimeout(() => {
      this.reactions = this.reactions.filter((r) => r.id !== id);
      this.emit();
    }, 3200);
    this.emit();
  }

  // ————— Page life —————
  /** The browser's own media controls (and automatic picture-in-picture where the browser offers it). */
  private setupMediaSession() {
    const session = navigator.mediaSession as MediaSession & { setMicrophoneActive?: (on: boolean) => void; setCameraActive?: (on: boolean) => void };
    if (!session?.setActionHandler) return;
    const handlers: [string, () => void][] = [
      ["togglemicrophone", () => void this.toggleMic()],
      ["togglecamera", () => void this.toggleCam()],
      ["hangup", () => void this.leave()],
    ];
    for (const [action, handler] of handlers)
      try {
        session.setActionHandler(action as MediaSessionAction, handler);
      } catch {
        /* Not every browser knows every action. */
      }
  }
  private clearMediaSession() {
    for (const action of ["togglemicrophone", "togglecamera", "hangup", "enterpictureinpicture"])
      try {
        navigator.mediaSession?.setActionHandler(action as MediaSessionAction, null);
      } catch {
        /* ignore */
      }
  }
  private onVisibility = () => {
    if (document.visibilityState !== "visible" || this.phase !== "in") return;
    void this.keepScreenOn();
    // The camera and microphone come back by themselves (media.ts). Phones also pause the sound: play it again.
    if (this.audioContext && this.audioContext.state !== "running") void this.audioContext.resume().catch(() => undefined);
    for (const r of this.remotes.values()) {
      if (r.audio?.paused)
        r.audio.play().catch(() => {
          this.audioBlocked = true;
          this.emit();
        });
      if (r.screenAudio?.paused) r.screenAudio.play().catch(() => undefined);
    }
  };
  private onPageHide = () => {
    if (this.phase === "in") leaveBeacon(this.seat);
  };
  private async keepScreenOn() {
    try {
      const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } };
      if (nav.wakeLock && document.visibilityState === "visible") this.wakeLock = await nav.wakeLock.request("screen");
    } catch {
      /* Not supported, or the battery saver said no. */
    }
  }

  /** Stop everything (left, ended, removed, or lost). The last view stays for the "you left" page. */
  private finish(phase: CallPhase, message: string) {
    if (this.phase !== "in") return;
    this.phase = phase;
    this.endMessage = message;
    this.channel.stop();
    window.clearInterval(this.levelTimer);
    window.clearTimeout(this.graceTimer);
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("pagehide", this.onPageHide);
    for (const [id, remote] of this.remotes) this.dropRemote(id, remote);
    this.clearMediaSession();
    this.unsubscribeMedia();
    this.media.stop();
    this.audioBox.remove();
    void this.audioContext?.close().catch(() => undefined);
    void this.wakeLock?.release().catch(() => undefined);
    this.toasts = [];
    if (phase === "removed" || phase === "ended") session.set(passKey(this.code), null);
    if (phase !== "removed") play("leave");
    this.emit();
    callStore.changed();
  }

  // ————— The view the UI draws —————
  private buildView(): CallView {
    const s = this.snapshot;
    const media = this.media;
    const current = s?.peers ?? [{ id: this.peerId, name: this.myName, role: "member" as PeerRole, guest: false, state: { mic: false, cam: false, screen: false, hand: null }, joinedAt: Date.now() }];
    // People kept through a restart's grace still show (from what we last knew).
    const kept = [...this.remotes.values()].map((r) => r.wire).filter((w) => !current.some((p) => p.id === w.id));
    const wires = [...current, ...kept];
    const order = [...wires].sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));
    const now = performance.now();
    const people: Person[] = order.map((wire, index) => {
      const me = wire.id === this.peerId;
      if (me) {
        const state: PeerState = { mic: media.micOn, cam: media.camOn && !media.camPaused, screen: !!media.screenTrack, hand: this.hand ? (wire.state.hand ?? Date.now()) : null };
        return {
          ...wire,
          accountId: wire.accountId ?? null,
          name: wire.name,
          me: true,
          number: index + 1,
          state,
          cam: media.camOn && !media.camPaused ? media.camStream : null,
          screen: media.screenStream,
          link: "self",
          quality: null,
          speaking: media.micOn && media.level() > SPEAKING_LEVEL,
        };
      }
      const r = this.remotes.get(wire.id);
      const flowing = (stream: MediaStream | null | undefined) => {
        const track = stream?.getVideoTracks()[0];
        return track && track.readyState === "live" && !track.muted ? stream! : null;
      };
      return {
        ...wire,
        accountId: wire.accountId ?? null,
        me: false,
        number: index + 1,
        cam: wire.state.cam ? flowing(r?.link.streams.cam) : null,
        screen: wire.state.screen ? flowing(r?.link.streams.screen) : null,
        link: r?.link.status ?? "connecting",
        quality: r?.link.quality ?? null,
        speaking: !!r && r.speakingUntil > now,
      };
    });
    const me = people.find((p) => p.me)!;
    const role = s?.you.role ?? "member";
    return {
      phase: this.phase,
      endMessage: this.endMessage,
      code: this.code,
      title: s?.room.title ?? "",
      role,
      canManage: role === "host" || role === "cohost",
      locked: this.lockOverride ?? s?.room.locked ?? false,
      guestsAllowed: s?.room.guestsAllowed ?? true,
      rules: { ...(s?.room.rules ?? OPEN_RULES), ...this.ruleOverrides },
      allowed: this.buildAllowed(),
      spotlight: s?.room.spotlight && people.some((p) => p.id === s.room.spotlight) ? s.room.spotlight : null,
      ringing: s?.room.ringing ?? [],
      startedAt: this.startedAt || this.joinedAt,
      joinedAt: this.joinedAt,
      maxPeople: s?.room.maxPeople ?? MAX_PEOPLE,
      me,
      people,
      knocks: role === "host" || role === "cohost" ? (s?.knocks ?? []) : [],
      chat: [...this.chat],
      unread: this.unread,
      reactions: this.reactions,
      toasts: this.toasts,
      activeSpeaker: this.activeSpeaker,
      trouble: this.trouble,
      rejoining: this.rejoining,
      audioBlocked: this.audioBlocked,
      relayAvailable: this.relayAvailable,
      relayInUse: [...this.remotes.values()].some((r) => r.link.relayed),
      mic: media.micOn,
      cam: media.camOn,
      screen: !!media.screenTrack,
      screenSound: !!media.screenAudioTrack,
      hand: this.hand,
      media,
      speaker: media.choice.audiooutput,
      member: this.member,
    };
  }
}

export function listNames(names: string[]) {
  if (names.length <= 1) return names.join("");
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function problemMessage(media: LocalMedia, kind: "mic" | "cam" | "screen") {
  const problem = media.problems[kind];
  const what = kind === "mic" ? "microphone" : kind === "cam" ? "camera" : "screen sharing";
  return problem ? problemText[problem](what) : "";
}
