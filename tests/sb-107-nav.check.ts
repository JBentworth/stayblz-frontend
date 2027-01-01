import assert from "node:assert/strict";
import test from "node:test";
import { alignedContextId, contextChoices, defaultContextId, stableKind } from "../src/nav/appContext";

const barn = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Supreme Q Racing", role: "owner" as const };
const partnership = { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", name: "Oak Partnership", role: "member" as const };

test("context choices separate Personal, Business, and Partnerships", () => {
  const choices = contextChoices([barn, partnership]);
  assert.equal(choices[0]?.kind, "personal");
  assert.equal(stableKind(barn), "business");
  assert.equal(stableKind(partnership), "partnership");
});

test("casual members stay on Personal until they join a barn", () => {
  assert.equal(defaultContextId("fan", [], ""), "personal");
  assert.equal(defaultContextId("owner", [barn], ""), barn.id);
  // A saved role that is not text must not crash the signed-in shell.
  assert.equal(defaultContextId(7 as unknown as string, [barn], ""), barn.id);
});

test("sidebar context follows the active barn unless Personal is chosen", () => {
  assert.equal(alignedContextId(barn.id, partnership.id, [barn, partnership]), partnership.id);
  assert.equal(alignedContextId("personal", barn.id, [barn, partnership]), "personal");
});
