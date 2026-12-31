import assert from "node:assert/strict";
import { test } from "node:test";
import { dedupeCalendarItems, dedupeScheduleItems, stakeNameKey } from "../src/nominations/calendarDedupe.ts";
import type { ScheduleItem } from "../src/nominations/api.ts";
import type { CalItem } from "../src/nominations/MonthBoard.tsx";
import { photoCreditName, preferredStallionPhotoUrl, cspSafeImage } from "../src/components/stallions/photo.ts";
import { parseWeeklyPicks, scoutProse, sentenceCaseProse, whyPillsFor } from "../src/claim-game/picks.ts";
import { parseEntry, valueChips } from "../src/claim-game/parse.ts";

const cal = (partial: Partial<CalItem> & Pick<CalItem, "key" | "title" | "detail" | "dueOn">): CalItem => ({
  href: `/nominations/races/${partial.key}`,
  kind: "deadline",
  ...partial,
});

test("calendar dedupe keeps one stake per date and prefers the fee line", () => {
  const rows = dedupeCalendarItems([
    cal({
      key: "year",
      dueOn: "2026-12-21",
      title: "2027 New Mexican Spring Futurity (RG2)",
      detail: "Nomination",
    }),
    cal({
      key: "plain",
      dueOn: "2026-12-21",
      title: "New Mexican Spring Futurity (RG2)",
      detail: "$800 on or before December 21, 2026",
    }),
    cal({
      key: "later",
      dueOn: "2027-02-08",
      title: "New Mexican Spring Futurity (RG2)",
      detail: "$1,000 on or before February 8, 2027",
    }),
    cal({
      key: "supp",
      dueOn: "2026-12-21",
      title: "West Texas Derby (G3)",
      detail: "Supplemental nominations by December 31, 2026: $3,000 plus remaining trial fee",
    }),
    cal({
      key: "nom",
      dueOn: "2026-12-21",
      title: "West Texas Derby (G3)",
      detail: "$600 on or before 2026-12-07",
    }),
  ]);
  assert.equal(stakeNameKey("2027 New Mexican Spring Futurity (RG2)"), "new mexican spring futurity (rg2)");
  assert.equal(rows.length, 4);
  const futurity = rows.find((row) => row.dueOn === "2026-12-21" && stakeNameKey(row.title).includes("new mexican"));
  assert.equal(futurity?.title, "New Mexican Spring Futurity (RG2)");
  assert.equal(futurity?.detail, "$800 on or before December 21, 2026");
  assert.equal(rows.filter((row) => stakeNameKey(row.title).includes("west texas")).length, 2);
  assert.equal(rows.some((row) => row.dueOn === "2027-02-08"), true);
});

function schedule(partial: Partial<ScheduleItem> & Pick<ScheduleItem, "raceName" | "label" | "dueOn" | "deadlineId">): ScheduleItem {
  return {
    horseId: "horse-1",
    horseName: "Demo Foal",
    expectedFoal: false,
    damName: "",
    foalYear: null,
    ageBand: "foal",
    raceId: partial.deadlineId,
    trackName: "Sunland Park",
    breed: "quarter_horse",
    amountCents: null,
    payeeName: "",
    paymentUrl: null,
    howToPay: "",
    paymentStatus: "unpaid",
    seedOnly: false,
    formUrl: "",
    payable: true,
    closedLabel: "",
    grouped: false,
    passed: false,
    eligibleHorses: [],
    horseCount: 1,
    eventKind: "deadline",
    ...partial,
  };
}

test("upcoming deadlines collapse a year-prefixed copy of the same horse stake", () => {
  const rows = dedupeScheduleItems([
    schedule({
      deadlineId: "a",
      raceName: "2027 New Mexican Spring Futurity (RG2)",
      label: "Nomination",
      dueOn: "2026-12-21",
    }),
    schedule({
      deadlineId: "b",
      raceName: "New Mexican Spring Futurity (RG2)",
      label: "$800 on or before December 21, 2026",
      dueOn: "2026-12-21",
      amountCents: 80000,
    }),
    schedule({
      deadlineId: "c",
      raceName: "West Texas Derby (G3)",
      label: "Supplemental nominations by December 31, 2026: $3,000 plus remaining trial fee",
      dueOn: "2026-12-31",
      amountCents: 300000,
    }),
  ]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0]?.raceName, "New Mexican Spring Futurity (RG2)");
  assert.equal(rows[0]?.amountCents, 80000);
  assert.equal(rows[1]?.raceName, "West Texas Derby (G3)");
});

