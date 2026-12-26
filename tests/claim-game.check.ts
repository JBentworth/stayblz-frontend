import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CLAIM_GAME_PRICE,
  billingHref,
  comparisonChip,
  entryIsClaiming,
  groupByDisplayTier,
  groupByRace,
  parseBoard,
  parseEntry,
  parseReports,
  parseStatus,
  parseWatchlist,
  passesFilters,
  profileHref,
  sexLine,
  sortClaimEntries,
  splitBreeding,
  statusTarget,
  subscriptionPrice,
  DEFAULT_FILTERS,
} from "../src/claim-game/parse.ts";
import { scoutProse, whyPillsFor } from "../src/claim-game/picks.ts";

const priced = {
  available: true,
  hasAccess: false,
  hasConsent: false,
  hasPaymentMethod: true,
  complimentary: false,
  planName: "Claim Game",
  priceCents: 9900,
  priceFormatted: "$99",
  interval: "month",
  consentVersion: "2026-12-18",
  consentText: "I agree Stayblz bills Claim Game at $99/month.",
  billingReturnPath: "/billing/methods?returnTo=/claim-game",
};

test("Claim Game stays free while the board is being refined", () => {
  assert.equal(parseStatus(priced)?.complimentary, false);
  assert.equal(parseStatus({ ...priced, complimentary: true })?.complimentary, true);
  assert.equal(parseStatus({ ...priced, hasAccess: false, complimentary: "true" })?.complimentary, true);
  assert.equal(subscriptionPrice(priced), CLAIM_GAME_PRICE);
  assert.equal(CLAIM_GAME_PRICE, "Free");
  assert.equal(subscriptionPrice({ ...priced, priceFormatted: "$99/month", priceCents: null, interval: "" }), "Free");
  assert.equal(billingHref(), "/billing/methods?returnTo=/claim-game");
  assert.equal(billingHref("/billing/methods?returnTo=/claim-game"), "/billing/methods?returnTo=/claim-game");
});

test("an empty report list is not a horse", () => {
  assert.deepEqual(parseReports({ reports: [] }), []);
  assert.equal(parseReports({ ok: true }), null);
  const board = parseBoard({ tiers: [], totalEntries: 0, emptyReason: "Danny's first report is not published." });
  assert.equal(board?.tiers.length, 0);
  assert.equal(board?.totalEntries, 0);
});

test("a Danny brief is attached only when the payload sends one", () => {
  const board = parseBoard({
    tiers: [{
      label: "$25k–$49k",
      minPrice: 25000,
      maxPrice: 49999,
      entries: [{
        id: "entry-1",
        horseName: "Sample Claimer",
        sire: "Sample Sire",
        dam: "Sample Dam",
        damSire: "Sample Damsire",
        claimingPrice: 25000,
        isOptionalClaiming: true,
        track: "Sample Park",
        raceNumber: "7",
        raceDate: "2026-12-20",
        postTimeLocal: "2:15 PM",
        postTimeZone: "PT",
        reEntered: true,
        scoutBrief: {
          id: "brief-1",
          scoutAgentName: "Danny",
          summaryNotes: "Black type through the sire. Risk is the optional claim.",
          crossNotes: "Cross checked against the target stallion.",
          reEnteredNote: "In for the second time this meet.",
          publishedAt: "2026-12-18T15:00:00Z",
          equibaseUrl: "https://www.equibase.com/profiles/Results.cfm?type=Horse&refno=1",
        },
      }],
    }],
    totalEntries: 1,
  });
  const entry = board?.tiers[0]?.entries[0];
  assert.equal(entry?.scoutBrief?.scoutAgentName, "Danny");
  assert.equal(entry?.briefId, "brief-1");
  assert.equal(entry?.sire, "Sample Sire");
  assert.equal(parseBoard({ tiers: [{ label: "Open", entries: [{ id: "x" }] }], totalEntries: 0 })?.tiers[0]?.entries.length, 0);
  assert.deepEqual(parseBoard({ tiers: [], totalEntries: 0 })?.standouts, []);
});

