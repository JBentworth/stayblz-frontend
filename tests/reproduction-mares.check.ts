import assert from "node:assert/strict";
import { test } from "node:test";
import { marePhotoUrl, myHorseProfilePath } from "../src/reproduction/marePhoto.ts";
import { parseRecipLabel, recipBadge, recipForPregnancy, recipForReminder } from "../src/reproduction/recipLabel.ts";
import type { Mare, Pregnancy, Reminder } from "../src/reproduction/types.ts";

test("mare photos prefer a Reproduction upload, then Inventory, then My Horse", () => {
  assert.equal(
    marePhotoUrl({
      reproPhotoUrl: "data:image/jpeg;base64,abc",
      memberHorseId: "barn-1",
      photoVersion: "v2",
      coverImageId: "cover-9",
    }),
    "data:image/jpeg;base64,abc",
  );
  assert.match(
    marePhotoUrl({ memberHorseId: "barn-1", photoVersion: "v2", coverImageId: "cover-9" }) ?? "",
    /\/api\/inventory-photos\/barn-1\/v2$/,
  );
  assert.equal(marePhotoUrl({ coverImageId: "cover-9" }), "/api/community/media/horse/cover-9");
  assert.equal(marePhotoUrl({}), null);
  assert.equal(myHorseProfilePath("owner-1"), "/community/horses/owner-1");
  assert.equal(myHorseProfilePath(null), null);
});

test("recip labels parse reminder titles and pregnancy carriers", () => {
  assert.equal(parseRecipLabel("Remember Mia Rose — 2nd Pre-Foaling Shot [Recip 573 (#22)]"), "573 (#22)");
  assert.equal(parseRecipLabel("Royal Post — 1st Pre-Foaling Shot [Recip Out]"), "Out");
  assert.equal(recipBadge("573 (#22)"), "Recip: 573 (#22)");
  assert.equal(recipBadge("Recip: B642"), "Recip: B642");

  const pregnancy: Pregnancy = {
    id: "preg-1",
    carryingHorseId: "recip-horse",
    donorHorseId: "dam-horse",
    stallionId: null,
    stallionName: "Open Me a Corona",
    cycleId: null,
    embryoTransferId: null,
    conceptionDate: "2026-03-14",
    expectedFoalingDate: "2027-02-19",
    foalWatchStartDate: "2027-01-30",
    status: "in_foal",
    notes: "",
    createdAt: "2026-03-14T12:00:00.000Z",
    updatedAt: "2026-03-14T12:00:00.000Z",
  };
  const mares: Mare[] = [
    {
      id: "m1",
      memberHorseId: "dam-horse",
      horseName: "Remember Mia Rose",
      ownership: "stable",
      clientName: "",
      ownerHorseId: "owner-dam",
      role: "donor",
      reproductiveStatus: "in_foal",
      recipStatus: null,
      recipSyncDate: null,
      recipNotes: "",
      notes: "",
      createdAt: "2026-03-14T12:00:00.000Z",
      updatedAt: "2026-03-14T12:00:00.000Z",
    },
    {
      id: "m2",
      memberHorseId: "recip-horse",
      horseName: "Recip 573",
      ownership: "stable",
      clientName: "",
      ownerHorseId: null,
      role: "recip",
      reproductiveStatus: "in_foal",
      recipStatus: "pregnant",
      recipSyncDate: null,
      recipNotes: "",
      notes: "",
      createdAt: "2026-03-14T12:00:00.000Z",
      updatedAt: "2026-03-14T12:00:00.000Z",
    },
  ];
  const recip = recipForPregnancy(pregnancy, { mares });
  assert.equal(recip?.horseId, "recip-horse");
  assert.equal(recip?.badge, "Recip: 573");

  const reminder: Reminder = {
    id: "r1",
    memberHorseId: "dam-horse",
    cycleId: null,
    pregnancyId: "preg-1",
    reminderType: "custom",
    title: "Remember Mia Rose — 2nd Pre-Foaling Shot [Recip 573 (#22)]",
    dueAt: "2027-01-07T17:00:00.000Z",
    status: "pending",
    notes: "",
    sentAt: null,
    createdAt: "2026-12-01T12:00:00.000Z",
  };
  const fromReminder = recipForReminder(reminder, { mares, pregnancies: [pregnancy] });
  assert.equal(fromReminder?.badge, "Recip: 573 (#22)");
});
