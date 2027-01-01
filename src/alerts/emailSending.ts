/** Email alerts stay off until the API says sending is configured. */
export function emailSendingConfigured(...sources: Array<Record<string, unknown> | null | undefined>): boolean {
  for (const source of sources) {
    if (!source) continue;
    for (const key of ["emailConfigured", "email_configured", "emailSending", "email_sending", "mailConfigured", "mail_configured"]) {
      if (source[key] === true) return true;
    }
  }
  return false;
}

export const EMAIL_UNCONFIGURED_NOTE = "Email sending isn't configured yet. We'll save your choice for when email alerts start.";
