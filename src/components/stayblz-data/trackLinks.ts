/**
 * The tracks' own pages with their entries, by FormFav's track slug, for a claiming race without a listed price (race
 * details). Checked 2026-12-04: opened, or for sites that turn automated visits away, found in a search engine (marked *).
 * A track without a checked address has no link. Never link to a guess.
 */
const TRACK_ENTRIES: Record<string, string> = {
  "belmont-park": "https://www.nyra.com/belmont/racing/entries/", // *
  "charles-town": "https://www.pennentertainment.com/hollywood-charles-town/racing",
  "churchill-downs": "https://www.churchilldowns.com/overnights/",
  "del-mar": "https://www.dmtc.com/racing/entries", // *
  "delta-downs": "https://deltadowns.boydgaming.com/racing/racing-information", // *
  "evangeline-downs": "https://evangelinedowns.boydgaming.com/racing/racing-information", // *
  "fair-grounds": "https://www.fairgroundsracecourse.com/racing-information/horsemen-information/",
  "finger-lakes": "https://www.fingerlakesgaming.com/racing/entries-results-stats/",
  "gulfstream-park": "https://www.gulfstreampark.com/overnight/",
  "hoosier-park": "https://www.caesars.com/harrahs-hoosier-park/racing/racing-information/entries-and-overnights", // *
  "laurel-park": "https://laurelpark.com/horsemen/overnights/",
  "lone-star-park": "https://www.lonestarpark.com/overnights/",
  "los-alamitos": "https://www.losalamitos.com/DefaultQH.aspx",
  "los-alamitos-race-course": "https://www.losalamitos.com/TB/DefaultTB.aspx",
  "mahoning-valley": "https://www.pennentertainment.com/hollywood-mahoning/racing",
  meadowlands: "https://playmeadowlands.com/race-day-information/entries/",
  mountaineer: "https://www.cnty.com/mountaineer/racing/mountaineer-on-equibase", // *
  parx: "https://www.parxracing.com/entries-results.php",
  "penn-national": "https://www.pennentertainment.com/hollywood-grantville/racing",
  "remington-park": "https://www.remingtonpark.com/overnights/",
  "tampa-bay-downs": "https://www.tampabaydowns.com/racing/betting/entries/",
  "turf-paradise": "https://turfparadise.com/horsemen/", // *
  "will-rogers-downs": "https://www.cherokeecasino.com/games/horse-racing",
  woodbine: "https://woodbine.com/horsepeople/#overnight-sheets",
  "zia-park": "https://www.ziaparkcasino.com/racing", // *
};
export const trackEntriesUrl = (slug: string): string | null => (Object.hasOwn(TRACK_ENTRIES, slug) ? TRACK_ENTRIES[slug] : null);
