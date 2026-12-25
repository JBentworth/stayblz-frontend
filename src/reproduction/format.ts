import { fmtDateTime, fmtDay } from "../appTime";

export function tankLabel(name: string | null | undefined) {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return "Tank —";
  return /^tank\b/i.test(trimmed) ? trimmed : `Tank ${trimmed}`;
}

export function moneyCents(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

export function showDay(value: string | null | undefined) {
  return value ? fmtDay(value) : "—";
}

export function showWhen(value: string | null | undefined) {
  return value ? fmtDateTime(value) : "—";
}

export function numOrNull(value: string): number | null {
  if (!value.trim()) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function intOrNull(value: string): number | null {
  const n = numOrNull(value);
  return n == null ? null : Math.round(n);
}

export function boolSelect(value: boolean | null): string {
  if (value === true) return "yes";
  if (value === false) return "no";
  return "";
}

export function parseBool(value: string): boolean | null {
  if (value === "yes") return true;
  if (value === "no") return false;
  return null;
}

export function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalInput(value: string): string | null {
  if (!value.trim()) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

export function todayDay() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function gestationProgress(conceptionDate: string, expectedFoalingDate: string, now = Date.now()) {
  const start = Date.parse(`${conceptionDate}T12:00:00Z`);
  const end = Date.parse(`${expectedFoalingDate}T12:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    const days = Number.isFinite(start) ? Math.max(0, Math.floor((now - start) / 86_400_000)) : 0;
    return { days, pct: Math.min(100, Math.round((days / 340) * 100)) };
  }
  const days = Math.max(0, Math.floor((now - start) / 86_400_000));
  const pct = Math.min(100, Math.max(0, Math.round(((now - start) / (end - start)) * 100)));
  return { days, pct };
}

export function isMareSex(sex: string) {
  const key = sex.trim().toLowerCase();
  return key === "mare" || key === "filly" || key === "female";
}

export async function fileToBase64(file: Blob): Promise<{ imageBase64: string; mimeType: string }> {
  const mimeType = file.type || "image/jpeg";
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return { imageBase64: btoa(binary), mimeType };
}

export function shareUrl(path: string) {
  if (path.startsWith("http")) return path;
  return `${window.location.origin}${path.startsWith("/") ? path : `/${path}`}`;
}
