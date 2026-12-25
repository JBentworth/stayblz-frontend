/** Live Camera Vision helpers. Tracks always stop when the sheet leaves Live mode. */

export type CameraFacing = "environment" | "user";

export function cameraSupported(): boolean {
  return typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
}

export async function startCamera(facing: CameraFacing): Promise<MediaStream> {
  if (!cameraSupported()) throw new Error("This browser can't open the camera.");
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: { ideal: facing },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
  });
}

export function stopCamera(stream: MediaStream | null | undefined) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      /* The browser already ended this track. */
    }
  }
}

export function cameraErrorMessage(caught: unknown): string {
  const name = caught instanceof DOMException ? caught.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Camera access is needed for Live Camera. You can still type, attach a photo, or use voice.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "No camera is available on this device.";
  }
  if (caught instanceof Error && caught.message.trim()) return caught.message;
  return "The camera couldn't start. You can still type or attach a photo.";
}
