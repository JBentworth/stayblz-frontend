/** Turn a stored track slug such as `los-alamitos` into `Los Alamitos`. */
export function displayTrackSlug(value: string): string {
  const raw = value.trim();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(raw)) return raw;
  return raw
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** Replace slug tokens inside a sentence, leaving ordinary words alone. */
export function displayTrackSlugsInText(text: string): string {
  return text.replace(/\b[a-z0-9]+(?:-[a-z0-9]+)+\b/g, (slug) => displayTrackSlug(slug));
}
