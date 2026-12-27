/** Immediate signup session vs the legacy verification reply. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { immediateSignupUser, signupLanding, signupProfileComplete } from "../src/components/auth/signup.ts";
import type { User } from "../src/types.ts";

const fresh: User = {
  id: "member-new",
  username: "mia@example.test",
  displayName: "Mia Archer",
  role: "member",
  email: "mia@example.test",
  emailVerified: true,
  profile: { firstName: "Mia", lastName: "Archer", country: "", racingRole: "" },
};

const ready: User = {
  ...fresh,
  profile: { firstName: "Mia", lastName: "Archer", country: "US", racingRole: "fan" },
};

test("requiresVerification true stays on the inbox path even if a user is present", () => {
  assert.equal(immediateSignupUser({ requiresVerification: true, user: fresh }), null);
});

test("requiresVerification false with a user is an immediate session", () => {
  assert.equal(immediateSignupUser({ requiresVerification: false, user: fresh })?.id, "member-new");
});

test("requiresVerification false without a user is not a session", () => {
  assert.equal(immediateSignupUser({ requiresVerification: false }), null);
  assert.equal(immediateSignupUser({ requiresVerification: false, user: { ...fresh, id: "" } }), null);
});

test("a new account with no saved page lands on /welcome", () => {
  assert.equal(signupProfileComplete(fresh), false);
  assert.equal(signupLanding("/dashboard", fresh), "/welcome");
});

test("a saved destination wins over /welcome and /dashboard", () => {
  assert.equal(signupLanding("/account", fresh), "/account");
  assert.equal(signupLanding("/tv", ready), "/tv");
});

test("a complete profile with no saved page lands on /dashboard", () => {
  assert.equal(signupProfileComplete(ready), true);
  assert.equal(signupLanding("/dashboard", ready), "/dashboard");
});
