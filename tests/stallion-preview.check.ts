import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  clearStallionPreviewCache,
  profileFromCard,
  readStallionPreview,
  rememberStallionCard,
  STALLION_PREVIEW_TTL_MS,
} from "../src/components/stallions/stallionPreview.ts";
import type { StallionCard } from "../src/components/stallions/types.ts";

const card = (extra: Partial<StallionCard> = {}): StallionCard => ({
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  name: "Ledger Line",
  breed: "thoroughbred",
  foaled: 2017,
  color: "Bay",
  heightIn: 65,
  country: "US",
  sire: "Northern Ledger",
  dam: "Quiet Line",
  damSire: "Big Sire",
  farm: "Hillcrest Farm",
  location: "Versailles, Kentucky",
  region: "US-KY",
  seasonYear: 2026,
  fee: 750000,
  feeCurrency: "USD",
  feeTerms: "live_foal",
  availability: "open",
  methods: ["live_cover"],
  firstSeason: 2022,
  ownerName: "Olive Owner",
  raceRecord: { starts: 12, wins: 5 },
  featured: false,
  saves: 3,
  saved: false,
  mine: false,
  status: "published",
  cover: { id: "p1", kind: "photo", poster: false },
  photoCount: 2,
  videoCount: 0,
  publishedAt: "2026-11-20T12:00:00Z",
  updatedAt: "2026-11-21T12:00:00Z",
  ...extra,
});

beforeEach(() => {
  clearStallionPreviewCache();
});

test("a directory card becomes a stallion hero with name, fee, pedigree, farm, breed, and photo", () => {
  const preview = profileFromCard(card());
  assert.equal(preview.name, "Ledger Line");
  assert.equal(preview.fee, 750000);
  assert.equal(preview.breed, "thoroughbred");
  assert.equal(preview.farm, "Hillcrest Farm");
  assert.equal(preview.location, "Versailles, Kentucky");
  assert.deepEqual(preview.pedigree, { s: "Northern Ledger", d: "Quiet Line", ds: "Big Sire" });
  assert.equal(preview.media[0]?.id, "p1");
  assert.equal(preview.inquiriesOpen, true);
  assert.deepEqual(preview.highlights, []);
  assert.deepEqual(preview.documents, []);
});

test("router state and the in-memory card cache both seed the stallion preview", () => {
  const summary = card();
  assert.equal(readStallionPreview(summary.id), null);
  assert.equal(readStallionPreview(summary.id, { stallionPreview: summary })?.name, "Ledger Line");
  rememberStallionCard(summary);
  assert.equal(readStallionPreview(summary.id)?.location, "Versailles, Kentucky");
  assert.equal(readStallionPreview("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", { stallionPreview: summary }), null);
});

test("the preview cache TTL is short so a later open still refreshes", () => {
  assert.equal(STALLION_PREVIEW_TTL_MS, 30_000);
});
