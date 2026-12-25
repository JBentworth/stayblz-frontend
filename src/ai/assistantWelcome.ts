const WELCOME_KEY = "stayblz.ai.orb-welcome";

export function welcomeSeen(): boolean {
  try {
    return localStorage.getItem(WELCOME_KEY) === "1";
  } catch {
    return false;
  }
}

export function markWelcomeSeen() {
  try {
    localStorage.setItem(WELCOME_KEY, "1");
  } catch {
    /* Storage blocked: the welcome can show again on the next visit. */
  }
}

export const WELCOME_POINTS = [
  { title: "Talk or type anywhere", text: "Jump to horses, race cards, stallions, or Barn Office." },
  { title: "Show me how", text: "Ask how any screen works and it highlights where to tap." },
  { title: "Get things done", text: "Add charges or draft invoices. Confirm before anything sends or charges." },
  { title: "Remember tasks", text: "Set reminders to bill an owner, collect a payment, or send a nomination." },
] as const;

export function welcomePrompts(barnOffice: boolean): string[] {
  const prompts = [
    "Show me how this page works",
    "Pull up today's race cards",
    "Remind me Friday to send a nomination payment",
  ];
  if (barnOffice) prompts.push("Ask Anna to check unpaid invoices");
  return prompts;
}

export const WELCOME_BUBBLE = "New here? Tap the orb to see what Stayblz AI can do.";
