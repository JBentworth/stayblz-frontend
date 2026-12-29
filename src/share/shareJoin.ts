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

export const SHARE_JOIN_COPY: Record<ShareJoinKind, { line: string; action: string }> = {
  repro_update: {
    line: "This update came from a Stayblz barn. Join free to follow horses and barn news.",
    action: "Join free",
  },
};