test("photo credit never doubles a stored Photo prefix", () => {
  assert.equal(photoCreditName({ credit: "Photo: Lazy E Ranch", source: "farm" }), "Lazy E Ranch");
  assert.equal(photoCreditName({ credit: "Photo: Photo: Spendthrift Farm", source: "farm" }), "Spendthrift Farm");
  assert.equal(photoCreditName({ credit: "WinStar Farm", source: "farm" }), "WinStar Farm");
  assert.equal(photoCreditName({ credit: "", source: "farm" }), "farm");
});

test("stallion photos prefer a stored Supabase copy and allow https farm hosts", () => {
  const stored = "https://sxeienenawvnysnrtgyd.supabase.co/storage/v1/object/public/stallion-photos/abc.jpg";
  const farm = "https://static.wixstatic.com/media/kiss.png";
  const rockridge = "https://rockridgestud.com/messier/images/right-photo.jpg";
  assert.equal(cspSafeImage(farm), farm);
  assert.equal(cspSafeImage(rockridge), rockridge);
  assert.equal(cspSafeImage("http://rockridgestud.com/messier/images/right-photo.jpg"), null);
  assert.equal(cspSafeImage(stored), stored);
  assert.equal(
    preferredStallionPhotoUrl({
      photoUrl: farm,
      photo: { url: farm, credit: "Photo: Scarlett Hill Farm", licenseUrl: "", pageUrl: "", source: "farm" },
    }),
    farm,
  );
  assert.equal(
    preferredStallionPhotoUrl({
      photoUrl: stored,
      photo: { url: farm, credit: "Photo: Lazy E Ranch", licenseUrl: "", pageUrl: "", source: "farm" },
    }),
    stored,
  );
});

test("claim pills and sale chips omit a $0 past sale", () => {
  const entry = parseEntry({
    id: "entry-zero",
    horseName: "Zero Sale",
    salePriceUsd: 0,
    whyPills: ["Sold $0", "Dam black type"],
  });
  assert.ok(entry);
  assert.equal(whyPillsFor(entry!).includes("Sold $0"), false);
  assert.equal(whyPillsFor(entry!).includes("Dam black type"), true);
  assert.equal(valueChips(entry!).some((chip) => chip.label.startsWith("Sale")), false);
});

test("why-claim prose capitalizes sentences and hides a $0 sale", () => {
  assert.equal(
    sentenceCaseProse("the dam has a black-type record. a past auction sale was $0. the start is at Belmont Park."),
    "The dam has a black-type record. The start is at Belmont Park.",
  );
  assert.equal(
    sentenceCaseProse("Elba I. is entered in the next claiming race."),
    "Elba I. is entered in the next claiming race.",
  );
  assert.equal(
    sentenceCaseProse("Dr. smith saddled the horse. mr. jones claimed it."),
    "Dr. smith saddled the horse. Mr. jones claimed it.",
  );
  assert.equal(sentenceCaseProse("the start is at St. louis."), "The start is at St. louis.");
  const entry = parseEntry({
    id: "entry-zero-prose",
    horseName: "Zero Sale",
    whySummary: "the horse earned 3× the tag. a past auction sale was $0.",
    salePriceUsd: 0,
  });
  assert.ok(entry);
  const prose = scoutProse(entry!);
  assert.equal(prose.some((line) => /\$0/.test(line)), false);
  assert.equal(prose.some((line) => /^The horse earned/.test(line)), true);
});

test("weekly picks read generatedAt, exactMatchCount, and missing nearMisses", () => {
  const parsed = parseWeeklyPicks(
    {
      generatedAt: "2026-12-21T14:00:00.000Z",
      exactMatchCount: 1,
      picks: [{ id: "exact-1", horseName: "Exact Prospect", matchType: "exact" }],
    },
    parseEntry,
  );
  assert.ok(parsed);
  assert.equal(parsed!.updatedAt, "2026-12-21T14:00:00.000Z");
  assert.equal(parsed!.exactCount, 1);
  assert.deepEqual(parsed!.nearMisses, []);
});
