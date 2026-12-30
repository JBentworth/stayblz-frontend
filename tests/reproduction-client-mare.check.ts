import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clientMareDraftError,
  clientMareEnrollBody,
  clientMareInventoryBody,
  enrollExistingMareBody,
  inventoryItemId,
  marePickerLabel,
  unenrolledInventoryMares,
} from "../src/reproduction/clientMare.ts";
import { withInventoryNumbers } from "../src/inventory/horseEditorPayload.ts";

test("client mare inventory payload sends numeric age and saddlecloth", () => {
  const body = clientMareInventoryBody({
    horseName: "  Daisy  ",
    clientName: " Riley Client ",
    billingClientId: "c1",
    stableName: "Supreme Q Racing",
    acquiredAt: "2026-12-29",
  });
  assert.equal(body.horseName, "Daisy");
  assert.equal(body.sex, "Mare");
  assert.equal(body.ownership, "client");
  assert.equal(body.clientName, "Riley Client");
  assert.equal(body.billingClientId, "c1");
  assert.equal(body.age, 0);
  assert.equal(body.saddlecloth, 0);
  assert.equal(typeof body.age, "number");
  assert.equal(typeof body.saddlecloth, "number");
});

test("client mare enroll payload keeps Barn Office client ownership", () => {
  assert.deepEqual(
    clientMareEnrollBody({ memberHorseId: "h1", billingClientId: "c1", clientName: "Riley Client" }),
    {
      memberHorseId: "h1",
      role: "broodmare",
      ownership: "client",
      billingClientId: "c1",
      clientName: "Riley Client",
      serviceMode: "in_house",
      providerName: null,
      locationName: "At Ranch",
    },
  );
});

test("existing inventory mares enroll with their saved ownership and client", () => {
  assert.equal(enrollExistingMareBody({ id: "h2", horseName: "Barn Mare", sex: "Mare", ownership: "stable" }).ownership, "stable");
  assert.deepEqual(
    enrollExistingMareBody({
      id: "h3",
      horseName: "Client Mare",
      sex: "Mare",
      ownership: "client",
      clientName: "Riley Client",
      billingClientId: "c1",
    }),
    {
      memberHorseId: "h3",
      role: "broodmare",
      ownership: "client",
      billingClientId: "c1",
      clientName: "Riley Client",
      serviceMode: "in_house",
      providerName: null,
      locationName: "At Ranch",
    },
  );
});

test("picker labels put the client name beside client mares", () => {
  assert.equal(marePickerLabel("Silver Mare", "client", "Riley Client"), "Silver Mare · Riley Client");
  assert.equal(marePickerLabel("Barn Mare", "stable", ""), "Barn Mare");
  assert.equal(marePickerLabel("Open Mare", "client", ""), "Open Mare");
});

test("unenrolled inventory mares include Active mares added from Horses", () => {
  const barn = [
    { id: "enrolled", horseName: "Silver Mare", sex: "Mare", status: "Breeding" },
    { id: "active", horseName: "Daisy", sex: "Mare", status: "Active", ownership: "client", clientName: "Riley Client" },
    { id: "gelding", horseName: "Buddy", sex: "Gelding", status: "Active" },
  ];
  assert.deepEqual(
    unenrolledInventoryMares(barn, ["enrolled"]).map((horse) => horse.id),
    ["active"],
  );
});

test("inventory create responses expose the new horse id", () => {
  assert.equal(inventoryItemId({ item: { id: "new-horse" } }), "new-horse");
  assert.equal(inventoryItemId({ id: "flat-id" }), "flat-id");
  assert.equal(inventoryItemId({}), "");
});

test("client mare draft needs a name and a client", () => {
  assert.equal(clientMareDraftError({ horseName: "", clientName: "Riley", billingClientId: "" }), "Enter the mare's name.");
  assert.equal(clientMareDraftError({ horseName: "Daisy", clientName: "", billingClientId: "" }), "Choose a Barn Office client, or type the client's name.");
  assert.equal(clientMareDraftError({ horseName: "Daisy", clientName: "", billingClientId: "c1" }), "");
  assert.equal(
    clientMareDraftError({ horseName: "Daisy", clientName: "Riley Client", billingClientId: "" }, { requireBillingClient: true }),
    "Choose the Barn Office client who will be billed.",
  );
});

test("HorseEditor billing and team-member saves keep numeric age and saddlecloth", () => {
  const raw = { horseName: "Daisy", age: "", saddlecloth: "", ownership: "client", billingClientId: "c1" };
  const numbered = withInventoryNumbers(raw);
  const billing = { ...numbered, billingClientId: "c1", clientName: "Riley Client", clientUserId: null };
  const member = { ...numbered, clientName: "Ada Owner", billingClientId: null };
  assert.equal(billing.age, 0);
  assert.equal(billing.saddlecloth, 0);
  assert.equal(member.age, 0);
  assert.equal(member.saddlecloth, 0);
  assert.equal(typeof billing.age, "number");
  assert.equal(typeof member.saddlecloth, "number");
});
