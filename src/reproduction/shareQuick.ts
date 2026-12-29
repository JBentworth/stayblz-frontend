import type { BarnClient } from "./service";

export const MANUAL_SHARE_CLIENT = "__manual__";

export type ShareChannel = "sms" | "email" | "link";

export function contactText(value: string | null | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

export function defaultShareChannel(phone: string, email: string): ShareChannel {
  if (contactText(phone)) return "sms";
  if (contactText(email)) return "email";
  return "link";
}

export function mergeShareClients(primary: BarnClient[], secondary: BarnClient[]): BarnClient[] {
  if (!primary.length) return secondary;
  if (!secondary.length) return primary;
  const extra = new Map(secondary.map((client) => [client.id, client]));
  return primary.map((client) => {
    const other = extra.get(client.id);
    if (!other) return client;
    return {
      ...client,
      email: contactText(client.email) || contactText(other.email),
      phone: contactText(client.phone) || contactText(other.phone),
    };
  });
}

export function preselectShareClient(
  clients: BarnClient[],
  billingClientId?: string | null,
  clientName?: string | null,
): BarnClient | null {
  const id = contactText(billingClientId);
  if (id) {
    const byId = clients.find((client) => client.id === id);
    if (byId) return byId;
  }
  const name = contactText(clientName).toLowerCase();
  if (!name) return null;
  return clients.find((client) => client.name.trim().toLowerCase() === name) ?? null;
}

export function shareSendBlock(channel: ShareChannel, phone: string, email: string): string {
  if (channel === "sms" && !contactText(phone)) return "Add a phone number before sending a text.";
  if (channel === "email" && !contactText(email)) return "Add an email address before sending an email.";
  return "";
}

export function shareConfirmation(input: {
  name: string;
  phone: string;
  email: string;
  sendSms: boolean;
  sendEmail: boolean;
  smsSent: boolean;
  emailSent: boolean;
}): string {
  const who = contactText(input.name) || "the client";
  if (input.sendSms && input.smsSent) {
    const phone = contactText(input.phone);
    return phone ? `Text sent to ${who} at ${phone}.` : `Text sent to ${who}.`;
  }
  if (input.sendEmail && input.emailSent) {
    const email = contactText(input.email);
    return email ? `Email sent to ${who} at ${email}.` : `Email sent to ${who}.`;
  }
  if (input.sendSms && !input.smsSent) return `The update is ready, but the text to ${who} was not sent.`;
  if (input.sendEmail && !input.emailSent) return `The update is ready, but the email to ${who} was not sent.`;
  return "Update saved. Copy the client link to share it.";
}
