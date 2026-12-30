import { fmtDay, fmtTime, zoneParts } from "../appTime";
import { gestationProgress } from "./format";
import type { Check, Media, Pregnancy, Share, ShareCompose, ShareRecipient, ShareSection } from "./types";

const SECTION_LABEL: Record<string, string> = {
  foaling_countdown: "Foaling countdown",
  mare_checks: "Mare checks",
  ultrasounds: "Ultrasounds",
  vet_visits: "Vet visits",
  farrier_visits: "Farrier visits",
  care_log: "Care log",
  photos: "Photos",
  notes: "Notes",
  race_results: "Race results",
};

export function sectionLabel(id: string, fallback?: string) {
  return fallback || SECTION_LABEL[id] || id.replace(/_/g, " ");
}

export function firstName(name: string) {
  const trimmed = name.trim();
  if (!trimmed) return "Owner";
  return trimmed.split(/\s+/)[0] ?? trimmed;
}

export function sourceLabel(source: string | undefined, ownershipPercent?: number | null) {
  const base =
    source === "owner" ? "Owner" : source === "co_owner" ? "Co-owner" : source === "billed_client" ? "Billed client" : source === "manual" ? "Added" : "";
  if (ownershipPercent != null && Number.isFinite(ownershipPercent)) {
    return base ? `${base} · ${ownershipPercent}%` : `${ownershipPercent}%`;
  }
  return base;
}

export function readStamp(row: Record<string, unknown>, camel: string, snake: string) {
  const value = row[camel] ?? row[snake];
  return typeof value === "string" && value ? value : null;
}

export function readCount(row: Record<string, unknown>, camel: string, snake: string) {
  const value = row[camel] ?? row[snake];
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function normalizeRecipient(raw: unknown, index = 0): ShareRecipient | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const name = String(row.name ?? row.recipientName ?? "").trim();
  const email = String(row.email ?? row.recipientEmail ?? "").trim();
  const phone = String(row.phone ?? row.recipientPhone ?? "").trim();
  if (!name && !email && !phone) return null;
  const ownership = row.ownershipPercent ?? row.ownership_percent ?? row.sharePercent;
  const ownershipPercent = ownership == null || ownership === "" ? null : Number(ownership);
  return {
    id: String(row.id ?? `recipient-${index}`),
    name: name || email || phone,
    email,
    phone,
    source: typeof row.source === "string" ? row.source : undefined,
    ownershipPercent: ownershipPercent != null && Number.isFinite(ownershipPercent) ? ownershipPercent : null,
    sendEmail: row.sendEmail !== false && row.send_email !== false,
    sendSms: row.sendSms === true || row.send_sms === true,
    deliveryStatus: String(row.deliveryStatus ?? row.delivery_status ?? row.status ?? ""),
    emailStatus: typeof row.emailStatus === "string" ? row.emailStatus : typeof row.email_status === "string" ? row.email_status : undefined,
    smsStatus: typeof row.smsStatus === "string" ? row.smsStatus : typeof row.sms_status === "string" ? row.sms_status : undefined,
    firstViewedAt: readStamp(row, "firstViewedAt", "first_viewed_at"),
    lastViewedAt: readStamp(row, "lastViewedAt", "last_viewed_at"),
    viewCount: readCount(row, "viewCount", "view_count"),
    lastRemindedAt: readStamp(row, "lastRemindedAt", "last_reminded_at"),
    sentAt: readStamp(row, "sentAt", "sent_at"),
  };
}

export function normalizeShare(raw: Share): Share {
  const row = raw as Share & Record<string, unknown>;
  const recipients = Array.isArray(row.recipients)
    ? row.recipients.map((item, index) => normalizeRecipient(item, index)).filter((item): item is ShareRecipient => !!item)
    : raw.recipientName || raw.recipientEmail || raw.recipientPhone
      ? [
          normalizeRecipient(
            {
              id: `${raw.id}-recipient`,
              name: raw.recipientName,
              email: raw.recipientEmail,
              phone: raw.recipientPhone,
              firstViewedAt: row.firstViewedAt ?? row.first_viewed_at,
              lastViewedAt: row.lastViewedAt ?? row.last_viewed_at,
              viewCount: raw.viewCount,
            },
            0,
          ),
        ].filter((item): item is ShareRecipient => !!item)
      : [];
  return { ...raw, recipients };
}

