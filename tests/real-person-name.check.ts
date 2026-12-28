/** Real-person name checks used on signup, onboarding, and profile edit. */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  REAL_PERSON_NAME_MESSAGE,
  isInvalidPersonName,
  personNameApiMessage,
  validateRealPersonName,
} from "../src/realPersonName.ts";

class ApiError extends Error {
  status: number;
  code?: string;
  details: Record<string, unknown>;
  constructor(status: number, message: string, code?: string, details: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const ok = (first: string, last: string) => assert.equal(validateRealPersonName(first, last), null, `${first} ${last}`);
const bad = (first: string, last: string) =>
  assert.equal(validateRealPersonName(first, last), REAL_PERSON_NAME_MESSAGE, `${first} ${last}`);

test("accepts realistic first and last names, including short, accented, and multi-part names", () => {
  ok("Jason", "Berry");
  ok("Colt", "Hunter");
  ok("Chase", "Grant");
  ok("Li", "Wu");
  ok("Ty", "Jo");
  ok("Mary-Jane", "O'Connor");
  ok("José", "García");
  ok("Ana", "De La Cruz");
  ok("John", "Smith Jr.");
  ok("John", "Smith Sr.");
  ok("John", "Smith II");
  ok("John", "Smith III");
  ok("John", "Smith IV");
  ok("Fia", "Farrier");
  ok("Ada", "Lovelace");
  ok("Mia", "Archer");
});

test("rejects fake, placeholder, joke, and racing-term names without needing the blocklist in the message", () => {
  bad("Hip", "Check");
  bad("John", "Doe");
  bad("Jane", "Doe");
  bad("Test", "User");
  bad("Stayblz", "Admin");
  bad("Claim", "Game");
  bad("Fake", "Name");
  bad("Test", "Test");
  bad("Member", "User");
  assert.equal(validateRealPersonName("Hip", "Check"), REAL_PERSON_NAME_MESSAGE);
  assert.doesNotMatch(REAL_PERSON_NAME_MESSAGE, /hip|doe|block/i);
});

test("rejects single-word names, digits, urls, symbols, repeats, mashes, and consonant gibberish", () => {
  bad("Madonna", "");
  bad("", "Berry");
  bad("J", "Berry");
  bad("Jason", "B");
  bad("Jason2", "Berry");
  bad("Jason", "Berry.com");
  bad("jason@stayblz", "Berry");
  bad("Jason", "http://x");
  bad("Jason!", "Berry");
  bad("Jaaaason", "Berry");
  bad("Asdf", "Berry");
  bad("Jason", "Qwerty");
  bad("Zxcv", "Berry");
  bad("Bcdfg", "Hjklm");
  bad("Jason", "Bcdfgh");
});

test("maps backend INVALID_PERSON_NAME and other 400 messages for inline form errors", () => {
  const blocked = new ApiError(400, "Name rejected: Hip Check is on the list.", "INVALID_PERSON_NAME", {
    code: "INVALID_PERSON_NAME",
    error: "Name rejected: Hip Check is on the list.",
  });
  assert.equal(isInvalidPersonName(blocked), true);
  assert.equal(personNameApiMessage(blocked, "fallback"), REAL_PERSON_NAME_MESSAGE);

  const other = new ApiError(400, "Check your name, country, and racing role.", undefined, {
    error: "Check your name, country, and racing role.",
  });
  assert.equal(personNameApiMessage(other, "fallback"), "Check your name, country, and racing role.");
  assert.equal(personNameApiMessage(new Error("Profile could not be saved."), "fallback"), "Profile could not be saved.");
  assert.equal(personNameApiMessage("nope", "Profile could not be saved."), "Profile could not be saved.");
});
