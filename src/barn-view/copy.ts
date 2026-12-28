import type { AccessLevel, AccessRole, CameraFilter, WatchMode } from "./types";

export const WATCH_MODES: { id: WatchMode; label: string; blurb: string }[] = [
  { id: "foaling", label: "Foaling Watch", blurb: "Stayblz watches for a mare lying down, rolling, or showing signs she is foaling." },
  { id: "sick_colic", label: "Sick / Colic Watch", blurb: "Stayblz watches for a horse that is restless, rolling, or not standing quietly." },
  { id: "stall_safety", label: "Stall Safety", blurb: "Stayblz watches for a horse that is stuck, down, or in trouble in the stall." },
  { id: "training", label: "Training / Paddock", blurb: "Stayblz watches the paddock, walker, or training area so you can see work and turnout." },
  { id: "custom", label: "Custom", blurb: "Tell Stayblz in your own words what to watch for in this stall." },
  { id: "off", label: "Off", blurb: "Live view stays on. Stayblz will not send AI Watch alerts." },
];

export const WATCH_DISCLAIMER =
  "AI Watch assists monitoring and does not replace physical checks or a foaling attendant.";

export const SAMPLE_CHOICES = [
  { seconds: 15, label: "Every 15 seconds" },
  { seconds: 45, label: "Every 45 seconds" },
  { seconds: 60, label: "Every 60 seconds" },
] as const;

export const FILTER_CHIPS: { id: CameraFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "cable", label: "Plugs into barn internet cable (Most reliable)" },
  { id: "wifi", label: "Connects to barn Wi-Fi" },
  { id: "no_wifi", label: "For barns with no Wi-Fi (uses cell signal)" },
];

export const ACCESS_ROLES: { id: AccessRole; label: string }[] = [
  { id: "co_owner", label: "Co-owner" },
  { id: "trainer", label: "Trainer" },
  { id: "vet", label: "Vet" },
  { id: "foaling_manager", label: "Foaling staff" },
];

export const ACCESS_LEVELS: { id: AccessLevel; label: string }[] = [
  { id: "view", label: "Can watch live" },
  { id: "alert", label: "Can watch and get alerts" },
];

export const CAMERA_MODELS = [
  { id: "reolink-rlc-520a", brand: "Reolink", model: "RLC-520A", label: "Reolink stall camera (cable)" },
  { id: "reolink-rlc-810a", brand: "Reolink", model: "RLC-810A", label: "Reolink 4K stall camera (cable)" },
  { id: "reolink-e1-zoom", brand: "Reolink", model: "E1 Zoom", label: "Reolink Wi-Fi stall camera" },
  { id: "reolink-e1-pro", brand: "Reolink", model: "E1 Pro", label: "Reolink Wi-Fi camera" },
  { id: "tapo-c210", brand: "Tapo", model: "C210", label: "Tapo indoor stall camera" },
  { id: "reolink-e1-outdoor-se", brand: "Reolink", model: "E1 Outdoor SE", label: "Reolink pan-and-tilt cable camera" },
  { id: "reolink-duo-floodlight", brand: "Reolink", model: "Duo Floodlight", label: "Reolink wide aisle camera" },
] as const;

export function watchModeLabel(mode: string | null | undefined) {
  if (mode === "training_paddock") return "Training / Paddock";
  return WATCH_MODES.find((item) => item.id === mode)?.label ?? (mode && mode !== "off" ? "Custom" : "Off");
}

export function watchModeBlurb(mode: string | null | undefined) {
  return WATCH_MODES.find((item) => item.id === mode)?.blurb ?? WATCH_MODES[5].blurb;
}

export function accessRoleLabel(role: string | null | undefined) {
  if (role === "foaling_staff") return "Foaling staff";
  return ACCESS_ROLES.find((item) => item.id === role)?.label ?? "Barn helper";
}

export function grantDisplayName(name: string, email: string) {
  const cleanName = name.trim();
  const cleanEmail = email.trim();
  if (cleanName && cleanEmail && cleanName.toLowerCase() !== cleanEmail.toLowerCase()) return `${cleanName} · ${cleanEmail}`;
  return cleanName || cleanEmail || "Barn helper";
}

export function statusLabel(status: string | null | undefined, live?: boolean, snapshotOnly?: boolean) {
  if (status === "alerting") return "Needs a look";
  if (status === "offline") return "Offline";
  if (snapshotOnly || status === "snapshot" || live === false) return "Latest photo";
  return "Live";
}

export function statusTone(status: string | null | undefined, live?: boolean): "ok" | "warn" | "alert" {
  if (status === "alerting") return "alert";
  if (status === "offline") return "warn";
  if (status === "snapshot" || live === false) return "warn";
  return "ok";
}

export function barnViewPath(workspace = false) {
  return workspace ? "/workspace/barn-view" : "/barn-view";
}

export function cameraDetailPath(cameraId: string, workspace = false) {
  return `${barnViewPath(workspace)}/cameras/${encodeURIComponent(cameraId)}`;
}

export function sparePhonePath(cameraId: string, uploadToken?: string | null) {
  const path = `/barn-view/spare/${encodeURIComponent(cameraId)}`;
  return uploadToken ? `${path}?t=${encodeURIComponent(uploadToken)}` : path;
}

export function clampSampleSeconds(value: number) {
  if (value === 15 || value === 45 || value === 60) return value;
  if (!Number.isFinite(value)) return 45;
  if (value <= 20) return 15;
  if (value <= 50) return 45;
  return 60;
}

export function normalizePairingCode(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}
