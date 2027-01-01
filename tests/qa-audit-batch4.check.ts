import assert from "node:assert/strict";
import { test } from "node:test";
import { aiHomeFromSearch } from "../src/ai/homes.ts";
import { catalogSourceCompany, formatCatalogSaleName, fullConsignor } from "../src/components/auction/catalogDisplay.ts";
import { evidenceConfidencePercent, evidenceKindLabel, evidenceSourceLabel } from "../src/care/evidenceDisplay.ts";
import { compareBoardRank, claimPercentFromRange, poolPercentForRank, poolRankPhrase } from "../src/claim-game/rankDisplay.ts";
import { formatConnectionPost } from "../src/claim-game/postTimeDisplay.ts";
import { commercialValueView, stakesGradeFor } from "../src/claim-game/cardDisplay.ts";
import { datedRaceText, dedupePayments } from "../src/nominations/raceDates.ts";
import { stakeWindow } from "../src/nominations/stakeWindow.ts";
import { replayCardTitle } from "../src/components/tv/replayTitle.ts";
import { statusHeadline } from "../src/components/status/statusHeadline.ts";
import { parseSuggestions } from "../src/nominations/api.ts";
import type { StayblzBuiltPage } from "../src/components/auction/saleCatalog.ts";
import type { ClaimEntry } from "../src/claim-game/parse.ts";
import type { YouTubeVideo } from "../src/components/tv/youtube.ts";

test("bare /ai opens the assistant instead of a silent dashboard bounce", () => {
  assert.equal(aiHomeFromSearch(""), "/dashboard?ask=1");
  assert.equal(aiHomeFromSearch("tool=barn-copilot"), "/dashboard?ask=1");
});

test("catalog sale names, consignor, and source company read as published", () => {
  assert.equal(formatCatalogSaleName("OBS 2024 apr"), "OBS April 2024");
  assert.equal(formatCatalogSaleName("Keeneland November 2026 Breeding Stock Sale"), "Keeneland November 2026 Breeding Stock Sale");
  const built = {
    saleCompany: "Keeneland",
    header: { printed: ["Consigned by Taylor Made Sales Agency, Agent for the Dispersal of Starship Stables"], source: { sourceUrl: "https://secure.keeneland.com/sales/k326/pdfs/2338.pdf" } },
    sales: [{ sale: "Keeneland November 2026 Breeding Stock Sale", consignor: "Taylor Made Sales Agency, Agent for", sourceUrl: "https://secure.keeneland.com/sales/k326/pdfs/2338.pdf" }],
    sections: [],
    officialCatalogUrl: "https://secure.keeneland.com/sales/k326/pdfs/2338.pdf",
  } as unknown as StayblzBuiltPage;
  assert.equal(fullConsignor("Taylor Made Sales Agency, Agent for", built), "Taylor Made Sales Agency, Agent for the Dispersal of Starship Stables");
  assert.equal(catalogSourceCompany(built), "Keeneland");
  assert.equal(catalogSourceCompany({ ...built, saleCompany: "", header: { ...built.header, source: { sourceUrl: "https://secure.keeneland.com/x" } } } as StayblzBuiltPage), "Keeneland");
});

test("a race that has already run stays Past even when the API still says Upcoming", () => {
  assert.equal(stakeWindow({ statusBucket: "upcoming", raceOn: "2026-07-18", raceDateEnd: "2026-07-18" }, "2027-01-01"), "past");
  assert.equal(stakeWindow({ statusBucket: "upcoming", raceOn: "2027-07-18" }, "2027-01-01"), "upcoming");
});

test("stored weekday text is recomputed from the calendar date", () => {
  assert.equal(datedRaceText("Sunday July 18, 2026"), "Saturday, July 18, 2026");
  assert.equal(datedRaceText("Sunday August 2, 2026"), "Sunday, August 2, 2026");
  assert.equal(datedRaceText("Friday, September 10, 2027"), "Friday, September 10, 2027");
  assert.equal(datedRaceText("Friday, Friday, September 10, 2027"), "Friday, September 10, 2027");
});

