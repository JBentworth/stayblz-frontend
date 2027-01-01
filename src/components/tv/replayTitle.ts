import { broadcastDate, type YouTubeVideo } from "./youtube";

/** Keep identical card titles apart by adding the race or publish date. */
export function replayCardTitle(video: YouTubeVideo): string {
  const heading = video.heading.trim() || video.title.trim() || "Race card";
  const date = broadcastDate(video);
  if (!date) return heading;
  if (heading.toLowerCase().includes(date.toLowerCase())) return heading;
  if (/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}/i.test(heading)) return heading;
  if (/\b\d{4}-\d{2}-\d{2}\b/.test(heading)) return heading;
  return `${heading} · ${date}`;
}
