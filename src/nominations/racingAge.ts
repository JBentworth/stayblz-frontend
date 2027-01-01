import { racingAgeFromFoaled } from "../share/racingAge";

/** North American racing age: horses age on January 1 of the current year. */
export function racingAge(foaledYear: number | null | undefined, year?: number): number | null {
  return year == null ? racingAgeFromFoaled(foaledYear) : racingAgeFromFoaled(foaledYear, year);
}
