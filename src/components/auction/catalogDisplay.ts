import { catalogCompanyFromUrl, type StayblzBuiltPage } from "./saleCatalog";

const MONTHS: Record<string, string> = {
  jan: "January",
  january: "January",
  feb: "February",
  february: "February",
  mar: "March",
  march: "March",
  apr: "April",
  april: "April",
  may: "May",
  jun: "June",
  june: "June",
  jul: "July",
  july: "July",
  aug: "August",
  august: "August",
  sep: "September",
  sept: "September",
  september: "September",
  oct: "October",
  october: "October",
  nov: "November",
  november: "November",
  dec: "December",
  december: "December",
};

/** "OBS 2024 apr" → "OBS April 2024". Other sale names stay as written. */
export function formatCatalogSaleName(value: string): string {
  const text = value.replace(/\s+/g, " ").trim();
  if (!text) return "";
  const obs = /^(OBS)\s+(\d{4})\s+([A-Za-z]+)$/i.exec(text);
  if (obs) {
    const month = MONTHS[obs[3].toLowerCase()];
    if (month) return `${obs[1].toUpperCase()} ${month} ${obs[2]}`;
  }
  const swapped = /^(OBS)\s+([A-Za-z]+)\s+(\d{4})$/i.exec(text);
  if (swapped) {
    const month = MONTHS[swapped[2].toLowerCase()];
    if (month) return `${swapped[1].toUpperCase()} ${month} ${swapped[3]}`;
  }
  return text;
}

function catalogTexts(built: StayblzBuiltPage): string[] {
  const texts: string[] = [];
  for (const line of built.header.printed ?? []) texts.push(line);
  for (const sale of built.sales) {
    if (sale.consignor) texts.push(sale.consignor);
  }
  for (const section of built.sections) {
    if (section.text) texts.push(section.text);
    for (const line of section.lines ?? []) texts.push(line.text);
  }
  if (built.note) texts.push(built.note);
  return texts;
}

/** Prefer a longer consignor already on the page when the stored line stops at "Agent for". */
export function fullConsignor(stored: string, built: StayblzBuiltPage): string {
  const text = stored.replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (!/\bAgent for\s*$/i.test(text)) return text;
  const prefix = text.toLowerCase();
  let best = text;
  for (const raw of catalogTexts(built)) {
    const line = raw.replace(/\s+/g, " ").trim();
    const consigned = /consigned by\s+(.+)/i.exec(line);
    const candidate = (consigned?.[1] || line).replace(/\s+/g, " ").trim();
    if (candidate.toLowerCase().startsWith(prefix) && candidate.length > best.length) best = candidate;
  }
  return best;
}

/** Sale company for the source line. Never invent Fasig-Tipton. */
export function catalogSourceCompany(built: StayblzBuiltPage): string {
  const named = (built.saleCompany || "").trim();
  if (named) return named;
  const breeding = (built.breedingStatus?.source || "").split(",")[0]?.trim();
  if (breeding) return breeding;
  const citation = (built.header.source?.citation || "").split("·")[0]?.trim();
  if (citation) return citation;
  const sale = built.sales[0]?.sale || "";
  if (/keeneland/i.test(sale)) return "Keeneland";
  if (/\bobs\b/i.test(sale)) return "OBS";
  if (/fasig/i.test(sale)) return "Fasig-Tipton";
  const fromUrl = catalogCompanyFromUrl(built.officialCatalogUrl || built.header.source?.sourceUrl || built.sales[0]?.sourceUrl || "");
  if (fromUrl) return fromUrl;
  return "";
}