export function autoSummary(horseName: string, pregnancy: Pregnancy | null, now = Date.now()) {
  if (!pregnancy?.conceptionDate) return `${horseName} update`;
  const expected = pregnancy.expectedFoalingDate || "";
  const progress = gestationProgress(pregnancy.conceptionDate, expected || pregnancy.conceptionDate, now);
  const total = expected
    ? Math.max(1, Math.round((Date.parse(`${expected}T12:00:00Z`) - Date.parse(`${pregnancy.conceptionDate}T12:00:00Z`)) / 86_400_000))
    : 340;
  const stallion = pregnancy.stallionName?.trim();
  const watch = pregnancy.foalWatchStartDate ? fmtDay(pregnancy.foalWatchStartDate, { month: "short", day: "numeric" }) : "";
  const parts = [`Day ${progress.days} of ${total}`];
  if (stallion) parts.push(`in foal to ${stallion}`);
  if (watch) parts.push(`foal watch starts ${watch}`);
  return parts.join(", ");
}

export function localCompose(input: {
  horseName: string;
  clientName?: string;
  pregnancy: Pregnancy | null;
  checks: Check[];
  media: Media[];
}): ShareCompose {
  const sections: ShareSection[] = [];
  if (input.pregnancy) {
    sections.push({ id: "foaling_countdown", label: SECTION_LABEL.foaling_countdown, available: true, selected: true });
  }
  if (input.checks.length) {
    sections.push({
      id: "mare_checks",
      label: SECTION_LABEL.mare_checks,
      available: true,
      selected: true,
      items: input.checks.map((check) => ({ id: check.id, label: check.checkType })),
    });
  }
  if (input.media.length) {
    sections.push({
      id: "ultrasounds",
      label: SECTION_LABEL.ultrasounds,
      available: true,
      selected: true,
      items: input.media.map((item) => ({ id: item.id, label: item.fileName || "Ultrasound" })),
    });
  }
  const recipients: ShareRecipient[] = input.clientName
    ? [{ id: "client", name: input.clientName, email: "", phone: "", source: "billed_client", sendEmail: true, sendSms: false }]
    : [];
  return {
    summary: autoSummary(input.horseName, input.pregnancy),
    autoUpdateOwners: false,
    recipients,
    sections,
  };
}

export function seenLine(recipient: ShareRecipient) {
  if (!recipient.firstViewedAt) return "Not opened yet";
  return `Seen by ${firstName(recipient.name)} · ${fmtTime(recipient.firstViewedAt)}`;
}

export function sameUtahDay(a: string, b: number | string = Date.now()) {
  const left = zoneParts(a);
  const right = zoneParts(b);
  return left.year === right.year && left.month === right.month && left.day === right.day;
}

export function canRemind(recipient: ShareRecipient, shareSentAt: string | null, now = Date.now()) {
  if (recipient.firstViewedAt) return false;
  const sent = recipient.sentAt || shareSentAt;
  if (!sent) return false;
  const sentMs = Date.parse(sent);
  if (!Number.isFinite(sentMs) || now - sentMs < 24 * 60 * 60 * 1000) return false;
  return true;
}

export function remindedToday(recipient: ShareRecipient, now = Date.now()) {
  return !!recipient.lastRemindedAt && sameUtahDay(recipient.lastRemindedAt, now);
}

export function deliveryLabel(recipient: ShareRecipient) {
  const status = (recipient.deliveryStatus || recipient.emailStatus || recipient.smsStatus || "").toLowerCase();
  if (status === "failed" || status === "error") return "Failed";
  if (status === "pending" || status === "queued") return "Pending";
  if (status === "sent" || status === "delivered") return "Sent";
  if (recipient.email || recipient.phone) return "Sent";
  return "Link only";
}
