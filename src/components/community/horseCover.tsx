import { horseImageUrl } from "./api";

const warmed = new Set<string>();

/** Start cover-photo downloads together so a horse grid does not wait on one image at a time. */
export function preloadHorseCovers(ids: Array<string | null | undefined>) {
  if (typeof Image === "undefined") return;
  for (const id of ids) {
    if (!id || warmed.has(id)) continue;
    warmed.add(id);
    const image = new Image();
    image.decoding = "async";
    image.setAttribute("fetchpriority", "high");
    image.src = horseImageUrl(id);
  }
}

export function HorseCover({
  src,
  eager = false,
}: {
  src: string;
  eager?: boolean;
}) {
  return (
    <img
      src={src}
      alt=""
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={eager ? "high" : "low"}
    />
  );
}
