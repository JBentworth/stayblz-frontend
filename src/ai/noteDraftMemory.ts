/** Unsaved Draft from a note state. In memory only, scoped to the invoice draft key. */
export type NoteDraftMemory = {
  note: string;
  error: string;
  payLink: boolean;
  manualLink?: boolean;
};

const drafts = new Map<string, NoteDraftMemory>();
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function readNoteDraft(key: string): NoteDraftMemory | null {
  if (!key) return null;
  return drafts.get(key) ?? null;
}

export function writeNoteDraft(key: string, next: NoteDraftMemory): void {
  if (!key) return;
  drafts.set(key, next);
  emit();
}

export function clearNoteDraft(key: string | null | undefined): void {
  if (!key) return;
  if (!drafts.delete(key)) return;
  emit();
}

export function subscribeNoteDraft(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
