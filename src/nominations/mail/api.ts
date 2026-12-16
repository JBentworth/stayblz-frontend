import { api } from "../../api";

export type MailQuote = {
  available: boolean;
  reason?: string;
  nominationAmount: number | null;
  fee: number;
  total: number | null;
  payee: string | null;
  mailTo: { name: string; address: string } | null;
  estDelivery: string | null;
  mailing?: { id: string; status: string } | null;
};

export type MailStart = {
  mailingId: string;
  checkoutUrl?: string;
  clientSecret?: string;
};

export type MailTimelineStep = { label: string; at: string | null };

export type MailStatusBody = {
  status: string;
  tracking: string | null;
  timeline: MailTimelineStep[];
};

export function mailQuote(horseId: string, raceId: string) {
  const query = new URLSearchParams({ horseId, raceId });
  return api.get<MailQuote>(`/api/nominations/mail/quote?${query}`);
}

export function startMail(horseId: string, raceId: string) {
  return api.post<MailStart>("/api/nominations/mail", { horseId, raceId });
}

export function mailStatus(mailingId: string) {
  return api.get<MailStatusBody>(`/api/nominations/mail/${encodeURIComponent(mailingId)}`);
}

export function money(amount: number | null) {
  if (amount == null) return "";
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function mailedStatus(status: string | null | undefined) {
  return status === "mailed" || status === "in_transit" || status === "delivered";
}
