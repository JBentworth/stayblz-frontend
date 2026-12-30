import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogLinked, catalogPageUrl } from "../src/horses/careerSummary.ts";
import {
  catalogHitConfirmed,
  catalogHitFrom,
  confirmedCatalogHits,
  confirmedCatalogSuggestion,
  suggestionsFrom,
} from "../src/components/auction/saleCatalog.ts";

test("a catalog link needs a stored flag or an https catalog URL", () => {
  assert.equal(catalogLinked(true), true);
  assert.equal(catalogLinked(false), false);
  assert.equal(catalogLinked({ sale: "Keeneland", hip: "214" }), false);
  assert.equal(catalogLinked({ url: "https://www.keeneland.com/sales/catalog/2016/214", sale: "Keeneland", hip: "214" }), true);
  assert.equal(catalogPageUrl({ url: "https://www.keeneland.com/sales/catalog/2016/214" }), "https://www.keeneland.com/sales/catalog/2016/214");
  assert.equal(catalogPageUrl(true), "");
});

test("search hits show only identity-exact pages that can open", () => {
  const exact = catalogHitFrom({
    identity: "exact",
    displayName: "Shanghai Tariff",
    hip: "214",
    sale: "Keeneland September",
    hipIndexId: "hip-214",
    sire: "Shanghai Bobby",
    dam: "Tariff",
  });
  const suggested = catalogHitFrom({
    identity: "suggested",
    displayName: "Shanghai Bobby – Tariff",
    hip: "12",
    sale: "Keeneland September",
    hipIndexId: "hip-12",
    sire: "Shanghai Bobby",
    dam: "Tariff",
  });
  assert.ok(exact);
  assert.ok(suggested);
  assert.equal(catalogHitConfirmed(exact!), true);
  assert.equal(catalogHitConfirmed(suggested!), false);
  assert.deepEqual(confirmedCatalogHits([exact!, suggested!]).map((hit) => hit.hip), ["214"]);
});

test("profile catalog rows show only confirmed or identity-exact stored matches", () => {
  const rows = suggestionsFrom({
    suggestions: [
      { hipIndexId: "hip-a", sire: "Shanghai Bobby", dam: "Tariff", sale: "Keeneland", hip: "214", status: "suggested" },
      { hipIndexId: "hip-b", sire: "Shanghai Bobby", dam: "Tariff", sale: "Keeneland", hip: "214", status: "confirmed" },
      { hipIndexId: "hip-c", sire: "Shanghai Bobby", dam: "Tariff", sale: "Keeneland", hip: "88", status: "suggested", identity: "exact" },
      { hipIndexId: "hip-d", sire: "Shanghai Bobby", dam: "Tariff", sale: "Keeneland", hip: "9", status: "dismissed", identity: "exact" },
    ],
  });
  assert.deepEqual(rows.filter(confirmedCatalogSuggestion).map((row) => row.id), ["hip-b", "hip-c"]);
});
