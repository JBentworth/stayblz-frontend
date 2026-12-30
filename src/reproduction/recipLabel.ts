import type { EmbryoTransfer, Mare, Pregnancy, Reminder } from "./types";

export type RecipIdentity = {
  horseId: string | null;
  label: string;
  badge: string;
};

const TITLE_RECIP = /\[Recip\s+([^\]]+)\]/i;
const NOTE_RECIP = /\bRecip(?:ient)?[:\s]+([A-Za-z0-9#()[\] .-]{1,40})/i;

export function recipBadge(label: string): string {
  const trimmed = label.replace(/\s+/g, " ").trim();
  if (!trimmed) return "";
  return /^recip\b/i.test(trimmed) ? trimmed.replace(/^recip(?:ient)?\s*:?\s*/i, "Recip: ") : `Recip: ${trimmed}`;
}

export function parseRecipLabel(text: string | null | undefined): string | null {
  if (!text) return null;
  const titled = TITLE_RECIP.exec(text);
  if (titled?.[1]) return titled[1].replace(/\s+/g, " ").trim();
  const noted = NOTE_RECIP.exec(text);
  if (noted?.[1]) return noted[1].replace(/\s+/g, " ").trim();
  return null;
}

function mareName(mares: Mare[], horseId: string | null | undefined, names?: Map<string, string>): string {
  if (!horseId) return "";
  return names?.get(horseId) || mares.find((mare) => mare.memberHorseId === horseId)?.horseName || "";
}

function fromHorse(horseId: string, mares: Mare[], names?: Map<string, string>, collar?: string | null): RecipIdentity {
  const name = mareName(mares, horseId, names) || "Recip mare";
  const extra = collar?.trim();
  const label = extra && extra !== name ? `${name} ${extra}` : name;
  return { horseId, label, badge: recipBadge(label) };
}

export function recipForPregnancy(
  pregnancy: Pregnancy,
  options: {
    mares: Mare[];
    recips?: Mare[];
    ets?: EmbryoTransfer[];
    reminders?: Reminder[];
    names?: Map<string, string>;
    collar?: string | null;
  },
): RecipIdentity | null {
  const mares = [...options.mares, ...(options.recips ?? [])];
  const carrying = pregnancy.carryingHorseId;
  const donor = pregnancy.donorHorseId;
  if (donor && carrying && donor !== carrying) {
    return fromHorse(carrying, mares, options.names, options.collar);
  }
  if (pregnancy.donorMareName?.trim() && carrying && (!donor || donor !== carrying)) {
    return fromHorse(carrying, mares, options.names, options.collar);
  }
  const et = pregnancy.embryoTransferId
    ? options.ets?.find((item) => item.id === pregnancy.embryoTransferId)
    : options.ets?.find((item) => item.donorHorseId === (donor || carrying) && item.recipHorseId);
  if (et?.recipHorseId && et.recipHorseId !== (donor || carrying)) {
    return fromHorse(et.recipHorseId, mares, options.names, options.collar);
  }
  const fromNotes = parseRecipLabel(pregnancy.notes);
  if (fromNotes) {
    const matched = mares.find((mare) => mare.horseName === fromNotes || mare.memberHorseId === fromNotes);
    return matched
      ? fromHorse(matched.memberHorseId, mares, options.names, options.collar || fromNotes)
      : { horseId: null, label: fromNotes, badge: recipBadge(fromNotes) };
  }
  const related = (options.reminders ?? []).filter(
    (item) => item.pregnancyId === pregnancy.id || item.memberHorseId === carrying || item.memberHorseId === donor,
  );
  for (const reminder of related) {
    const parsed = parseRecipLabel(reminder.title) || parseRecipLabel(reminder.notes);
    if (parsed) {
      const matched = mares.find((mare) => mare.horseName === parsed);
      return matched
        ? fromHorse(matched.memberHorseId, mares, options.names, options.collar || parsed)
        : { horseId: null, label: parsed, badge: recipBadge(parsed) };
    }
  }
  if (options.collar?.trim()) {
    return { horseId: null, label: options.collar.trim(), badge: recipBadge(options.collar) };
  }
  return null;
}

export function recipForReminder(
  reminder: Reminder,
  options: {
    mares: Mare[];
    recips?: Mare[];
    pregnancies?: Pregnancy[];
    ets?: EmbryoTransfer[];
    names?: Map<string, string>;
    collar?: string | null;
  },
): RecipIdentity | null {
  const parsed = parseRecipLabel(reminder.title) || parseRecipLabel(reminder.notes);
  if (parsed) {
    const mares = [...options.mares, ...(options.recips ?? [])];
    const matched = mares.find((mare) => mare.horseName === parsed);
    return matched
      ? fromHorse(matched.memberHorseId, mares, options.names, options.collar || parsed)
      : { horseId: null, label: parsed, badge: recipBadge(parsed) };
  }
  const pregnancy = reminder.pregnancyId
    ? options.pregnancies?.find((item) => item.id === reminder.pregnancyId)
    : options.pregnancies?.find((item) => item.carryingHorseId === reminder.memberHorseId || item.donorHorseId === reminder.memberHorseId);
  if (pregnancy) {
    return recipForPregnancy(pregnancy, {
      mares: options.mares,
      recips: options.recips,
      ets: options.ets,
      reminders: [reminder],
      names: options.names,
      collar: options.collar,
    });
  }
  return options.collar?.trim() ? { horseId: null, label: options.collar.trim(), badge: recipBadge(options.collar) } : null;
}

export function displayMareId(pregnancy: Pregnancy): string {
  return pregnancy.donorHorseId || pregnancy.carryingHorseId;
}
