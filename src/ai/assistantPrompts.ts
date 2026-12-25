/** Contextual suggestion chips for the current signed-in route. */
export function promptsForPath(pathname: string, barnOffice: boolean): string[] {
  if (barnOffice) {
    if (pathname.includes("/invoices")) return ["Who still needs an invoice?", "How do I send a pay link?", "Show overdue invoices"];
    if (pathname.includes("/clients")) return ["Who owes me money?", "How do I add a horse owner?", "Remind late owners"];
    if (pathname.includes("/charges")) return ["How do I add a board charge?", "Bill owners for unbilled charges"];
    if (pathname.includes("/settings")) return ["Walk me through Stripe setup", "How do payouts work?"];
    if (pathname.includes("/statements")) return ["How do owner statements work?", "Who is on this horse?"];
    return ["Who owes me money?", "Bill an owner", "Walk me through Barn Office setup"];
  }
  if (pathname.startsWith("/nominations")) return ["Which nomination payments are due?", "How do I nominate a horse?", "Show this month's deadlines"];
  if (pathname.startsWith("/inventory") || pathname.startsWith("/account/horses")) return ["How do I add a horse?", "Which horses are in this barn?"];
  if (pathname.startsWith("/stayblz-data") || pathname.startsWith("/tv")) return ["What's racing today?", "Find a horse on the card"];
  if (pathname.startsWith("/claim-game")) return ["How do Claim Game filters work?", "Show horses that match my rules"];
  if (pathname.startsWith("/marketplace")) return ["How do I list a horse?", "What should a listing include?"];
  if (pathname.startsWith("/billing")) return ["What do I owe?", "How do I pay a barn invoice?"];
  if (pathname.startsWith("/community") || pathname.startsWith("/messages")) return ["How do I message a member?", "Where are my feeds?"];
  if (pathname.startsWith("/ai")) return ["What can Stayblz AI do on this page?", "Open Barn Copilot"];
  return ["What needs my attention today?", "Remind me to bill an owner", "How do I collect an overdue payment?"];
}

export function pageContextFromDocument(pathname: string, search: string) {
  const heading = typeof document === "undefined" ? "" : document.querySelector("h1")?.textContent?.trim() ?? "";
  const title = typeof document === "undefined" ? "" : document.title;
  return {
    pathname,
    search,
    heading: heading.slice(0, 160),
    title: title.slice(0, 160),
  };
}
