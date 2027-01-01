import { formatRaceMargin } from "./resultsFormat";

const DASH = /^[-\u2012\u2013\u2014\u2015]+$/;

export function hasMarginValue(margin: string | null | undefined): boolean {
  const formatted = formatRaceMargin(margin);
  return Boolean(formatted) && !DASH.test(formatted);
}

export function hasStartingPrice(value: number | null | undefined): boolean {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function resultColumnFlags(placings: Array<{ margin?: string | null; startingPrice?: number | null }>) {
  return {
    margin: placings.some((row) => hasMarginValue(row.margin)),
    startingPrice: placings.some((row) => hasStartingPrice(row.startingPrice)),
  };
}