test("value fields stay blank until the payload sends them", () => {
  const entry = parseEntry({ id: "plain", horseName: "Plain Horse", claimingPrice: 20000, sex: "filly" });
  assert.equal(entry?.ownBlackType, false);
  assert.equal(entry?.damBlackType, false);
  assert.equal(entry?.ownStakesWinner, null);
  assert.equal(entry?.ownStakesPlaced, null);
  assert.equal(entry?.damStakesWinner, null);
  assert.equal(entry?.damStakesPlaced, null);
  assert.equal(entry?.earningsUsd, null);
  assert.equal(entry?.earningsRatio, null);
  assert.equal(entry?.salePriceUsd, null);
  assert.equal(entry?.valueScore, null);
  assert.equal(entry?.whyValue, "");
  assert.equal(entry?.standout, false);
  assert.equal(entry?.scratched, false);
  assert.equal(entry?.longLayoff, false);
  assert.equal(entry?.vetListChecked, null);
  assert.equal(entry?.profilePath, "");
  assert.equal(entry?.breeding, "breeding");
  assert.equal(entry?.careerStarts, null);
  assert.equal(entry?.matchType, "");
  assert.deepEqual(entry?.missedRules, []);
  assert.equal(sexLine(entry!), "Filly — breeding future");
  assert.equal(profileHref(entry!), "");
});

test("a value report entry keeps black type, ratios, risks, and the Stayblz path", () => {
  const board = parseBoard({
    standouts_by_tier: {
      "$50k+": [{ horse: "Party in the Army", claiming_price: 55000, track: "Belmont Park", date: "2026-12-20", race: 9 }],
    },
    tiers: [{
      label: "$50k+",
      entries: [{
        horse: "Party in the Army",
        age_2026: 3,
        entry: {
          track: "Belmont Park",
          date: "2026-12-20",
          race: 9,
          post_mt: "Sun Dec 20 1:40 PM MT",
          claiming_price: 55000,
          optional_claiming: true,
          also_eligible: false,
          scratched_on_entries: false,
          trainer: "Jeremiah C. Englehart",
        },
        sex: { value: "colt", breeding_future_category: "breeding_future", is_gelding: false },
        pedigree: { sire: "Army Mule", dam: "Party Like Grandma", dam_sire: "Desert Party", pedigree_line: "Army Mule x Party Like Grandma, by Desert Party" },
        stayblz: { profile_path: "/h/ff_party?promptFollow=1" },
        value_evidence: {
          own_black_type: { confirmed: true, text: "At 3: 3rd Mike Lee S" },
          first_dam: { dam_black_type_confirmed: true, dam_black_type_text: "At 2: 1st Seeking the Ante S." },
          record_and_earnings: { record: "11 sts: 3-5-3", earnings_usd: 305231 },
          sales_history: { max_sale_price_usd: null },
        },
        value_score: 119,
        why_value: "own black type; black-type first dam; career earnings $305,231 (5.5x $55,000 tag).",
        layoff: { is_long_layoff_for_entry: false, days_since_last_start_for_entry: 29, threshold_days: 90 },
        vets_list: { checked: false },
        is_mto: false,
      }, {
        horse: "Judge Davis",
        age: 7,
        claimingPrice: 75000,
        track: "Gulfstream Park",
        raceDate: "2026-12-20",
        raceNumber: 9,
        sex: "gelding",
        earningsUsd: 540128,
        salePriceUsd: 280000,
        ownBlackType: true,
        vetListChecked: false,
      }],
    }],
    totalEntries: 2,
  });
  const party = board?.tiers[0]?.entries[0];
  assert.equal(party?.horseName, "Party in the Army");
  assert.equal(party?.sire, "Army Mule");
  assert.equal(party?.pedigree, "Army Mule x Party Like Grandma, by Desert Party");
  assert.equal(party?.sex, "colt");
  assert.equal(sexLine(party!), "Colt — breeding future");
  assert.equal(party?.age, 3);
  assert.equal(party?.ownBlackTypeText, "At 3: 3rd Mike Lee S");
  assert.equal(party?.damBlackTypeText, "At 2: 1st Seeking the Ante S.");
  assert.equal(party?.earningsRatio, 5.5);
  assert.equal(comparisonChip("Earnings", party!.earningsUsd, party!.earningsRatio), "Earnings $305,231 5.5× tag");
  assert.equal(party?.longLayoff, false);
  assert.equal(party?.vetListChecked, false);
  assert.equal(party?.standout, true);
  assert.equal(party?.profilePath, "/h/ff_party");
  assert.equal(party?.isOptionalClaiming, true);
  assert.equal(board?.standouts[0]?.horseName, "Party in the Army");
  const gelding = board?.tiers[0]?.entries[1];
  assert.equal(gelding?.breeding, "gelding");
  assert.equal(sexLine(gelding!), "GELDING — NO BREEDING FUTURE");
  assert.equal(gelding?.saleRatio, 3.7);
  assert.equal(gelding?.standout, false);
  const split = splitBreeding(sortClaimEntries(board!.tiers[0].entries, "report"));
  assert.deepEqual(split.prospects.map((entry) => entry.horseName), ["Party in the Army"]);
  assert.deepEqual(split.geldings.map((entry) => entry.horseName), ["Judge Davis"]);
  assert.equal(groupByDisplayTier(board!.tiers[0].entries)[0]?.label, "$50k+");
  assert.equal(passesFilters(gelding!, { ...DEFAULT_FILTERS, breeding: "gelding" }), true);
  assert.equal(passesFilters(party!, { ...DEFAULT_FILTERS, valueSignals: ["ownBlackType", "standouts"] }), true);
  assert.equal(passesFilters(gelding!, { ...DEFAULT_FILTERS, valueSignals: ["standouts"] }), false);
  assert.equal(profileHref({ ...party!, profilePath: "", formfavCode: "gallops" }).startsWith("/h/ff_"), true);
});

