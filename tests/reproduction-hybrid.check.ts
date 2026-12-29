import assert from "node:assert/strict";
import test from "node:test";
import {
  barnClientsFrom,
  icsiSessionsFrom,
  matchesServiceFilter,
  readServiceMode,
  serviceBadgeLabel,
  servicePayload,
  withServiceFields,
} from "../src/reproduction/service.ts";

test("missing service mode defaults to in-house", () => {
  assert.equal(readServiceMode(undefined), "in_house");
  assert.equal(readServiceMode("in_house"), "in_house");
  assert.equal(readServiceMode("outsourced"), "outsourced");
  assert.equal(serviceBadgeLabel(undefined, null), "In-house");
});

test("outsourced badges include the clinic or lab name", () => {
  assert.equal(serviceBadgeLabel("outsourced", "North Clinic"), "Outsourced · North Clinic");
  assert.equal(serviceBadgeLabel("outsourced", "  "), "Outsourced");
});

test("service payload clears the provider when work stays in-house", () => {
  assert.deepEqual(
    servicePayload({ serviceMode: "in_house", providerName: "North Clinic", locationName: "At Ranch" }),
    { serviceMode: "in_house", providerName: null, locationName: "At Ranch" },
  );
  assert.deepEqual(
    servicePayload({ serviceMode: "outsourced", providerName: "North Clinic", locationName: "At Clinic" }),
    { serviceMode: "outsourced", providerName: "North Clinic", locationName: "At Clinic" },
  );
});

test("service filter keeps matching mares and treats missing mode as in-house", () => {
  assert.equal(matchesServiceFilter(undefined, "all"), true);
  assert.equal(matchesServiceFilter(undefined, "in_house"), true);
  assert.equal(matchesServiceFilter("outsourced", "in_house"), false);
  assert.equal(matchesServiceFilter("outsourced", "outsourced"), true);
});

test("ICSI session lists accept sessions, items, or snake_case rows", () => {
  const sessions = icsiSessionsFrom({
    sessions: [
      {
        id: "s1",
        donor_mare_name: "Silver Mare",
        stallion_name: "Dash",
        aspiration_date: "2026-12-20",
        clinic_name: "North Clinic",
        lab_name: "North Lab",
        status: "in_lab",
        oocytes_collected: 12,
        oocytes_matured: 9,
        oocytes_cleaved: 6,
        embryos_produced: 3,
        ownership: "client",
        billing_client_id: "c1",
        client_name: "Riley Client",
      },
    ],
  });
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0]?.donorMareName, "Silver Mare");
  assert.equal(sessions[0]?.serviceMode, "outsourced");
  assert.equal(sessions[0]?.providerName, "North Clinic");
  assert.equal(sessions[0]?.oocytesCollected, 12);
  assert.equal(sessions[0]?.billingClientId, "c1");
});

test("Barn Office client lists drop archived rows", () => {
  assert.deepEqual(
    barnClientsFrom({
      clients: [
        { id: "c1", name: "Riley Client" },
        { id: "c2", name: "Old Client", archived: true },
      ],
    }),
    [{ id: "c1", name: "Riley Client", email: "", phone: "", archived: false }],
  );
  assert.deepEqual(barnClientsFrom({}), []);
});

test("service fields read camelCase or snake_case from older payloads", () => {
  assert.deepEqual(withServiceFields({ id: "m1", service_mode: "outsourced", provider_name: "West Lab", location_name: "At Clinic" }), {
    id: "m1",
    service_mode: "outsourced",
    provider_name: "West Lab",
    location_name: "At Clinic",
    serviceMode: "outsourced",
    providerName: "West Lab",
    locationName: "At Clinic",
  });
});
