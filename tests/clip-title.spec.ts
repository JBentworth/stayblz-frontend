import { expect, test } from "@playwright/test";
import { clipPosterSources, clipTitle, youtubeIdFrom, youtubeThumbnailUrls } from "../src/tv/workoutShare";

test("clip titles never say Unnamed work", () => {
  expect(clipTitle({ horseName: "Cal Boy Hawk", title: "Hip 12 something" })).toBe("Cal Boy Hawk");
  expect(clipTitle({ horseName: "Unnamed work", title: "Fasig-Tipton July Hip 155 Taylor Made" })).toBe("Hip 155 · Fasig-Tipton July Taylor Made");
  expect(clipTitle({ title: "Hip #88 Keeneland September", sourceName: "Fasig-Tipton" })).toBe("Hip 88 · Keeneland September");
  expect(clipTitle({ title: "H212 Fasig-Tipton Midlantic" })).toBe("Hip 212 · Fasig-Tipton Midlantic");
  expect(clipTitle({ title: "Hip 4", sourceName: "Fasig-Tipton" })).toBe("Hip 4 · Fasig-Tipton");
  expect(clipTitle({ horseName: "Unnamed work", title: "Fasig-Tipton under tack show" })).toBe("Fasig-Tipton under tack show");
  expect(clipTitle({ horseName: "", title: "", sourceName: "Video: Fasig-Tipton" })).toBe("Fasig-Tipton under tack");
  expect(clipTitle({ title: "Unnamed work", sourceName: "Fasig-Tipton" })).toBe("Fasig-Tipton under tack");
  expect(clipTitle({})).toBe("Under tack");
  expect(clipTitle({ horseName: "Unnamed work", title: "Unnamed work" })).not.toContain("Unnamed work");
});

test("thumbnail urls prefer maxres and parse the video id", () => {
  expect(youtubeThumbnailUrls("abcdefghijk")).toEqual({
    maxres: "https://i.ytimg.com/vi/abcdefghijk/maxresdefault.jpg",
    hq: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
  });
  expect(youtubeIdFrom({ youtubeId: "abcdefghijk" })).toBe("abcdefghijk");
  expect(youtubeIdFrom({ embedUrl: "https://www.youtube.com/embed/abcdefghijk?start=3" })).toBe("abcdefghijk");
  expect(youtubeIdFrom({ url: "https://www.youtube.com/watch?v=abcdefghijk" })).toBe("abcdefghijk");
  expect(youtubeIdFrom({ url: "https://youtu.be/abcdefghijk" })).toBe("abcdefghijk");
  expect(youtubeIdFrom({ posterUrl: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg" })).toBe("abcdefghijk");
  expect(youtubeIdFrom({ url: "https://losalamitos.com/work" })).toBe("");
  expect(clipPosterSources({ posterUrl: "/api/tv/workouts/1/poster" })).toEqual(["/api/tv/workouts/1/poster"]);
  expect(clipPosterSources({
    posterUrl: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
    embedUrl: "https://www.youtube.com/embed/abcdefghijk",
  })).toEqual([
    "https://i.ytimg.com/vi/abcdefghijk/maxresdefault.jpg",
    "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
  ]);
});
