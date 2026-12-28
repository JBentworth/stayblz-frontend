/**
 * Preview fixture copied from stored Stayblz rows:
 * formfav_cards / formfav_entries, Belmont Park, 2026-12-20, Race 1.
 * Names, pedigree, jockeys, and trainers are the stored values. Nothing here is invented.
 */
export const RACE_DATE = new Date().toLocaleDateString("en-CA", { timeZone: "America/Denver" });
export const TRACK = "Belmont Park";
export const SLUG = "belmont-park";
export const RACE_NUMBER = 1;
export const FOLLOWED = "Ghost Busta";
export const START_TIME = `${RACE_DATE}T16:40:00.000Z`;
export const CHANNEL_ID = "UCbelmontParkLive0000001";

export const runners = [
  { number: 1, name: "Ghost Busta", jockey: "Gokhan Kocakaya", trainer: "Norman Follett", weight: 56, claim: null, barrier: 1, age: 2, sex: "Filly", sire: "Mind Control", dam: "Ghosting", careerPrizeMoney: null, form: "25F06", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
  { number: 2, name: "Authentic Gal", jockey: "Vincent Cheminaud", trainer: "M Shuman", weight: 56, claim: null, barrier: 2, age: 2, sex: "Filly", sire: "Authentic", dam: "Miss Adele", careerPrizeMoney: null, form: "644", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
  { number: 3, name: "Stormed Off", jockey: "Edgard J Zayas", trainer: "Mark E Casse", weight: 56, claim: null, barrier: 3, age: 2, sex: "Filly", sire: "Vino Rosso", dam: "Stormy Below", careerPrizeMoney: null, form: "50", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
  { number: 4, name: "Split The Blanket", jockey: "Samuel Marin", trainer: "Melanie Giddings", weight: 56, claim: null, barrier: 4, age: 2, sex: "Filly", sire: "Liams Map", dam: "Mischievous Diane", careerPrizeMoney: null, form: "4425", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
  { number: 5, name: "Mega Moxie", jockey: "Inoel Beato", trainer: "Erin C McClellan", weight: 56, claim: null, barrier: 5, age: 2, sex: "Filly", sire: "Karakontie", dam: "Mega Monster", careerPrizeMoney: null, form: "29X", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
  { number: 6, name: "Mia On Tap", jockey: "Julio A Hernandez", trainer: "Dimitrios Synnefias", weight: 56, claim: null, barrier: 6, age: 2, sex: "Filly", sire: "Tapit", dam: "Now Play Nice", careerPrizeMoney: null, form: "848", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
  { number: 7, name: "Pretty Violent", jockey: "Manuel Franco", trainer: "Michael Trombetta", weight: 56, claim: null, barrier: 7, age: 2, sex: "Filly", sire: "Mo Donegal", dam: "Justalittleviolent", careerPrizeMoney: null, form: "32X", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
  { number: 8, name: "Goodproblemtohave", jockey: "Dylan Davis", trainer: "Amelia J Green", weight: 56, claim: null, barrier: 8, age: 2, sex: "Filly", sire: "Upstart", dam: "Bartoletta", careerPrizeMoney: null, form: "36", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
  { number: 9, name: "She's Gonna Win", jockey: "Romero Ramsay Maragh", trainer: "D G Donk", weight: 56, claim: null, barrier: 9, age: 2, sex: "Filly", sire: "War Of Will", dam: "Cancel", careerPrizeMoney: null, form: "8", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
  { number: 10, name: "Sophia's Magic", jockey: "Dalila A Rivera", trainer: "Antonio Arriaga", weight: 56, claim: null, barrier: 10, age: 2, sex: "Filly", sire: "Good Magic", dam: "Hard Grace", careerPrizeMoney: null, form: "82", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
  { number: 11, name: "Bourbon Madness", jockey: "Antonio Fresu", trainer: "Mark A Hennig", weight: 56, claim: null, barrier: 11, age: 2, sex: "Filly", sire: "Epicenter", dam: "Money Madness", careerPrizeMoney: null, form: "732", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
];

export function raceCard() {
  return {
    form: {
      date: RACE_DATE,
      track: TRACK,
      raceNumber: RACE_NUMBER,
      raceName: "Maiden Optional Claiming",
      distance: "1710m",
      condition: null,
      weather: null,
      raceClass: "MAIDEN OPTIONAL CLAIMING",
      abandoned: false,
      startTime: START_TIME,
      timezone: "America/New_York",
      prizeMoney: "75000",
      claimingPrice: 75000,
      numberOfRunners: 11,
      runners,
    },
    predictions: null,
    results: null,
  };
}

export function meetings() {
  return {
    from: RACE_DATE,
    to: RACE_DATE,
    partial: false,
    meetings: [
      {
        date: RACE_DATE,
        raceCode: "gallops",
        timezone: "America/New_York",
        track: TRACK,
        slug: SLUG,
        country: "us",
        abandoned: false,
        races: [
          {
            number: RACE_NUMBER,
            name: "Maiden Optional Claiming",
            distance: "1710m",
            raceClass: "MAIDEN OPTIONAL CLAIMING",
            abandoned: false,
            startTime: START_TIME,
            timezone: "America/New_York",
            runners: 11,
            claimingPrice: 75000,
          },
        ],
      },
    ],
  };
}

export function tuneInLink() {
  const params = new URLSearchParams({
    date: RACE_DATE,
    track: SLUG,
    race: String(RACE_NUMBER),
    horse: FOLLOWED,
    code: "gallops",
    country: "us",
    tz: "America/New_York",
    name: TRACK,
  });
  return `/my-racing/tune-in?${params.toString()}`;
}

export function entriesLink() {
  const params = new URLSearchParams({
    from: RACE_DATE,
    to: RACE_DATE,
    date: RACE_DATE,
    track: SLUG,
    race: String(RACE_NUMBER),
    highlight: FOLLOWED,
    code: "gallops",
    country: "us",
    tz: "America/New_York",
  });
  return `/stayblz-data?${params.toString()}`;
}
