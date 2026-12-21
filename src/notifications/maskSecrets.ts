const SECRETISH =
  /(?:postgres(?:ql)?:\/\/[^\s]+)|(?:mongodb(?:\+srv)?:\/\/[^\s]+)|(?:mysql:\/\/[^\s]+)|(?:(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]+)|(?:AKIA[0-9A-Z]{16})|(?:AIza[0-9A-Za-z_-]{20,})|(?:ghp_[A-Za-z0-9]{20,})|(?:github_pat_[A-Za-z0-9_]{20,})|(?:xox[baprs]-[A-Za-z0-9-]{10,})|(?:eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9._-]{10,}\.[A-Za-z0-9._-]{10,})|(?:Bearer\s+[A-Za-z0-9._\-+/=]{16,})|(?:(?:api[_-]?key|secret|token|password|passwd|pwd)\s*[:=]\s*\S{8,})|(?:\b[A-Fa-f0-9]{32,}\b)|(?:\b[A-Za-z0-9+/]{40,}={0,2}\b)/gi;

/** Hide secret-like tokens in a chat preview so the bell never shows a raw key. */
export function maskSecrets(text: string): string {
  if (!text) return text;
  return text.replace(SECRETISH, "••••");
}
