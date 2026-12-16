/**
 * Licensed track photos for the Stakes directory.
 * Wikimedia Commons file pages were read directly (robots.txt disallows /w/api.php).
 * Photos are CC BY, CC BY-SA, or public domain. GFDL-only and unclear licenses were skipped.
 * Logos are from the track's own site, where robots.txt allowed the file.
 * Set hidden to true to take a picture down. A missing or hidden picture falls back to initials.
 */
export type MediaSource = "commons" | "official_site" | "official_social";

export type MediaCredit = {
  slug: string;
  photo: string;
  sourceUrl: string;
  author: string;
  license: string;
  credit: string;
  hidden: boolean;
  sourceType?: MediaSource;
  /** Horses running. Race pages prefer this over the track photo. */
  action?: boolean;
};

export type TrackCredit = MediaCredit & {
  logo: string;
  logoSourceUrl: string;
  logoCredit: string;
};

export type RaceCredit = MediaCredit & {
  name: string;
  trackSlug: string;
};

export const TRACK_MEDIA: TrackCredit[] = [
  {
    slug: "los-alamitos",
    photo: "/nominations/tracks/los-alamitos.webp",
    logo: "/nominations/tracks/los-alamitos-logo.webp",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Los_Alamitos_track_2016_14.jpg",
    author: "Montanabw",
    license: "CC BY-SA 4.0",
    credit: "Photo: Montanabw, CC BY-SA 4.0",
    logoSourceUrl: "https://losalamitos.com/",
    logoCredit: "Logo: Los Alamitos",
    hidden: false,
  },
  {
    slug: "remington-park",
    photo: "/nominations/tracks/remington-park.webp",
    logo: "",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Remington_Park_(Oklahoma_City,_Oklahoma).JPG",
    author: "Kiddo27",
    license: "CC BY-SA 3.0",
    credit: "Photo: Kiddo27, CC BY-SA 3.0",
    logoSourceUrl: "",
    logoCredit: "",
    hidden: false,
  },
  {
    slug: "ruidoso-downs",
    photo: "/nominations/tracks/ruidoso-downs.webp",
    logo: "",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Racing_at_Ruidoso_Downs.jpg",
    author: "Bill Hirshfeld",
    license: "Public domain",
    credit: "Photo: Bill Hirshfeld, public domain",
    logoSourceUrl: "",
    logoCredit: "",
    hidden: false,
  },
  {
    slug: "churchill-downs",
    photo: "/nominations/tracks/churchill-downs.webp",
    logo: "/nominations/tracks/churchill-downs-logo.webp",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Churchill_Downs_-_Louisville_Kentucky.jpg",
    author: "Ted Liggett",
    license: "CC BY-SA 4.0",
    credit: "Photo: Ted Liggett, CC BY-SA 4.0",
    logoSourceUrl: "https://www.churchilldowns.com/",
    logoCredit: "Logo: Churchill Downs",
    hidden: false,
  },
  {
    slug: "santa-anita",
    photo: "/nominations/tracks/santa-anita.webp",
    logo: "",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Going_to_the_Whip_(3432322625).jpg",
    author: "Rennett Stowe",
    license: "CC BY 2.0",
    credit: "Photo: Rennett Stowe, CC BY 2.0",
    logoSourceUrl: "",
    logoCredit: "",
    hidden: false,
  },
  {
    slug: "saratoga",
    photo: "/nominations/tracks/saratoga.webp",
    logo: "",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Saratoga_Race_Course_aerial_2025.jpg",
    author: "Hayden Soloviev",
    license: "CC BY 4.0",
    credit: "Photo: Hayden Soloviev, CC BY 4.0",
    logoSourceUrl: "",
    logoCredit: "",
    hidden: false,
  },
  {
    slug: "lone-star",
    photo: "/nominations/tracks/lone-star.webp",
    logo: "",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Lone_Star_Park_horse_race.jpg",
    author: "R Hensley",
    license: "CC BY 2.0",
    credit: "Photo: R Hensley, CC BY 2.0",
    logoSourceUrl: "",
    logoCredit: "",
    hidden: false,
  },
];

/** Horses-running shots. A race page uses one of these before the track photo. */
export const ACTION_MEDIA: MediaCredit[] = [];

/** Named stakes. A matching race name wins over the track action shot. */
export const RACE_MEDIA: RaceCredit[] = [];

const TRACK_ALIASES: Record<string, string> = {
  "los alamitos": "los-alamitos",
  "los alamitos race course": "los-alamitos",
  "remington park": "remington-park",
  "ruidoso downs": "ruidoso-downs",
  "churchill downs": "churchill-downs",
  "santa anita": "santa-anita",
  "santa anita park": "santa-anita",
  saratoga: "saratoga",
  "saratoga race course": "saratoga",
  "lone star": "lone-star",
  "lone star park": "lone-star",
  "belmont park": "belmont-park",
  belmont: "belmont-park",
  keeneland: "keeneland",
  "del mar": "del-mar",
  "del mar racetrack": "del-mar",
  gulfstream: "gulfstream-park",
  "gulfstream park": "gulfstream-park",
  aqueduct: "aqueduct",
  "aqueduct racetrack": "aqueduct",
  pimlico: "pimlico",
  "pimlico race course": "pimlico",
  oaklawn: "oaklawn",
  "oaklawn park": "oaklawn",
  "fair grounds": "fair-grounds",
  "fair grounds race course": "fair-grounds",
  "sunland park": "sunland-park",
  "prairie meadows": "prairie-meadows",
  "delta downs": "delta-downs",
  "turf paradise": "turf-paradise",
  "canterbury park": "canterbury-park",
  "indiana grand": "indiana-grand",
  "horseshoe indianapolis": "indiana-grand",
  "evangeline downs": "evangeline-downs",
  "sam houston": "sam-houston",
  "sam houston race park": "sam-houston",
  "will rogers downs": "will-rogers",
  "zia park": "zia-park",
};

export function trackCredit(slug: string): TrackCredit | null {
  const row = TRACK_MEDIA.find((item) => item.slug === slug);
  if (!row || row.hidden || !row.photo) return null;
  return row;
}

export function raceCredit(name: string): RaceCredit | null {
  const key = name.trim().toLowerCase();
  const row = RACE_MEDIA.find((item) => item.name.trim().toLowerCase() === key);
  if (!row || row.hidden || !row.photo) return null;
  return row;
}

export function trackSlugFromName(name: string): string {
  const key = name.trim().toLowerCase();
  if (TRACK_ALIASES[key]) return TRACK_ALIASES[key];
  return key.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** Rotate a horses-running shot for this track. The seed keeps one race on one photo. */
export function actionCredit(slug: string, seed = ""): MediaCredit | null {
  const rows = ACTION_MEDIA.filter((item) => item.slug === slug && !item.hidden && item.photo);
  if (!rows.length) return null;
  const index = [...seed].reduce((sum, char) => sum + char.charCodeAt(0), 0) % rows.length;
  return rows[index];
}

export function thumbForTrack(nameOrSlug: string): string {
  const slug = trackCredit(nameOrSlug) ? nameOrSlug : trackSlugFromName(nameOrSlug);
  return trackCredit(slug)?.photo || actionCredit(slug)?.photo || "";
}

export function trackInitials(name: string): string {
  const skip = new Set(["the", "of", "and", "at", "park", "downs", "race", "course", "racetrack", "racecourse"]);
  const words = name.split(/\s+/).filter(Boolean);
  const picked = words.filter((word) => !skip.has(word.toLowerCase()));
  const source = picked.length ? picked : words;
  return source
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}
