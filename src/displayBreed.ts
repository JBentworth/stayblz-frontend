/** Known breed names, written the way Stayblz prints them. */
export function displayBreed(value: string | null | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  if (/^(qh|quarter[\s_-]?horses?)$/i.test(raw)) return "Quarter Horse";
  if (/^(tb|thoroughbreds?)$/i.test(raw)) return "Thoroughbred";
  if (/^(standardbreds?|harness)$/i.test(raw)) return raw.toLowerCase() === "harness" ? "Harness" : "Standardbred";
  return raw;
}
