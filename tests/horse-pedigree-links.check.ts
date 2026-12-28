import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveBreed } from "../src/share/horseDisplay.ts";
import { parsePedigreeLinks, pedigreeHorseHref, resolvePedigreeHrefs, safePedigreeHref } from "../src/share/pedigreeLinks.ts";
import { parseHorseSharePayload, previewFromShareId, formfavShareId } from "../src/share/horseLinks.ts";
import { parseHorseHistory } from "../src/share/horseHistory.ts";

test("yard sprints of 440y or shorter read as Quarter Horse; 1,000y does not", () => {
  assert.equal(resolveBreed({ code: "gallops", storedBreed: "", distance: "320m", track: "Los Alamitos" }), "Quarter Horse");
  assert.equal(resolveBreed({ code: "gallops", storedBreed: "Thoroughbred", distance: "440y" }), "Quarter Horse");
  assert.equal(resolveBreed({ code: "gallops", storedBreed: "", distance: "350 yards" }), "Quarter Horse");
  assert.equal(resolveBreed({ code: "gallops", storedBreed: "", distance: "1000y" }), "");
  assert.equal(resolveBreed({ code: "gallops", storedBreed: "", distance: "1,000y" }), "");
  assert.equal(resolveBreed({ code: "gallops", storedBreed: "Thoroughbred", distance: "1000y" }), "");
  assert.equal(resolveBreed({ code: "gallops", storedBreed: "Thoroughbred", distance: "905m" }), "Thoroughbred");
});

test("only internal stallion and horse paths are followed", () => {
  assert.equal(safePedigreeHref("/stallions/s-1"), "/stallions/s-1");
  assert.equal(safePedigreeHref("/h/gallops%7COne%20Sweet%20Jess"), "/h/gallops%7COne%20Sweet%20Jess");
  assert.equal(safePedigreeHref("https://example.com/stallions/s-1"), "");
  assert.equal(safePedigreeHref("//example.com/h/x"), "");
  assert.equal(safePedigreeHref("/admin"), "");
  assert.equal(pedigreeHorseHref("gallops", "Separate Royaltrip"), "/h/gallops%7CSeparate%20Royaltrip");
  assert.equal(pedigreeHorseHref("harness", "Some Pacer"), "/h/harness%7CSome%20Pacer");
  assert.equal(pedigreeHorseHref("gallops", ""), "");
});

test("API pedigreeLinks win when they name the displayed parent; otherwise the parent's horse page", () => {
  const links = parsePedigreeLinks({
    pedigreeLinks: {
      sire: { name: "One Sweet Jess", href: "/stallions/s-1", kind: "stallion", stallionId: "s-1" },
      dam: { name: "Separate Royaltrip", href: "/h/gallops%7CSeparate%20Royaltrip", kind: "horse" },
      damSire: { name: "Separatist", href: "https://evil.example/x", kind: "stallion" },
    },
  });
  assert.ok(links);
  assert.equal(links?.damSire, null);
  const hrefs = resolvePedigreeHrefs({ code: "gallops", sire: "One Sweet Jess", dam: "Separate Royaltrip", damSire: "Separatist", links: [links] });
  assert.deepEqual(hrefs, {
    sire: "/stallions/s-1",
    dam: "/h/gallops%7CSeparate%20Royaltrip",
    damSire: "/h/gallops%7CSeparatist",
  });
  const mismatched = resolvePedigreeHrefs({ code: "gallops", sire: "Other Sire", dam: "", damSire: "", links: [links] });
  assert.deepEqual(mismatched, { sire: "/h/gallops%7COther%20Sire", dam: "", damSire: "" });
  const beforeBackend = resolvePedigreeHrefs({ code: "gallops", sire: "Into Mischief", dam: "Songbird", damSire: "" });
  assert.deepEqual(beforeBackend, { sire: "/h/gallops%7CInto%20Mischief", dam: "/h/gallops%7CSongbird", damSire: "" });
  assert.equal(parsePedigreeLinks({ name: "No links yet" }), null);
});

test("share and history responses carry pedigreeLinks, and an ff_ token keeps its dam sire", () => {
  const id = formfavShareId({ code: "gallops", name: "Test Royal Sweet", sire: "One Sweet Jess", dam: "Separate Royaltrip", damSire: "Separatist" });
  assert.equal(previewFromShareId(id)?.damSire, "Separatist");
  const share = parseHorseSharePayload(id, {
    horse: { id, name: "Test Royal Sweet", sire: "One Sweet Jess" },
    pedigreeLinks: { sire: { name: "One Sweet Jess", href: "/stallions/s-1", kind: "stallion" }, dam: null, damSire: null },
  });
  assert.equal(share?.pedigreeLinks?.sire?.href, "/stallions/s-1");
  const history = parseHorseHistory({
    horse: { name: "Test Royal Sweet" },
    races: [],
    pedigreeLinks: { sire: null, dam: null, damSire: { name: "Separatist", href: "/stallions/s-2", kind: "stallion" } },
  });
  assert.equal(history?.pedigreeLinks?.damSire?.href, "/stallions/s-2");
  assert.equal(parseHorseHistory({ horse: { name: "Test Royal Sweet" }, races: [] })?.pedigreeLinks, null);
});
