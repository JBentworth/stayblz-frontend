/** Show the horse's breed. Gallops is a race code, not a breed, so it is never printed as Thoroughbred. */
export function horseBreedLabel(breed: string | null | undefined, code?: string | null): string {
  const named = (breed ?? "").trim();
  if (named) return named;
  if ((code ?? "").toLowerCase() === "harness") return "Harness";
  return "";
}