test("payment schedule rows collapse duplicates", () => {
  const rows = dedupePayments([
    { label: "Nominate", dueOn: "2026-11-01", amountCents: 25000, dueNote: "", kind: "nomination" },
    { label: "Nominate", dueOn: "2026-11-01", amountCents: 25000, dueNote: "", kind: "nomination" },
    { label: "Sustain", dueOn: "2027-01-15", amountCents: 60000, dueNote: "", kind: "sustain" },
  ]);
  assert.equal(rows.length, 2);
});

test("board rank follows Stayblz Score and percentile uses the pool size", () => {
  const low = { horseName: "Laughing Boy", stayblzScore: 49, standoutRank: 1 } as ClaimEntry;
  const high = { horseName: "Zaino", stayblzScore: 61, standoutRank: 2 } as ClaimEntry;
  assert.ok(compareBoardRank(high, low) < 0);
  assert.equal(poolPercentForRank(1, 13), 8);
  assert.equal(poolRankPhrase(5, 13), "Top 39% of this week's pool");
});

test("value vs claim uses the shown range midpoint", () => {
  assert.equal(claimPercentFromRange(8700, 12000, 10000), 4);
  const view = commercialValueView({
    claimingPrice: 10000,
    commercialValueEstimate: { label: "$8.7K–$12K", lowUsd: 8700, highUsd: 12000, vsClaimPercent: 2, basis: "" },
    saleComps: [],
    salePriceUsd: null,
    commercialValuePresent: true,
  } as unknown as ClaimEntry);
  assert.equal(view?.vsClaim, "+4% vs. $10K claim");
});

test("ISO post times format in Mountain Time and stakes wins read as a winner", () => {
  assert.match(formatConnectionPost("2027-01-02T20:09:00.000Z"), /Jan 2, 2027/);
  assert.doesNotMatch(formatConnectionPost("2027-01-02T20:09:00.000Z"), /T20:09:00/);
  const grade = stakesGradeFor({
    ownBlackType: true,
    ownBlackTypeText: "",
    damBlackTypeText: "",
    firstDamText: "",
    highestStakesGrade: "",
    stakesWins: 2,
    stakesPlaced: 0,
    ownStakesWinner: false,
    ownStakesPlaced: true,
    stakesFinishNote: "",
    damStakesWinner: null,
    damStakesPlaced: null,
    damBlackType: null,
  } as unknown as ClaimEntry);
  assert.match(grade?.counts ?? "", /winner/i);
});

test("replay titles include the date and evidence labels stay readable", () => {
  const video = { heading: "Sunday race card", title: "Sunday race card", raceDay: "2026-12-27", publishedAt: "2026-12-27T20:00:00Z" } as YouTubeVideo;
  assert.match(replayCardTitle(video), /Sunday race card · /);
  assert.equal(evidenceConfidencePercent(1), 100);
  assert.equal(evidenceConfidencePercent(0), 0);
  assert.equal(evidenceConfidencePercent(0.42), 42);
  assert.equal(evidenceKindLabel("certificate_upload"), "Certificate upload");
  assert.equal(evidenceSourceLabel("certificate_upload"), "Certificate upload");
});

test("status headline treats failing stallions or claim game probes as degraded", () => {
  const healthy = {
    online: true,
    server: "up" as const,
    database: "ok" as const,
    ok: true,
    side: { database: "ok" as const, databaseMs: 40, typicalMs: 120, slowMs: 400, busyMs: 1, errorPercent: 0 },
  };
  assert.equal(statusHeadline(healthy).title, "Everything's working");
  assert.equal(statusHeadline({ ...healthy, stallionsState: "failing" }).title, "Service degraded");
  assert.equal(statusHeadline({ ...healthy, claimGameState: "failing" }).title, "Service degraded");
});

test("suggestions eligibleCount is used when the API sends it", () => {
  const withCount = parseSuggestions({ eligible: [{ raceId: "r1", raceName: "Derby" }], eligibleCount: 66, breed: "thoroughbred" }, "horse-1");
  assert.equal(withCount.eligibleCount, 66);
  const missing = parseSuggestions({ eligible: [{ raceId: "r1", raceName: "Derby" }] }, "horse-1");
  assert.equal(missing.eligibleCount, null);
});
