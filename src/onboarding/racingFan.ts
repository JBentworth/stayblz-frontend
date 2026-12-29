import { api, ApiError } from "../api";

export const RACING_FAN = "racing_fan";

export type OnboardingPersona = {
  id: string;
  label: string;
  racingRole: string;
  ownsHorses: boolean;
  needsBarn: boolean;
  needsHorseSetup: boolean;
  summary: string;
};

export type StoredPersona = {
  persona: string | null;
  racingRole: string;
  schemaPending: boolean;
  ownsHorses: boolean | null;
  needsBarn: boolean | null;
  needsHorseSetup: boolean | null;
};

export const RACING_FAN_SUMMARY = "Follow racing and results. No barn and no horse setup.";

export const FALLBACK_PERSONAS: OnboardingPersona[] = [
  {
    id: "racing_fan",
    label: "Racing Fan",
    racingRole: "racing_fan",
    ownsHorses: false,
    needsBarn: false,
    needsHorseSetup: false,
    summary: RACING_FAN_SUMMARY,
  },
  {
    id: "owner",
    label: "Owner",
    racingRole: "owner",
    ownsHorses: true,
    needsBarn: false,
    needsHorseSetup: true,
    summary: "Keep your own horses and racing notes.",
  },
  {
    id: "trainer",
    label: "Trainer",
    racingRole: "trainer",
    ownsHorses: false,
    needsBarn: true,
    needsHorseSetup: true,
    summary: "Barn and horse setup for a training operation.",
  },
  {
    id: "breeder",
    label: "Breeder",
    racingRole: "breeder",
    ownsHorses: true,
    needsBarn: false,
    needsHorseSetup: true,
    summary: "Breeding stock and foal notes.",
  },
  {
    id: "other",
    label: "Other",
    racingRole: "other",
    ownsHorses: false,
    needsBarn: false,
    needsHorseSetup: false,
    summary: "A racing role that is not listed above.",
  },
];

function rec(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function isRacingFanRole(role: unknown): boolean {
  return text(role) === RACING_FAN;
}

export function parsePersonas(body: unknown): OnboardingPersona[] {
  const root = rec(body);
  const list = Array.isArray(root?.personas) ? root!.personas : [];
  const parsed = list
    .map((item) => {
      const row = rec(item);
      if (!row) return null;
      const id = text(row.id);
      if (!id) return null;
      return {
        id,
        label: text(row.label) || id,
        racingRole: text(row.racingRole) || id,
        ownsHorses: row.ownsHorses === true,
        needsBarn: row.needsBarn === true,
        needsHorseSetup: row.needsHorseSetup === true,
        summary: row.id === RACING_FAN ? RACING_FAN_SUMMARY : text(row.summary),
      };
    })
    .filter((row): row is OnboardingPersona => !!row);
  const fan = parsed.find((row) => row.id === RACING_FAN);
  const rest = parsed.filter((row) => row.id !== RACING_FAN);
  return fan ? [fan, ...rest] : parsed;
}

/** Racing Fan is offered only when the live API lists it and can store the choice. */
export function racingFanListed(personas: OnboardingPersona[]): boolean {
  return personas.some((row) => row.id === RACING_FAN);
}

export function parseStoredPersona(body: unknown): StoredPersona {
  const row = rec(body) ?? {};
  return {
    persona: text(row.persona) || null,
    racingRole: text(row.racingRole),
    schemaPending: row.schemaPending === true,
    ownsHorses: row.ownsHorses === true ? true : row.ownsHorses === false ? false : null,
    needsBarn: row.needsBarn === true ? true : row.needsBarn === false ? false : null,
    needsHorseSetup: row.needsHorseSetup === true ? true : row.needsHorseSetup === false ? false : null,
  };
}

export function personaSchemaPending(error: unknown): boolean {
  return error instanceof ApiError && (error.code === "schema_pending" || error.details.code === "schema_pending");
}

export async function loadPersonas(signal?: AbortSignal): Promise<OnboardingPersona[]> {
  try {
    return parsePersonas(await api.get<unknown>("/api/onboarding/personas", { signal }));
  } catch {
    return [];
  }
}

/** True only when GET personas lists Racing Fan and GET persona is not schema_pending. */
export async function racingFanStoreReady(signal?: AbortSignal): Promise<boolean> {
  try {
    const [personas, stored] = await Promise.all([loadPersonas(signal), loadStoredPersona(signal)]);
    if (!racingFanListed(personas)) return false;
    if (!stored || stored.schemaPending) return false;
    return true;
  } catch {
    return false;
  }
}

export async function loadStoredPersona(signal?: AbortSignal): Promise<StoredPersona | null> {
  try {
    return parseStoredPersona(await api.get<unknown>("/api/onboarding/persona", { signal }));
  } catch {
    return null;
  }
}

export async function savePersona(persona: string): Promise<StoredPersona> {
  return parseStoredPersona(await api.put<unknown>("/api/onboarding/persona", { persona }));
}