test("a backend value row keeps the nested value object, the stated ratio, and the value-row id", () => {
  const party = {
    id: "value-row-1",
    valueEntryId: "value-row-1",
    scoutBriefId: "value-row-1",
    publishedBriefId: "danny-brief-9",
    horseKey: "party-in-the-army|2026-12-20|belmont-park",
    horseName: "Party in the Army",
    sire: "Army Mule",
    dam: "Party Like Grandma",
    damSire: "Desert Party",
    sex: "filly",
    age: 3,
    trackName: "Belmont Park",
    raceNumber: 9,
    raceDate: "2026-12-20",
    postTime: "Sun Dec 20 1:40 PM MT",
    claimingPrice: 55000,
    isOptionalClaiming: true,
    optionalClaimNote: "OPTIONAL CLAIMING: Confirm claim eligibility (entries do not show whether this horse is entered for the tag)",
    salesChecked: false,
    vetChecked: false,
    notChecked: ["vet", "layoff", "equibase", "sales"],
    status: "new",
    reviewStatus: "new",
    formfavCode: "gallops",
    stayblzProfileUrl: "https://stayblz-app.com/h/ff_party?promptFollow=1",
    trainer: "Jeremiah C. Englehart",
    pedigree: "Army Mule x Party Like Grandma, by Desert Party",
    scoutBrief: { id: "value-row-1", summaryNotes: "own black type; black-type first dam; career earnings $305,231 (5.5x $55,000 tag).", status: "new" },
    value: {
      tier: "$50k+",
      standout: true,
      standoutRank: 1,
      sortIndex: 1,
      breedingFutureCategory: "breeding_future",
      sex: "filly",
      sexLine: "Sex: FILLY — breeding-future prospect.",
      isGelding: false,
      age: 3,
      race: { track: "Belmont Park", date: "2026-12-20", raceNumber: 9, postTime: "Sun Dec 20 1:40 PM MT", claimingPrice: 55000, optionalClaiming: true, alsoEligible: false, scratched: false, trainer: "Jeremiah C. Englehart" },
      pedigree: { sire: "Army Mule", dam: "Party Like Grandma", damSire: "Desert Party", line: "Army Mule x Party Like Grandma, by Desert Party" },
      ownBlackType: { confirmed: true, text: "At 3: 3rd Mike Lee S (Sar,rB,7fD)" },
      firstDam: { damName: "Party Like Grandma", damBlackTypeConfirmed: true, damBlackTypeText: "At 2: 1st Seeking the Ante S.; 3rd Shesastonecoldfox S" },
      record: "11 sts: 3-5-3",
      earningsUsd: 305231,
      earningsToTag: 5.5,
      salesHistory: { salesPq: null, maxSalePriceUsd: null },
      saleToTag: null,
      whyValue: "own black type; black-type first dam; career earnings $305,231 (5.5x $55,000 tag).",
      valueScore: 119,
      riskFlags: ["OPTIONAL CLAIMING: Confirm claim eligibility (entries do not show whether this horse is entered for the tag)"],
      layoff: { checked: false, thresholdDays: 90, daysSinceLastStart: null, isLongLayoff: null },
      vetsList: { checked: false, onList: null, statusNote: "Not checked: HISA Veterinarians' List is not publicly searchable." },
      notChecked: ["vet", "layoff", "equibase", "sales"],
      stayblzProfileUrl: "https://stayblz-app.com/h/ff_party?promptFollow=1",
      formfavCode: "gallops",
    },
  };
  const gelding = {
    id: "value-row-2",
    valueEntryId: "value-row-2",
    horseName: "Judge Davis",
    sex: "gelding",
    age: 7,
    trackName: "Gulfstream Park",
    raceNumber: 9,
    raceDate: "2026-12-20",
    postTime: "Sun Dec 20 2:18 PM MT",
    claimingPrice: 75000,
    vetChecked: false,
    stayblzProfileUrl: "https://stayblz-app.com/h/ff_judge?promptFollow=1",
    value: {
      tier: "$50k+",
      standout: false,
      standoutRank: null,
      sortIndex: 2,
      breedingFutureCategory: "gelding",
      sex: "gelding",
      sexLine: "Sex: GELDING — NO BREEDING FUTURE",
      isGelding: true,
      age: 7,
      race: { alsoEligible: false, scratched: false, optionalClaiming: true, trainer: "Saffie A. Joseph, Jr." },
      ownBlackType: { confirmed: false, text: null },
      firstDam: { damBlackTypeConfirmed: false, damBlackTypeText: null },
      earningsUsd: 1,
      earningsToTag: null,
      salesHistory: { maxSalePriceUsd: 280000 },
      saleToTag: null,
      vetsList: { checked: false },
      layoff: { checked: false, isLongLayoff: null, daysSinceLastStart: null },
    },
  };
  const kept = parseEntry({ ...party, value: { ...party.value, earningsUsd: 1, earningsToTag: 5.5 } });
  assert.equal(kept?.earningsRatio, 5.5);
  const board = parseBoard({
    tiers: [{ id: "50_100", label: "$50,000 to $99,999", min: 50000, max: 99999, entries: [party, gelding] }],
    valueTiers: [{ label: "$50k+", min: 50000, max: null, entries: [party, gelding] }],
    totalEntries: 2,
    valueCount: 2,
  });
  const filly = board?.valueTiers[0]?.entries[0];
  const geld = board?.valueTiers[0]?.entries[1];
  assert.equal(filly?.ownBlackTypeText, "At 3: 3rd Mike Lee S (Sar,rB,7fD)");
  assert.equal(filly?.damBlackTypeText, "At 2: 1st Seeking the Ante S.; 3rd Shesastonecoldfox S");
  assert.equal(filly?.earningsRatio, 5.5);
  assert.equal(filly?.recordLine, "11 sts: 3-5-3");
  assert.equal(filly?.saleRatio, null);
  assert.equal(filly?.standout, true);
  assert.equal(filly?.vetListChecked, false);
  assert.equal(filly?.longLayoff, false);
  assert.equal(filly?.layoffChecked, false);
  assert.equal(sexLine(filly!), "Sex: FILLY — breeding-future prospect.");
  assert.equal(profileHref(filly!), "/h/ff_party");
  assert.equal(filly?.valueEntryId, "value-row-1");
  assert.equal(filly?.briefId, "value-row-1");
  assert.equal(statusTarget(filly!), "value-row-1");
  assert.equal(whyPillsFor(filly!).includes("Dam black type"), true);
  assert.equal(scoutProse(filly!).some((line) => line.startsWith("Dam's record:")), true);
  const watched = parseWatchlist({
    items: [{
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      horseKey: "party-in-the-army|2026-12-20|belmont-park",
      horseName: "Party in the Army",
      raceDate: "2026-12-20",
      raceNumber: 9,
      alertBeforePost: true,
    }],
  });
  assert.equal(watched?.[0]?.postTimeAlert, true);
  assert.equal(watched?.[0]?.id, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  assert.notEqual(watched?.[0]?.entry.id, watched?.[0]?.id);
  const uuidPick = parseEntry({
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    valueEntryId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    horseName: "Party in the Army",
    raceDate: "2026-12-20",
  });
  assert.equal(statusTarget(uuidPick!), "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
  assert.equal(geld?.breeding, "gelding");
  assert.equal(geld?.earningsRatio, null);
  assert.equal(geld?.saleRatio, null);
  assert.equal(geld?.salePriceUsd, 280000);
  assert.equal(board?.standouts.map((entry) => entry.horseName).join(","), "Party in the Army");
  const split = splitBreeding(board!.valueTiers[0].entries);
  assert.deepEqual(split.geldings.map((entry) => entry.horseName), ["Judge Davis"]);
  assert.equal(comparisonChip("Earnings", filly!.earningsUsd, filly!.earningsRatio).includes("5.5× tag"), true);
});

test("a board entry keeps program, post, connections, and a non-claiming race", () => {
  const claiming = parseEntry({
    id: "chiringo",
    horseName: "Chiringo",
    sex: "F",
    trackName: "Oaklawn Park",
    raceNumber: 5,
    raceDate: "2026-12-27",
    claimingPrice: 10000,
    claimingLabel: "CLAIM FOR $10,000",
    isClaiming: true,
    programNumber: "4",
    postPosition: 6,
    jockey: "R. Bejarano",
    trainer: "S. Asmussen",
    owner: { name: "Oaklawn Stable" },
    morningLine: "5-2",
    distance: "6f",
    surface: "Dirt",
    purse: 28000,
    raceConditions: "Claiming",
    raceType: "CLM",
    ownBlackTypeText: "At 3: stakes-placed",
    firstDamText: "Dam's record: stakes winner",
  });
  assert.ok(claiming);
  assert.equal(claiming?.programNumber, "4");
  assert.equal(claiming?.postPosition, "6");
  assert.equal(claiming?.jockey, "R. Bejarano");
  assert.equal(claiming?.trainer, "S. Asmussen");
  assert.equal(claiming?.owner, "Oaklawn Stable");
  assert.equal(claiming?.morningLine, "5-2");
  assert.equal(claiming?.distance, "6f");
  assert.equal(claiming?.surface, "Dirt");
  assert.equal(claiming?.purseUsd, 28000);
  assert.equal(claiming?.conditions, "Claiming");
  assert.equal(claiming?.raceType, "CLM");
  assert.equal(claiming?.isClaiming, true);
  assert.equal(claiming?.ownBlackType, true);
  assert.equal(claiming?.damBlackType, true);
  assert.equal(sexLine(claiming!), "Filly — breeding future");
  const open = parseEntry({
    id: "open-runner",
    horseName: "Open Runner",
    trackName: "Oaklawn Park",
    raceNumber: 6,
    date: "2026-12-27",
    isClaiming: false,
    claimingLabel: "Not a claiming race",
    raceType: "ALW",
  });
  assert.equal(open?.isClaiming, false);
  assert.equal(open?.raceDate, "2026-12-27");
  assert.equal(entryIsClaiming(open!), false);
  assert.equal(entryIsClaiming(claiming!), true);
  const groups = groupByDisplayTier([claiming!, open!]);
  assert.equal(groups.find((tier) => tier.entries.some((entry) => entry.horseName === "Chiringo"))?.label, "$10k–$24k");
  assert.equal(groups.find((tier) => tier.label === "Not a claiming race")?.entries[0]?.horseName, "Open Runner");
  const races = groupByRace([claiming!, open!]);
  assert.equal(races.length, 2);
  assert.equal(races[0]?.track, "Oaklawn Park");
  assert.equal(races[0]?.raceNumber, "5");
});
