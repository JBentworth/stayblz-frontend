import assert from "node:assert/strict";
import test from "node:test";
import { mareCardSummary, mareInFoalTo } from "../src/reproduction/dates.ts";
import {
  actualStallionName,
  exactStallionMatch,
  filterStallionChoices,
  mergeStallionChoices,
  stallionPayload,
  type StallionChoice,
} from "../src/reproduction/stallionName.ts";
import type { Mare } from "../src/reproduction/types.ts";

const stable: StallionChoice[] = [
  { id: "stallion-1", name: "Dash Ta Fame", farm: "North Farm", source: "stable" },
  { id: "stallion-2", name: "Favorite Cartel", farm: "West Farm", source: "stable" },
];
const directory: StallionChoice[] = [
  { id: "stallion-1", name: "Dash Ta Fame", farm: "North Farm", source: "directory" },
  { id: "dir-9", name: "Flying Cowboy 123", farm: "South Farm", source: "directory" },
];

const mare: Mare = {
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  memberHorseId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  horseName: "Silver Mare",
  ownership: "stable",
  clientName: "",
  ownerHorseId: null,
  role: "broodmare",
  reproductiveStatus: "in_foal",
  recipStatus: null,
  recipSyncDate: null,
  recipNotes: "",
  notes: "",
  createdAt: "2026-12-01T12:00:00.000Z",
  updatedAt: "2026-12-20T12:00:00.000Z",
};

test("placeholder stallion labels are not treated as a real name", () => {
  assert.equal(actualStallionName("External stallion"), "");
  assert.equal(actualStallionName("External or not listed"), "");
  assert.equal(actualStallionName("  Dash Ta Fame  "), "Dash Ta Fame");
});

test("picking a Stayblz stallion saves both id and the real name", () => {
  assert.deepEqual(stallionPayload("stallion-1", "Dash Ta Fame"), {
    stallionId: "stallion-1",
    stallionName: "Dash Ta Fame",
  });
});

test("typing an outside stallion saves the typed name with a null id", () => {
  assert.deepEqual(stallionPayload("", "Flying Cowboy 123"), {
    stallionId: null,
    stallionName: "Flying Cowboy 123",
  });
  assert.deepEqual(stallionPayload(null, "External stallion"), {
    stallionId: null,
    stallionName: "",
  });
});

test("suggestions merge stable and directory stallions without duplicates", () => {
  const merged = mergeStallionChoices([stable, directory]);
  assert.deepEqual(merged.map((item) => item.id), ["stallion-1", "stallion-2", "dir-9"]);
  assert.deepEqual(filterStallionChoices("fly", merged).map((item) => item.name), ["Flying Cowboy 123"]);
  assert.equal(exactStallionMatch("dash ta fame", merged)?.id, "stallion-1");
});

test("mare cards show the real stallion name instead of External stallion", () => {
  assert.equal(mareInFoalTo({ ...mare, inFoalTo: "External stallion" }), "");
  assert.deepEqual(
    mareCardSummary({ ...mare, inFoalTo: "External stallion", breedDates: ["2026-03-01"], expectedFoalingDate: "2027-02-04" }),
    ["Stallion not set yet", "Bred Mar 1, 2026", "Due Feb 4, 2027"],
  );
  assert.deepEqual(
    mareCardSummary({ ...mare, inFoalTo: "Favorite Cartel", breedDates: ["2026-03-01"], expectedFoalingDate: "2027-02-04" }),
    ["In foal to Favorite Cartel", "Bred Mar 1, 2026", "Due Feb 4, 2027"],
  );
});
