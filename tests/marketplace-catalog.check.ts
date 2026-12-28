import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PAPERS_ON_FILE,
  catalogFromListing,
  mediaFromUnknown,
  classifyDocument,
  honestPapersCopy,
  raceHasRecord,
  stripCatalogAppendix,
  writeCatalogAppendix,
  emptyCatalogFacts,
} from "../src/components/marketplace/catalogParse.ts";

test("catalog parser keeps stored pedigree and never invents missing ancestors", () => {
  const catalog = catalogFromListing({
    description: "By Into Mischief out of Leslie's Lady.",
    sire: "Into Mischief",
    dam: "Leslie's Lady",
    damSire: "A.P. Indy",
  });
  assert.equal(catalog.pedigree.sire, "Into Mischief");
  assert.equal(catalog.pedigree.dam, "Leslie's Lady");
  assert.equal(catalog.pedigree.damSire, "A.P. Indy");
  assert.equal(catalog.pedigree.sireSire, "");
  assert.equal(catalog.pedigree.family, "");
});

test("unraced listings stay empty instead of fabricated stats", () => {
  const catalog = catalogFromListing({ description: "A quiet yearling." });
  assert.equal(raceHasRecord(catalog.race), false);
  assert.equal(catalog.race.starts, null);
  assert.equal(catalog.race.wins, null);
  assert.equal(catalog.race.earnings, "");
});

test("repository copy says Registry papers on file and never Verified owner", () => {
  assert.equal(PAPERS_ON_FILE, "Registry papers on file");
  assert.equal(honestPapersCopy("Verified owner"), PAPERS_ON_FILE);
  assert.equal(classifyDocument("Coggins-2026.pdf"), "coggins");
  const catalog = catalogFromListing({
    description: "",
    documents: [{ id: "doc-1", name: "JC-registration.pdf", size: 1200 }],
  });
  assert.equal(catalog.repository.papersOnFile, true);
});

test("catalog appendix round-trips stored facts and stays out of the buyer description", () => {
  const facts = emptyCatalogFacts();
  facts.pedigree.sire = "Into Mischief";
  facts.race.starts = 4;
  facts.race.wins = 1;
  facts.repository.papersOnFile = true;
  const stored = writeCatalogAppendix("A balanced colt.", facts, 2000);
  assert.match(stored, /Stayblz catalog/);
  assert.equal(stripCatalogAppendix(stored), "A balanced colt.");
  const catalog = catalogFromListing({ description: stored });
  assert.equal(catalog.description, "A balanced colt.");
  assert.equal(catalog.pedigree.sire, "Into Mischief");
  assert.equal(catalog.race.starts, 4);
  assert.equal(catalog.repository.papersOnFile, true);
});

test("gallery media collapses a cover photo that repeats photos[0] under another URL form", () => {
  const flyer = "ff82ece5-4a81-4325-b768-1c135a5756d7";
  const pedigree = "552fa830-acba-42c1-9ca0-da555a353a72";
  const media = mediaFromUnknown(
    [
      { id: flyer, url: `/api/public/marketplace/photos/${flyer}` },
      { id: pedigree, url: `/api/public/marketplace/photos/${pedigree}` },
    ],
    `https://stayblz-app.com/api/public/marketplace/photos/${flyer}`,
  );
  assert.equal(media.length, 2);
  assert.deepEqual(
    media.map((item) => item.url),
    [`/api/public/marketplace/photos/${flyer}`, `/api/public/marketplace/photos/${pedigree}`],
  );
  const catalog = catalogFromListing({
    description: "Foal In Utero",
    photoUrl: `https://stayblz-app.com/api/public/marketplace/photos/${flyer}`,
    photos: [
      { id: flyer, url: `/api/public/marketplace/photos/${flyer}` },
      { id: pedigree, url: `/api/public/marketplace/photos/${pedigree}` },
    ],
    media: [
      { id: flyer, url: `/api/public/marketplace/photos/${flyer}` },
      { id: pedigree, url: `/api/public/marketplace/photos/${pedigree}` },
    ],
  });
  assert.equal(catalog.media.length, 2);
});

test("gallery media keeps videos without a poster instead of dropping a blank slot", () => {
  const catalog = catalogFromListing({
    description: "",
    media: [{ id: "vid-1", kind: "video", videoUrl: "/api/marketplace/media/vid-1" }],
  });
  assert.equal(catalog.media.length, 1);
  assert.equal(catalog.media[0]?.kind, "video");
  assert.equal(catalog.media[0]?.videoUrl, "/api/marketplace/media/vid-1");
});
