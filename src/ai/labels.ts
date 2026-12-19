/** Plain-English names for Stayblz AI keys shown in chips and usage history. */
const LABELS: Record<string, string> = {
  damSire: "Broodmare sire",
  dam_sire: "Broodmare sire",
  damsire: "Broodmare sire",
  mareDamSire: "Broodmare sire",
  mare_dam_sire: "Broodmare sire",
  mareDamsire: "Broodmare sire",
  broodmareSire: "Broodmare sire",
  broodmare_sire: "Broodmare sire",
  "mare dam sire": "Broodmare sire",
  mareSire: "Sire",
  mare_sire: "Sire",
  "mare sire": "Sire",
  maxStudFeeDollars: "Max stud fee",
  maxStudFee: "Max stud fee",
  max_stud_fee: "Max stud fee",
  horsesOnFile: "Horses on file",
  horses_on_file: "Horses on file",
  clientsOnFile: "Clients on file",
  clients_on_file: "Clients on file",
  hipNumber: "Hip",
  hip_number: "Hip",
  horseName: "Horse",
  horse_name: "Horse",
  saleName: "Sale",
  sale_name: "Sale",
  coveringSire: "Covering sire",
  covering_sire: "Covering sire",
  invoice_draft: "Note-to-Invoice",
  "invoice-draft": "Note-to-Invoice",
  note_to_invoice: "Note-to-Invoice",
  "note-to-invoice": "Note-to-Invoice",
  sale_hip_analyze: "Sale Hip Scout",
  "sale-hip-analyze": "Sale Hip Scout",
  sale_hip: "Sale Hip Scout",
  "sale-hip": "Sale Hip Scout",
  barn_copilot: "Barn Copilot",
  "barn-copilot": "Barn Copilot",
  stallion_match: "Stallion Match",
  "stallion-match": "Stallion Match",
  race_briefing: "Race Briefing",
  "race-briefing": "Race Briefing",
  listing_writer: "Listing & Syndicate Writer",
  listing: "Listing & Syndicate Writer",
  claiming_value: "Claiming value",
  claim_value: "Claiming value",
};

function looksLikeKey(value: string): boolean {
  if (/[a-z][A-Z]/.test(value)) return true;
  if (/_/.test(value)) return true;
  return /^[a-z][a-z0-9]*$/.test(value) && !/\s/.test(value);
}

function humanizeToken(value: string): string {
  const spaced = value
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .trim()
    .replace(/\s+/g, " ");
  if (!spaced) return value;
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
}

/** Map a raw internal key, or a short key-like phrase, to a plain-English label. */
export function humanizeAiLabel(raw: string): string {
  const value = raw.trim();
  if (!value) return "";
  if (LABELS[value]) return LABELS[value];
  const lower = value.toLowerCase();
  if (LABELS[lower]) return LABELS[lower];
  if (!looksLikeKey(value)) return value;
  return humanizeToken(value);
}

export function humanizeAiLabels(values: string[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    const label = humanizeAiLabel(value);
    if (label && !out.includes(label)) out.push(label);
  }
  return out;
}
