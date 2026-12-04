import { meetingLink, PADDOCK_NAME } from "./brand";
import type { Repeat } from "./repeat";

/** A calendar file (.ics) any calendar app can import: made in the browser, nothing is sent anywhere. */
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const escape = (text: string) => text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const pad = (n: number) => String(n).padStart(2, "0");

/** "20261027T090000" in the host's zone (repeating events follow that zone's clock changes). */
function localStamp(at: Date, zone: string) {
  const parts: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at))
    parts[p.type] = p.value;
  return `${parts.year}${parts.month}${parts.day}T${pad(Number(parts.hour) % 24)}${parts.minute}${parts.second}`;
}

/** The repeat rule in calendar words. Month ends match Stayblz: the 31st becomes the month's last day. */
export function rrule(repeat: Repeat, dayOfMonth: number, until: string | null) {
  const rule =
    repeat === "daily"
      ? "FREQ=DAILY"
      : repeat === "weekdays"
        ? "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"
        : repeat === "weekly"
          ? "FREQ=WEEKLY"
          : repeat === "biweekly"
            ? "FREQ=WEEKLY;INTERVAL=2"
            : dayOfMonth > 28
              ? `FREQ=MONTHLY;BYMONTHDAY=${Array.from({ length: dayOfMonth - 27 }, (_, i) => 28 + i).join(",")};BYSETPOS=-1`
              : "FREQ=MONTHLY";
  return `RRULE:${rule}${until ? `;UNTIL=${stamp(new Date(until))}` : ""}`;
}

export function downloadIcs(meeting: {
  code: string;
  title: string;
  scheduledFor: string;
  durationMinutes: number;
  hostName: string;
  repeat?: Repeat | null;
  repeatUntil?: string | null;
  timeZone?: string | null;
  firstStart?: string | null;
}) {
  const repeating = !!meeting.repeat;
  const start = new Date(repeating ? (meeting.firstStart ?? meeting.scheduledFor) : meeting.scheduledFor);
  const end = new Date(start.getTime() + meeting.durationMinutes * 60_000);
  const zone = repeating && meeting.timeZone ? meeting.timeZone : null;
  let dayOfMonth = start.getUTCDate();
  if (zone) dayOfMonth = Number(localStamp(start, zone).slice(6, 8));
  const link = meetingLink(meeting.code);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Stayblz//Paddock//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${meeting.code}-${start.getTime()}@stayblz-app.com`,
    `DTSTAMP:${stamp(new Date())}`,
    zone ? `DTSTART;TZID=${zone}:${localStamp(start, zone)}` : `DTSTART:${stamp(start)}`,
    zone ? `DTEND;TZID=${zone}:${localStamp(end, zone)}` : `DTEND:${stamp(end)}`,
    ...(meeting.repeat ? [rrule(meeting.repeat, dayOfMonth, meeting.repeatUntil ?? null)] : []),
    `SUMMARY:${escape(meeting.title)}`,
    `DESCRIPTION:${escape(`${PADDOCK_NAME} video meeting hosted by ${meeting.hostName}.\nJoin: ${link}\nMeeting code: ${meeting.code}`)}`,
    `LOCATION:${escape(link)}`,
    `URL:${link}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  const blob = new Blob([lines.join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${meeting.title.replace(/[^\w\s-]/g, "").trim().slice(0, 60) || "paddock-meeting"}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
