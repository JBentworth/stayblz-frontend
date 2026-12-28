/** Owner Reply-To / CC address for AQHA email, when the wizard or account already has one. */
export function ownerReplyEmail(input: {
  answers?: Record<string, string>;
  accountEmail?: string | null;
}) {
  const answers = input.answers ?? {};
  for (const [label, value] of Object.entries(answers)) {
    if (!/email/i.test(label)) continue;
    const clean = value.trim();
    if (clean.includes("@")) return clean;
  }
  const account = (input.accountEmail ?? "").trim();
  return account.includes("@") ? account : "";
}
