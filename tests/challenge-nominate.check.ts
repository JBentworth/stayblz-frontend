import assert from "node:assert/strict";
import { test } from "node:test";
import { mockNominationCatalog } from "../src/challenge/mockStage3.ts";
import { matchCatalogHorse, matchCatalogSlot, nominatePath, parseNominateQuery } from "../src/challenge/nominateQuery.ts";

test("nominate query reads horseId, sireSlotId, and role or type", () => {
  const query = parseNominateQuery(
    new URLSearchParams("horseId=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa&sireSlotId=11111111-1111-4111-8111-111111111111&role=offspring"),
  );
  assert.equal(query.horseId, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  assert.equal(query.sireSlotId, "11111111-1111-4111-8111-111111111111");
  assert.equal(query.kind, "offspring");

  const stallion = parseNominateQuery(new URLSearchParams("type=stallion&stallionName=First%20Moonflash"));
  assert.equal(stallion.kind, "stallion_slot");
  assert.equal(stallion.stallionName, "First Moonflash");
});

test("nominate path keeps the horse and sire slot on the query string", () => {
  assert.equal(
    nominatePath({
      horseId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      sireSlotId: "11111111-1111-4111-8111-111111111111",
      kind: "offspring",
    }),
    "/challenge/nominate?horseId=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa&sireSlotId=11111111-1111-4111-8111-111111111111&role=offspring",
  );
});

test("catalog matching finds a horse by id or name and a sire slot by stallion name", () => {
  const catalog = mockNominationCatalog("2026-Q4");
  const byId = matchCatalogHorse(catalog, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
  assert.equal(byId?.horseName, "Jess A Cartel");
  const byName = matchCatalogHorse(catalog, "missing-id", "Moonflash Jewel");
  assert.equal(byName?.horseId, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  assert.equal(matchCatalogHorse(catalog, "unknown-horse"), null);
  const slot = matchCatalogSlot(catalog, null, "First Moonflash");
  assert.equal(slot?.sireSlotId, "11111111-1111-4111-8111-111111111111");
  const nominated = matchCatalogHorse(catalog, "cccccccc-cccc-4ccc-8ccc-cccccccccccc");
  assert.equal(nominated?.alreadyNominated, true);
});
