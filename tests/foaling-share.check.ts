import assert from "node:assert/strict";
import test from "node:test";
import { clientBadgeLabel, mareMatchesOwnership } from "../src/reproduction/ownership.ts";
import { countdownLabel, parseLookup, parseShares, parseTracker, SHARE_TOGGLE_DEFAULTS } from "../src/reproduction/foalingShare.ts";

test("client mares show the owner name on the badge", () => {
  assert.equal(clientBadgeLabel("client", "Luis Gonzalez"), "Client · Luis Gonzalez");
  assert.equal(clientBadgeLabel("client", "  "), "Client Mare");
  assert.equal(clientBadgeLabel("stable", "Luis Gonzalez"), "");
});

test("ownership filter keeps our mares and client mares apart", () => {
  assert.equal(mareMatchesOwnership({ ownership: "client" }, "all"), true);
  assert.equal(mareMatchesOwnership({ ownership: "client" }, "client"), true);
  assert.equal(mareMatchesOwnership({ ownership: "client" }, "stable"), false);
  assert.equal(mareMatchesOwnership({ ownership: "stable" }, "stable"), true);
});

test("share lookup and tracker payloads parse the verified backend shapes", () => {
  const lookup = parseLookup({
    members: [{ kind: "member", id: "u1", clientUserId: "u1", displayName: "Luis Gonzalez", email: "luis@example.com", avatar: null }],
    billingClients: [{ kind: "billing_client", id: "b1", billingClientId: "b1", displayName: "LG Concrete", name: "LG Concrete", email: "" }],
    results: [],
  });
  assert.equal(lookup.results.length, 2);
  assert.equal(lookup.members[0]?.displayName, "Luis Gonzalez");

  const shares = parseShares({
    shares: [{
      id: "share-1",
      clientName: "Luis Gonzalez",
      shareToken: "tokentokentokentokentoken",
      sharePath: "/foaling-tracker/tokentokentokentokentoken",
      active: true,
      mares: [{ mareId: "m1", horseName: "Silver Mare", stallionName: "Dash stallion", dueDate: "2027-02-04" }],
    }],
  });
  assert.equal(shares[0]?.mares[0]?.horseName, "Silver Mare");
  assert.equal(shares[0]?.includePhotoCheckins, true);
  assert.equal(SHARE_TOGGLE_DEFAULTS.includeCameraSnapshots, false);

  const tracker = parseTracker({
    stables: [{
      stableId: "s1",
      stableName: "Supreme Q Racing",
      barnContact: { name: "Jason" },
      note: "Call if the bag fills.",
      mares: [{
        mareId: "m1",
        horseName: "Silver Mare",
        status: "foal_watch",
        stallionName: "Dash stallion",
        day320Date: "2027-01-15",
        expectedFoalingDate: "2027-02-04",
        daysUntilFoaling: 9,
        recipIdentifier: "Recip 573",
        collarNumber: "22",
        photoCheckins: [{ id: "c1", marePhotoUrl: "/mare.jpg", bagPhotoUrl: "/bag.jpg", udderStage: "Full", checkedInAt: "2027-01-20T12:00:00.000Z", notes: "" }],
        reminders: [{ id: "r1", reminderType: "foal_watch", title: "10-day shot", dueAt: "2027-01-25T16:00:00.000Z", status: "pending" }],
        camera: { watchState: "watching", latestFrameUrl: "/frame.jpg", observedAt: "2027-01-20T12:00:00.000Z" },
      }],
    }],
  });
  assert.equal(tracker.stables[0]?.mares[0]?.collarNumber, "22");
  assert.equal(countdownLabel(9), "9 days");
  assert.equal(countdownLabel(0), "Due today");
  assert.equal(countdownLabel(-2), "2 days overdue");
});
