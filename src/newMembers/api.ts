import { api, ApiError } from "../api";
import { community } from "../components/community/api";
import { peopleApi } from "../components/messenger/chatApi";
import { parseNewMember, parseNewMemberList, type FriendStatus, type NewMember } from "./contract";

const missing = (reason: unknown) =>
  reason instanceof ApiError && (reason.status === 404 || reason.code === "route_not_found" || reason.code === "not_found");

async function readList(path: string, signal?: AbortSignal): Promise<NewMember[] | null> {
  try {
    const body = await api.get<unknown>(path, { signal, background: true });
    return parseNewMemberList(body);
  } catch (reason) {
    if (missing(reason)) return null;
    throw reason;
  }
}

async function withConnectState(members: NewMember[], signal?: AbortSignal): Promise<NewMember[]> {
  if (!members.length) return members;
  if (members.every((member) => member.friendStatus !== "none" || member.isFollowing)) return members;
  try {
    const friends = await peopleApi.friends(signal);
    const outgoing = new Set((friends.outgoing ?? []).map((person) => person.id));
    const incoming = new Set((friends.incoming ?? []).map((person) => person.id));
    const connected = new Set((friends.friends ?? []).map((person) => person.id));
    return members.map((member) => {
      if (member.friendStatus !== "none") return member;
      const friendStatus: FriendStatus = connected.has(member.id)
        ? "friends"
        : outgoing.has(member.id)
          ? "outgoing"
          : incoming.has(member.id)
            ? "incoming"
            : "none";
      return { ...member, friendStatus };
    });
  } catch {
    return members;
  }
}

/** Latest joins for the New on Stayblz card and list. */
export async function loadNewMembers(limit = 8, signal?: AbortSignal): Promise<NewMember[]> {
  const dedicated =
    (await readList(`/api/community/new-members?limit=${limit}`, signal)) ??
    (await readList(`/api/notifications/new-members?limit=${limit}`, signal));
  if (dedicated) return withConnectState(dedicated.slice(0, limit), signal);
  const page = await community.people({ sort: "new", page: 1 }, signal);
  const mapped = page.people
    .filter((person) => !person.me)
    .map((person) =>
      parseNewMember({
        id: person.id,
        name: person.name,
        headline: person.headline,
        isFollowing: person.isFollowing,
        joinedAt: person.joinedAt,
      }),
    )
    .filter((person): person is NewMember => !!person)
    .slice(0, limit);
  return withConnectState(mapped, signal);
}

export async function loadMemberState(id: string, fallback: NewMember, signal?: AbortSignal): Promise<NewMember> {
  let next = { ...fallback };
  try {
    const person = await community.person(id);
    next = {
      ...next,
      name: person.person.name || next.name,
      headline: person.person.headline || next.headline,
      isFollowing: person.person.isFollowing,
      joinedAt: person.person.joinedAt ?? next.joinedAt,
    };
  } catch {
    /* Keep the alert's own facts. */
  }
  const [filled] = await withConnectState([next], signal);
  return filled ?? next;
}

export async function connectMember(id: string, status: FriendStatus): Promise<FriendStatus> {
  const action = status === "incoming" ? "accept" : "request";
  const answer = await peopleApi.friend(id, action);
  return answer.status;
}

export async function followMember(id: string, on: boolean): Promise<{ isFollowing: boolean; followers: number }> {
  return community.follow(id, on);
}
