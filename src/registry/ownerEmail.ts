/** Owner Reply-To / CC address for AQHA email, when the wizard or account already has one. */
export function ownerReplyEmail(input: {
  answers?: Record<string, string>;
  accountEmail?: string | null;
}) {
  const answers = input.answers ?? {};
  const ranked = Object.entries(answers).filter(([label, value]) => /email/i.test(label) && value.trim().includes("@"));
  const owner = ranked.find(([label]) => /owner/i.test(label) && !/buyer|lessee/i.test(label));
  if (owner) return owner[1].trim();
  const generic = ranked.find(([label]) => !/buyer|lessee/i.test(label));
  if (generic) return generic[1].trim();
  for (const [, value] of ranked) {
    const clean = value.trim();
    if (clean.includes("@")) return clean;
  }
  const account = (input.accountEmail ?? "").trim();
  return account.includes("@") ? account : "";
}
