/** Unsaved Draft from a note state. In memory only, scoped to one workspace. */
export type NoteDraftMemory = {
  note: string;
  error: string;
  payLink: boolean;
  open: boolean;
};

const drafts = new Map<string, NoteDraftMemory>();

export function readNoteDraft(workspaceId: string): NoteDraftMemory | null {
  return drafts.get(workspaceId) ?? null;
}

export function writeNoteDraft(workspaceId: string, next: NoteDraftMemory): void {
  drafts.set(workspaceId, next);
}

export function clearNoteDraft(workspaceId: string): void {
  drafts.delete(workspaceId);
}
