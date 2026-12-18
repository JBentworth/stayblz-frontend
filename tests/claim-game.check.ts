import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CLAIM_GAME_PRICE,
  billingHref,
  comparisonChip,
  groupByDisplayTier,
  parseBoard,
  parseEntry,
  parseReports,
  parseStatus,
  passesFilters,
  profileHref,
  sexLine,
  sortClaimEntries,
  splitBreeding,
  subscriptionPrice,
  DEFAULT_FILTERS,
} from "../src/claim-game/parse.ts";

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

test("$99 a month is the Stayblz subscription price", () => {
  assert.equal(parseStatus(priced)?.complimentary, false);
  assert.equal(parseStatus({ ...priced, complimentary: true })?.complimentary, true);
  assert.equal(parseStatus({ ...priced, hasAccess: false, complimentary: "true" })?.complimentary, true);
  assert.equal(subscriptionPrice(priced), CLAIM_GAME_PRICE);
  assert.equal(subscriptionPrice({ ...priced, priceFormatted: "$99/month", priceCents: null, interval: "" }), "$99/month");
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
  assert.equal(party?.profilePath, "/h/ff_party?promptFollow=1");
  assert.equal(party?.isOptionalClaiming, true);
  assert.equal(board?.standouts[0]?.horseName, "Party in the Army");
  const gelding = board?.tiers[0]?.entries[1];
  assert.equal(gelding?.breeding, "gelding");
  assert.equal(sexLine(gelding!), "Gelding — no breeding future");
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
