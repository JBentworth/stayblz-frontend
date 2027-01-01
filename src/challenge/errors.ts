/** Challenge mock and parser errors that stay usable outside Vite (`import.meta.env`). */
export class ChallengeApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, message: string, code = "") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function challengeErrorCode(reason: unknown): string {
  if (!reason || typeof reason !== "object") return "";
  const code = (reason as { code?: unknown }).code;
  return typeof code === "string" ? code : "";
}

export function challengeErrorStatus(reason: unknown): number {
  if (!reason || typeof reason !== "object") return 0;
  const status = (reason as { status?: unknown }).status;
  return typeof status === "number" ? status : 0;
}
