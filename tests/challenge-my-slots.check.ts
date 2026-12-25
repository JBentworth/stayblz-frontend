import assert from "node:assert/strict";
import { test } from "node:test";
import { mockNominationCatalog } from "../src/challenge/mockStage3.ts";
import { emptyMySlots, mySlotsFromLiveRead } from "../src/challenge/mySlots.ts";

test("live my-slots 404 or failure returns no slots and does not leak the nomination catalog", () => {
  const catalog = mockNominationCatalog("2027-Q1");
  assert.ok(catalog.slots.length > 0);

  const missing = mySlotsFromLiveRead({ ok: false });
  assert.deepEqual(missing, emptyMySlots());
  assert.equal(missing.slots.length, 0);
  for (const slot of catalog.slots) {
    assert.equal(
      missing.slots.some((row) => row.stallionName === slot.stallionName || row.slotId === slot.sireSlotId),
      false,
    );
  }
});

test("successful my-slots payload keeps only the caller's parsed slots", () => {
  const parsed = mySlotsFromLiveRead({
    ok: true,
    body: {
      slots: [
        {
          slotId: "slot-mine",
          slotNumber: 4,
          stallionName: "Mine Only",
          equibaseSireId: "QH-1",
          breed: "QH",
          wave: "early_founding",
          lockedRenewalFee: 500,
          maresBred: 12,
          swapsUsed: 0,
          swapsAllowed: 1,
          status: "active",
        },
      ],
    },
  });
  assert.equal(parsed.slots.length, 1);
  assert.equal(parsed.slots[0]?.stallionName, "Mine Only");
});

test("empty or malformed my-slots body stays empty instead of inventing catalog slots", () => {
  assert.deepEqual(mySlotsFromLiveRead({ ok: true, body: null }), emptyMySlots());
  assert.deepEqual(mySlotsFromLiveRead({ ok: true, body: {} }), emptyMySlots());
  assert.deepEqual(mySlotsFromLiveRead({ ok: true, body: { slots: [] } }), emptyMySlots());
});
