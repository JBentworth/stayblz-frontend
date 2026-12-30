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

/** Horse-owner benefits Stayblz already offers: following horses, race alerts, Stayblz TV. */
export function shareJoinCopy(kind: ShareJoinKind, barnName?: string | null, horseName?: string | null): ShareJoinCopy {
  const barn = barnName?.trim() || "";
  const horse = horseName?.trim() || "";
  if (kind === "repro_update") {
    return {
      kicker: "For horse owners",
      title: horse ? `Follow ${horse} and get race alerts` : "Follow your horses and get race alerts",
      line: barn
        ? `Free live racing on Stayblz TV. From ${barn}.`
        : "Free live racing on Stayblz TV.",
      action: "Join free",
    };
  }
  return {
    kicker: "For horse owners",
    title: "Follow your horses and get race alerts",
    line: "Free live racing on Stayblz TV.",
    action: "Join free",
  };
}
