/**
 * Join links from recipient-facing share pages. Signup already records utm_*
 * from the address. Private tokens stay off the join URL.
 */

export type ShareJoinKind = "repro_update";

const CAMPAIGN: Record<ShareJoinKind, { source: string; campaign: string }> = {
  repro_update: { source: "repro_share", campaign: "repro_update" },
};

export function shareJoinHref(kind: ShareJoinKind): string {
  const tags = CAMPAIGN[kind];
  const params = new URLSearchParams();
  params.set("utm_source", tags.source);
  params.set("utm_medium", "share");
  params.set("utm_campaign", tags.campaign);
  return `/join?${params.toString()}`;
}

export type ShareJoinCopy = {
  kicker: string;
  title: string;
  line: string;
  action: string;
};

/** Owner invitation. Benefits match the /join page: follow horses and get race alerts. */
export function shareJoinCopy(kind: ShareJoinKind, barnName?: string | null): ShareJoinCopy {
  const barn = barnName?.trim() || "";
  if (kind === "repro_update") {
    return {
      kicker: "For horse owners",
      title: "Keep your horses in one place",
      line: barn
        ? `${barn} uses Stayblz. Join free to follow your horses and get race alerts.`
        : "Join free to follow your horses and get race alerts.",
      action: "Join free",
    };
  }
  return {
    kicker: "For horse owners",
    title: "Keep your horses in one place",
    line: "Join free to follow your horses and get race alerts.",
    action: "Join free",
  };
}
