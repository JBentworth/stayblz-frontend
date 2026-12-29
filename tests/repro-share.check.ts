import assert from "node:assert/strict";
import test from "node:test";
import { barnClientsFrom } from "../src/reproduction/service.ts";
import {
  defaultShareChannel,
  mergeShareClients,
  preselectShareClient,
  shareConfirmation,
  shareSendBlock,
} from "../src/reproduction/shareQuick.ts";

test("barn client lists keep phone and email for a mare share", () => {
  assert.deepEqual(
    barnClientsFrom({
      clients: [
        { id: "c1", name: "Colton Vantassel", email: "colton@example.test", phone: "8018899586" },
        { id: "c2", name: "Old Client", phone: "555", archived: true },
      ],
    }),
    [{ id: "c1", name: "Colton Vantassel", email: "colton@example.test", phone: "8018899586", archived: false }],
  );
});

test("a mare share defaults to text when a phone exists, otherwise email", () => {
  assert.equal(defaultShareChannel("8018899586", "colton@example.test"), "sms");
  assert.equal(defaultShareChannel("", "colton@example.test"), "email");
  assert.equal(defaultShareChannel("  ", ""), "link");
  assert.equal(shareSendBlock("sms", "", "colton@example.test"), "Add a phone number before sending a text.");
  assert.equal(shareSendBlock("email", "8018899586", ""), "Add an email address before sending an email.");
  assert.equal(shareSendBlock("sms", "8018899586", ""), "");
});

test("the mare owner is preselected from the linked Barn Office client", () => {
  const clients = [
    { id: "c1", name: "Riley Client", email: "riley@example.test", phone: "" },
    { id: "c2", name: "Colton Vantassel", email: "", phone: "8018899586" },
  ];
  assert.equal(preselectShareClient(clients, "c2", "Someone")?.id, "c2");
  assert.equal(preselectShareClient(clients, null, "Riley Client")?.id, "c1");
  assert.equal(preselectShareClient(clients, "missing", "Nobody"), null);
});

test("share confirmation names the channel and destination", () => {
  assert.equal(
    shareConfirmation({
      name: "Colton Vantassel",
      phone: "8018899586",
      email: "",
      sendSms: true,
      sendEmail: false,
      smsSent: true,
      emailSent: false,
    }),
    "Text sent to Colton Vantassel at 8018899586.",
  );
  assert.equal(
    shareConfirmation({
      name: "Riley Client",
      phone: "",
      email: "riley@example.test",
      sendSms: false,
      sendEmail: true,
      smsSent: false,
      emailSent: false,
    }),
    "The update is ready, but the email to Riley Client was not sent.",
  );
});

test("client lists fill missing contact details from the reproduction client list", () => {
  assert.deepEqual(
    mergeShareClients(
      [{ id: "c1", name: "Colton Vantassel", email: "", phone: "" }],
      [{ id: "c1", name: "Colton Vantassel", email: "colton@example.test", phone: "8018899586" }],
    ),
    [{ id: "c1", name: "Colton Vantassel", email: "colton@example.test", phone: "8018899586" }],
  );
});
