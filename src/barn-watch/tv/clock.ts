export function tvClockParts(now = Date.now(), timeZone = "America/Denver") {
  const date = new Date(now);
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
  const day = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
  return { time, date: day, zone: "MT" };
}

export function dueCountdownLabel(daysUntilDue: number | null, dueDate: string | null): string {
  if (daysUntilDue == null) return dueDate ? "" : "Due date not set";
  if (daysUntilDue === 0) return "Due today";
  if (daysUntilDue === 1) return "1 day to due";
  if (daysUntilDue > 1) return `${daysUntilDue} days to due`;
  if (daysUntilDue === -1) return "1 day past due";
  return `${Math.abs(daysUntilDue)} days past due`;
}

export function formatDueDate(dueDate: string | null): string {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return dueDate ? dueDate : "Due date not set";
  const date = new Date(`${dueDate}T12:00:00Z`);
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(date);
}

export function modeLabel(mode: string): string {
  if (mode === "foaling") return "Foaling";
  if (mode === "security") return "Security";
  if (mode === "vet_alert") return "Vet alert";
  return "Just watch";
}

export function healthChip(camera: { status: string; health?: { stale: boolean; outage: boolean; videoOk: boolean | null } }): string {
  // Match the workspace grid: live means the camera stream is up. A watch-mode
  // camera can have the watchdog off and no monitoring heartbeat and still play.
  if (camera.status === "offline") return "Offline";
  if (camera.status === "test") return "Test feed";
  return "Live";
}
