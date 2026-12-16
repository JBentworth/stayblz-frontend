/**
 * Licensed track photos for the Stakes directory.
 * Wikimedia Commons file pages were read directly (robots.txt disallows /w/api.php).
 * Photos are CC BY, CC BY-SA, or public domain. GFDL-only and unclear licenses were skipped.
 * Logos are from the track's own site, where robots.txt allowed the file.
 * Set hidden to true to take a picture down. A missing or hidden picture falls back to initials.
 */
export type MediaCredit = {
  slug: string;
  photo: string;
  sourceUrl: string;
  author: string;
  license: string;
  credit: string;
  hidden: boolean;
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

/** No race photo cleared the license check. Race cards use the track photo instead. */
export const RACE_MEDIA: RaceCredit[] = [];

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
