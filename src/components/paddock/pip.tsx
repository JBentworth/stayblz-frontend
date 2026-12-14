import { createRoot, type Root } from "react-dom/client";
import { openInApp } from "../../notifications/systemAlert";
import type { PaddockCall } from "./engine/call";
import { saddlecloth } from "./brand";
import { focusOf } from "./layout";
import { MiniView } from "./MiniCall";
import { initials } from "./useCall";

/**
 * Picture-in-picture: the call in a small always-on-top window while you use other apps or tabs.
 * Chrome and Edge on computers get a real window with the call's controls (Document Picture-in-Picture).
 * Phones and other browsers float one video: its own element (`preparePip`), not a tile on the page, so it keeps
 * going when tiles move or the page changes, follows whoever is talking, and shows a name card when every camera is off.
 */
type DocPip = { requestWindow: (options: { width: number; height: number }) => Promise<Window>; window: Window | null };
const docPip = () => (window as unknown as { documentPictureInPicture?: DocPip }).documentPictureInPicture;
/** Older iPhones only know Apple's own name for it. */
type AppleVideo = HTMLVideoElement & { webkitSupportsPresentationMode?: (mode: string) => boolean; webkitSetPresentationMode?: (mode: string) => void };
const applePip = (video: AppleVideo) => !!video.webkitSetPresentationMode && !!video.webkitSupportsPresentationMode?.("picture-in-picture");
let supported: boolean | null = null;
export const canPip = () =>
  (supported ??= typeof window !== "undefined" && (!!docPip() || !!document.pictureInPictureEnabled || applePip(document.createElement("video"))));

let pipWindow: Window | null = null;
let root: Root | null = null;

export async function openPip(call: PaddockCall): Promise<boolean> {
  const api = docPip();
  if (api) {
    if (pipWindow && !pipWindow.closed) {
      pipWindow.focus();
      return true;
    }
    try {
      const win = await api.requestWindow({ width: 380, height: 260 });
      // Same styles and theme as the page.
      document.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => win.document.head.appendChild(node.cloneNode(true)));
      win.document.documentElement.dataset.theme = document.documentElement.dataset.theme ?? "light";
      win.document.title = "Stayblz Paddock";
      win.document.body.className = "pd-pip-body";
      const host = win.document.createElement("div");
      host.className = "gx-layer pd-pip-root";
      win.document.body.appendChild(host);
      root = createRoot(host);
      root.render(
        <MiniView
          call={call}
          inPip
          onReturn={() => {
            window.focus();
            openInApp(`/paddock/${call.code}`);
            win.close();
          }}
        />,
      );
      pipWindow = win;
      win.addEventListener("pagehide", () => {
        root?.unmount();
        root = null;
        pipWindow = null;
      });
      return true;
    } catch {
      /* Fall back to the video. */
    }
  }
  preparePip(call);
  const video = floating?.video as AppleVideo | undefined;
  if (!video) return false;
  try {
    if (video.readyState < HTMLMediaElement.HAVE_METADATA)
      await new Promise<void>((resolve, reject) => {
        video.addEventListener("loadedmetadata", () => resolve(), { once: true });
        window.setTimeout(() => reject(new Error("no picture")), 1500);
      });
    if (document.pictureInPictureElement === video) return true;
    if (document.pictureInPictureEnabled) await video.requestPictureInPicture();
    else if (applePip(video)) video.webkitSetPresentationMode!("picture-in-picture");
    else return false;
    return true;
  } catch {
    return false;
  }
}

let floating: { call: PaddockCall; video: HTMLVideoElement } | null = null;
let stopFloating: (() => void) | null = null;

/**
 * Gets the floating video ready, so the tap on "Picture-in-picture" can open it at once (phones refuse it after a
 * wait). Safe to call again; it cleans up when the call ends. Does nothing where the real window is used.
 */
export function preparePip(call: PaddockCall) {
  if (docPip() || !canPip() || floating?.call === call || !call.isLive()) return;
  stopFloating?.();
  const video = document.createElement("video");
  video.className = "pd-pip-source";
  video.muted = video.autoplay = video.playsInline = true;
  video.setAttribute("aria-hidden", "true");
  document.body.appendChild(video);
  const card = nameCard();
  const play = () => void video.play().catch(() => undefined);
  const update = () => {
    const view = call.getView();
    if (view.phase !== "in") return stop();
    const { person, stream } = focusOf(view);
    if (stream) card.rest();
    const next = stream ?? card.show(person?.name ?? view.title, person ? saddlecloth(person.number) : null);
    if (next && video.srcObject !== next) {
      video.srcObject = next;
      play();
    }
  };
  // The floating window's own pause button would leave a frozen picture of a live call.
  video.addEventListener("pause", play);
  const unsubscribe = call.subscribe(update);
  function stop() {
    unsubscribe();
    card.rest();
    video.removeEventListener("pause", play);
    if (document.pictureInPictureElement === video) void document.exitPictureInPicture().catch(() => undefined);
    video.srcObject = null;
    video.remove();
    if (floating?.video === video) floating = stopFloating = null;
  }
  floating = { call, video };
  stopFloating = stop;
  update();
}

/** A drawn card (initials on their saddlecloth colour, and the name) as a video, for when nobody's camera is on. */
function nameCard() {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 360;
  let stream: MediaStream | null = null;
  let timer = 0;
  let draw: () => void = () => undefined;
  return {
    show(name: string, cloth: { bg: string; ink: string } | null) {
      const c = canvas.getContext("2d");
      if (!c || !canvas.captureStream) return null;
      draw = () => {
        c.fillStyle = "#0e1626";
        c.fillRect(0, 0, 640, 360);
        c.fillStyle = cloth?.bg ?? "#0d9f74";
        c.beginPath();
        c.arc(320, 150, 84, 0, Math.PI * 2);
        c.fill();
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillStyle = cloth?.ink ?? "#ffffff";
        c.font = "700 64px Archivo, system-ui, sans-serif";
        c.fillText(initials(name), 320, 154);
        c.fillStyle = "#f8fafc";
        c.font = "600 30px Archivo, system-ui, sans-serif";
        c.fillText(name, 320, 290, 580);
      };
      stream ??= canvas.captureStream();
      draw();
      // A still picture sends nothing, and a video with nothing arriving never starts.
      timer ||= window.setInterval(() => draw(), 1000);
      return stream;
    },
    rest() {
      window.clearInterval(timer);
      timer = 0;
    },
  };
}

export function closePip() {
  if (pipWindow && !pipWindow.closed) pipWindow.close();
  if (document.pictureInPictureElement) void document.exitPictureInPicture().catch(() => undefined);
}
