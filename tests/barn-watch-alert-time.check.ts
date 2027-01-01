import assert from "node:assert/strict";
import { test } from "node:test";
import { formatAlertTimes } from "../src/barn-watch/alertTime.ts";

test("alert times use the viewer zone and add barn time when the zones differ", () => {
  const iso = "2027-01-01T14:35:00.000Z";
  const same = formatAlertTimes(iso, "America/Denver", "America/Denver");
  assert.equal(same.viewer, "7:35 AM MT");
  assert.equal(same.differs, false);
  assert.equal(same.barn, "");

  const other = formatAlertTimes(iso, "America/Denver", "America/New_York");
  assert.equal(other.viewer, "9:35 AM ET");
  assert.equal(other.differs, true);
  assert.equal(other.barn, "7:35 AM MT");
});

test("DST spring-forward keeps barn-local labels on both sides of the gap", () => {
  const before = formatAlertTimes("2027-03-14T08:30:00.000Z", "America/Denver", "America/Denver");
  const after = formatAlertTimes("2027-03-14T09:30:00.000Z", "America/Denver", "Pacific/Honolulu");
  assert.equal(before.viewer, "1:30 AM MT");
  assert.equal(after.barn, "3:30 AM MT");
  assert.equal(after.viewer, "11:30 PM HST");
});
