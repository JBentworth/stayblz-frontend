import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import {
  lookupBody,
  parsePublicProfile,
  planLookupWrites,
  type PublicLookupQuery,
  type PublicProfile,
} from "./publicProfile";

export const QUIET_LOOKUP_NOTE = "No public records found yet — you can fill in the details below.";
export const LOOKUP_RETRY_NOTE = "Public records lookup could not finish. Try again.";

function lookupTransient(body: unknown): boolean {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  const root = body as Record<string, unknown>;
  if (root.transient === true || root.retryable === true) return true;
  const code = typeof root.code === "string" ? root.code.toLowerCase() : "";
  if (code.includes("transient") || code.includes("timeout") || code.includes("unavailable")) return true;
  const status = typeof root.status === "string" ? root.status.toLowerCase() : typeof root.lookupStatus === "string" ? root.lookupStatus.toLowerCase() : "";
  if (status === "transient" || status === "unavailable" || status === "timeout") return true;
  const note = typeof root.note === "string" ? root.note : typeof root.liveWebNote === "string" ? root.liveWebNote : "";
  return /could not finish/i.test(note);
}

export type LookupSlot = {
  id: string;
  label: string;
  blank: () => boolean;
  read: () => string;
  write: (value: string) => void;
  pick: (profile: PublicProfile) => string;
  show?: (value: string) => string;
};

export type LookupFill = { id: string; label: string; value: string };

export type LookupFound = {
  nameKey: string;
  profile: PublicProfile;
  filled: LookupFill[];
};

function normalize(name: string) {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Looks up a horse name while someone is adding it.
 * Auto-runs after a short pause once the name has 3 characters, and again on blur.
 * Writes only blank fields, or fields this lookup filled and the person has not edited.
 */
export function usePublicHorseLookup({
  enabled,
  auto = true,
  name,
  hints,
  slots,
}: {
  enabled: boolean;
  /** When false, typing or blurring the name does not start a lookup. */
  auto?: boolean;
  name: string;
  hints: () => Omit<PublicLookupQuery, "name">;
  slots: LookupSlot[];
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [found, setFound] = useState<LookupFound | null>(null);
  const slotsRef = useRef(slots);
  const hintsRef = useRef(hints);
  const nameRef = useRef(name);
  const abortRef = useRef<AbortController | null>(null);
  const completed = useRef("");
  const inFlight = useRef("");
  const quietDismissed = useRef("");
  const owned = useRef<Record<string, string>>({});
  const baseline = useRef<Record<string, string>>({});
  slotsRef.current = slots;
  hintsRef.current = hints;
  nameRef.current = name;

  async function run(rawName: string, force: boolean) {
    const trimmed = rawName.trim();
    const key = normalize(trimmed);
    if (trimmed.length < 3) return;
    if (!force && (completed.current === key || inFlight.current === key)) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    inFlight.current = key;
    setBusy(true);
    setNote("");
    try {
      const raw = await api.post<unknown>("/api/horses/lookup-public", lookupBody({ name: trimmed, ...hintsRef.current() }), { signal: controller.signal });
      const profile = parsePublicProfile(raw);
      if (controller.signal.aborted) return;
      if (!profile.matched && lookupTransient(raw)) {
        setFound(null);
        setNote(quietDismissed.current === key ? "" : LOOKUP_RETRY_NOTE);
        return;
      }
      completed.current = key;
      if (!profile.matched) {
        setFound(null);
        setNote(quietDismissed.current === key ? "" : QUIET_LOOKUP_NOTE);
        return;
      }
      const currentSlots = slotsRef.current;
      for (const slot of currentSlots) {
        const written = owned.current[slot.id];
        if (written != null && slot.read() !== written) delete owned.current[slot.id];
      }
      const writes = planLookupWrites(
        currentSlots.map((slot) => ({
          id: slot.id,
          label: slot.label,
          current: slot.read(),
          blank: slot.blank(),
          next: slot.pick(profile),
          owned: owned.current[slot.id] ?? null,
        })),
      );
      for (const write of writes) {
        const slot = currentSlots.find((row) => row.id === write.id);
        if (!slot) continue;
        if (baseline.current[slot.id] == null) baseline.current[slot.id] = write.previous;
        slot.write(write.value);
        owned.current[slot.id] = write.value;
      }
      const filled: LookupFill[] = [];
      for (const slot of currentSlots) {
        const next = slot.pick(profile).trim();
        if (!next || owned.current[slot.id] !== next) continue;
        filled.push({ id: slot.id, label: slot.label, value: slot.show ? slot.show(next) : next });
      }
      setFound({ nameKey: key, profile, filled });
      setNote("");
    } catch {
      if (controller.signal.aborted) return;
      setFound(null);
      setNote(quietDismissed.current === key ? "" : LOOKUP_RETRY_NOTE);
    } finally {
      if (inFlight.current === key) inFlight.current = "";
      if (abortRef.current === controller) setBusy(false);
    }
  }

  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => {
    if (!enabled) return;
    const trimmed = name.trim();
    setNote("");
    if (quietDismissed.current && quietDismissed.current !== normalize(trimmed)) quietDismissed.current = "";
    if (trimmed.length < 3) {
      setFound(null);
      return;
    }
    if (!auto) return;
    const timer = window.setTimeout(() => void runRef.current(trimmed, false), 450);
    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [auto, enabled, name]);

  function undo() {
    const currentSlots = slotsRef.current;
    for (const slot of currentSlots) {
      const written = owned.current[slot.id];
      if (written == null || slot.read() !== written) continue;
      slot.write(baseline.current[slot.id] ?? "");
    }
    owned.current = {};
    baseline.current = {};
    setFound(null);
  }

  const visible = found && found.nameKey === normalize(name) ? found : null;
  const visibleNote = note && normalize(name).length >= 3 ? note : "";

  return {
    busy,
    note: visible ? "" : visibleNote,
    found: visible,
    run: (force = false) => runRef.current(nameRef.current, force),
    onBlur: () => {
      if (!auto) return;
      void runRef.current(nameRef.current, false);
    },
    undo,
    dismissQuietNote: () => {
      quietDismissed.current = normalize(nameRef.current);
      setNote("");
    },
  };
}
