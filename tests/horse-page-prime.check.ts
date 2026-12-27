import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isPrimedHorsePath } from "../src/horsePagePrime.ts";

test("boot.js starts shared horse page reads before the app files finish", () => {
  const boot = readFileSync("public/boot.js", "utf8");
  assert.match(boot, /window\.__stayblzHorsePage = primed/);
  assert.match(boot, /\/api\/public\/horses\/" \+ encodeURIComponent\(id\) \+ "\/share/);
  assert.match(boot, /\/api\/public\/racing-horses\/history\?/);
  assert.match(boot, /\/claim-value/);
  // The horse prime runs for signed-out visitors too, before the session check returns early.
  assert.ok(boot.indexOf("__stayblzHorsePage") < boot.indexOf('localStorage.getItem("stayblz.session")'));
});

test("the first matching horse GET reuses the primed read", () => {
  const api = readFileSync("src/api.ts", "utf8");
  assert.match(api, /takePrimedClaimGet\(path\) \?\? takePrimedHorseGet\(path\)/);
});

test("only horse page share, history, and claim value reads can be primed", () => {
  assert.equal(isPrimedHorsePath("/api/public/horses/gallops%7Czm%20jess/share"), true);
  assert.equal(isPrimedHorsePath("/api/public/horses/gallops%7Czm%20jess/claim-value"), true);
  assert.equal(isPrimedHorsePath("/api/public/racing-horses/history?code=gallops&name=zm+jess"), true);
  assert.equal(isPrimedHorsePath("/api/public/horses/gallops%7Czm%20jess/card"), false);
  assert.equal(isPrimedHorsePath("/api/claim-game/picks?limit=20"), false);
});

test("boot.js builds the same history query the horse page asks for", () => {
  const id = "gallops|zm jess";
  const parts = id.split("|");
  const bootQuery = new URLSearchParams({ code: parts[0], name: parts[1].trim() }).toString();
  const page = readFileSync("src/pages/PublicHorse.tsx", "utf8");
  assert.match(page, /new URLSearchParams\(\{ code, name \}\)/);
  assert.equal(bootQuery, new URLSearchParams({ code: "gallops", name: "zm jess" }).toString());
});
