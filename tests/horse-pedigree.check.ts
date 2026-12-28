import assert from "node:assert/strict";
import test from "node:test";
import { formatHorsePedigree, readHorsePedigree } from "../src/horses/horsePedigree.ts";

test("full pedigree is Sire x Dam (Dam Sire)", () => {
  assert.equal(
    formatHorsePedigree({ sire: "Into Mischief", dam: "Songbird", damSire: "Medaglia d'Oro" }),
    "Into Mischief x Songbird (Medaglia d'Oro)",
  );
});

test("dam sire missing keeps Sire x Dam", () => {
  assert.equal(formatHorsePedigree({ sire: "Into Mischief", dam: "Songbird" }), "Into Mischief x Songbird");
});

test("sire missing uses out of Dam and optional dam sire", () => {
  assert.equal(formatHorsePedigree({ dam: "Songbird", damSire: "Medaglia d'Oro" }), "out of Songbird (Medaglia d'Oro)");
  assert.equal(formatHorsePedigree({ dam: "Songbird" }), "out of Songbird");
});

test("sire only, or sire plus dam sire, stays compact", () => {
  assert.equal(formatHorsePedigree({ sire: "Into Mischief" }), "Into Mischief");
  assert.equal(formatHorsePedigree({ sire: "Into Mischief", damSire: "Medaglia d'Oro" }), "Into Mischief (Medaglia d'Oro)");
});

test("all three missing renders nothing", () => {
  assert.equal(formatHorsePedigree({}), "");
  assert.equal(formatHorsePedigree({ sire: "  ", dam: null, damSire: "Not on file" }), "");
  assert.equal(formatHorsePedigree(null), "");
});

test("reads snake_case, camelCase, broodmare sire, and nested pedigree keys", () => {
  assert.deepEqual(readHorsePedigree({ sire_name: "Tapit", dam_name: "Untouched Talent", dam_sire: "Storm Cat" }), {
    sire: "Tapit",
    dam: "Untouched Talent",
    damSire: "Storm Cat",
  });
  assert.equal(
    formatHorsePedigree({ sireName: "Tapit", damName: "Untouched Talent", broodmareSire: "Storm Cat" }),
    "Tapit x Untouched Talent (Storm Cat)",
  );
  assert.equal(
    formatHorsePedigree({ pedigree: { s: "Tapit", d: "Untouched Talent", ds: "Storm Cat" } }),
    "Tapit x Untouched Talent (Storm Cat)",
  );
  assert.equal(
    formatHorsePedigree({ horse: { sire: "Tapit", dam: "Untouched Talent", damsire: "Storm Cat" } }),
    "Tapit x Untouched Talent (Storm Cat)",
  );
  assert.equal(
    formatHorsePedigree({ broodmare_sire: "Storm Cat", dam: "Untouched Talent", sire: "Tapit" }),
    "Tapit x Untouched Talent (Storm Cat)",
  );
});

test("whitespace, empty markers, and mixed aliases still format cleanly", () => {
  assert.equal(
    formatHorsePedigree({ sire: "  Into   Mischief ", dam: "Songbird", dam_sire: "Medaglia d'Oro" }),
    "Into Mischief x Songbird (Medaglia d'Oro)",
  );
  assert.equal(formatHorsePedigree({ sireName: "Tapit", damName: "Untouched Talent", damSire: "—" }), "Tapit x Untouched Talent");
  assert.equal(formatHorsePedigree({ sire: "Tapit", dam: "Unknown", damSire: "n/a" }), "Tapit");
  assert.equal(formatHorsePedigree({ pedigree: { sireName: "Tapit", dam_name: "Untouched Talent" } }), "Tapit x Untouched Talent");
  assert.equal(formatHorsePedigree({ facts: { sire: "Tapit", dam: "Untouched Talent", broodmare_sire: "Storm Cat" } }), "Tapit x Untouched Talent (Storm Cat)");
});
