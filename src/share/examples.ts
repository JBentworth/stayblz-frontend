/**
 * Labeled sample post for local screenshots. Shown only in a dev build when the
 * page URL has ?examples=1. Production builds never render it.
 */

import type { Post } from "../components/community/api";
import type { PublicPost } from "./ogDocument";

export const EXAMPLE_POST_ID = "example-post";

export function shareExamplesOn(): boolean {
  let dev = false;
  try {
    dev = Boolean(import.meta.env && import.meta.env.DEV);
  } catch {
    dev = false;
  }
  if (!dev || typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("examples") === "1";
}

export function examplePublicPost(): PublicPost {
  return {
    id: EXAMPLE_POST_ID,
    example: true,
    author: { name: "Ava Calder", avatarUrl: null, type: "Owner" },
    text: "Northern Hymn worked an easy half-mile this morning and came back looking like herself. First start of the meet is next week.",
    images: ["/images/racing-editorial.jpg"],
    horse: { id: "example-horse", name: "Northern Hymn", breed: "Thoroughbred" },
    createdAt: "2026-12-12T08:00:00Z",
    counts: { likes: 24, comments: 6, shares: 3 },
  };
}

/** The sample, shaped like a feed post so the normal card can render it. */
export function exampleFeedPost(): Post {
  const post = examplePublicPost();
  return {
    id: post.id,
    kind: "update",
    body: post.text,
    result: null,
    visibility: "public",
    shareable: true,
    public: true,
    example: true,
    createdAt: post.createdAt,
    editedAt: null,
    mine: false,
    author: { id: "example-ava", name: post.author.name, headline: post.author.type },
    horse: post.horse
      ? { id: post.horse.id, name: post.horse.name, breed: post.horse.breed, status: "racing", coverImageId: null }
      : null,
    images: [],
    imageUrls: post.images,
    likes: post.counts.likes,
    liked: false,
    comments: post.counts.comments,
    shares: post.counts.shares,
  };
}
