import assert from "node:assert/strict";
import test from "node:test";
import { inventoryLinkLabel } from "../src/inventory/inventoryLinkLabel.ts";
import {
  allVisibleSelected,
  linkButtonLabel,
  myHorseFilterCounts,
  myHorsesFrom,
  selectableVisibleIds,
  visibleMyHorses,
} from "../src/inventory/myHorsesLink.ts";
import { enrollableMares, isBreedingHorseStatus } from "../src/reproduction/enrollMares.ts";

const horses = myHorsesFrom({
  horses: [
    {
      ownerHorseId: "h-breed",
      name: "Brood Star",
      sex: "Mare",
      breed: "Thoroughbred",
      status: "breeding",
      sire: "Tapit",
      dam: "Stormy Sunday",
      damSire: "Storm Cat",
      alreadyLinked: false,
      linkedMemberHorseId: null,
    },
    {
      ownerHorseId: "h-race",
      name: "Race Mare",
      sex: "mare",
      status: "racing",
      alreadyLinked: false,
    },
    {
      ownerHorseId: "h-train",
      name: "Train Colt",
      sex: "Colt",
      status: "In training",
      alreadyLinked: true,
      linkedMemberHorseId: "inv-1",
    },
    {
      ownerHorseId: "h-rest",
      name: "Rest Mare",
      sex: "Mare",
      status: "resting",
      alreadyLinked: false,
    },
    {
      ownerHorseId: "h-retired",
      name: "Old Mare",
      sex: "Mare",
      status: "retired",
      alreadyLinked: false,
    },
  ],
});

test("my horses picker reads the inventory my-horses payload", () => {
  assert.equal(horses.length, 5);
  assert.equal(horses[0]?.name, "Brood Star");
  assert.equal(horses[2]?.alreadyLinked, true);
});

test("status pills count breeding, racing, training, resting, and retired", () => {
  assert.deepEqual(myHorseFilterCounts(horses), {
    all: 5,
    breeding: 1,
    racing: 1,
    training: 1,
    resting: 1,
    retired: 1,
  });
});

test("search and status filters keep matching horse names", () => {
  assert.deepEqual(
    visibleMyHorses(horses, "breeding", "").map((horse) => horse.name),
    ["Brood Star"],
  );
  assert.deepEqual(
    visibleMyHorses(horses, "all", "mare").map((horse) => horse.name),
    ["Brood Star", "Race Mare", "Rest Mare", "Old Mare"],
  );
});

test("select all visible skips horses already in the workspace", () => {
  const visible = visibleMyHorses(horses, "all", "");
  assert.deepEqual(selectableVisibleIds(visible), ["h-breed", "h-race", "h-rest", "h-retired"]);
  assert.equal(allVisibleSelected(visible, ["h-breed", "h-race", "h-rest", "h-retired"]), true);
  assert.equal(allVisibleSelected(visible, ["h-breed"]), false);
  assert.equal(linkButtonLabel(2, "North Barn"), "Link 2 horses to North Barn");
});

test("stable-owned linked horses say Linked to My horses", () => {
  assert.equal(inventoryLinkLabel({ ownerHorseId: "h1", ownership: "stable" }), "Linked to My horses");
  assert.equal(inventoryLinkLabel({ ownerHorseId: "h1", ownership: "client" }), "Sent by owner");
  assert.equal(inventoryLinkLabel({ ownerHorseId: null, ownership: "client" }), null);
});

test("enroll a mare defaults to breeding mares and can show every mare", () => {
  const barn = [
    { id: "1", horseName: "Brood Star", sex: "Mare", status: "Breeding" },
    { id: "2", horseName: "Race Mare", sex: "Mare", status: "Active" },
    { id: "3", horseName: "Rest Mare", sex: "Mare", status: "Resting" },
    { id: "4", horseName: "Barn Stallion", sex: "Stallion", status: "Breeding" },
    { id: "5", horseName: "Enrolled Mare", sex: "Mare", status: "Breeding" },
    { id: "6", horseName: "Unknown sex", sex: "", status: "breeding" },
  ];
  const enrolled = new Set(["5"]);
  assert.equal(isBreedingHorseStatus("Breeding"), true);
  assert.deepEqual(
    enrollableMares(barn, enrolled, false).map((horse) => horse.horseName),
    ["Brood Star", "Unknown sex"],
  );
  assert.deepEqual(
    enrollableMares(barn, enrolled, true).map((horse) => horse.horseName),
    ["Brood Star", "Race Mare", "Rest Mare", "Unknown sex"],
  );
});
