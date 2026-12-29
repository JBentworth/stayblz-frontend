import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { paperTicketCoachOpen } from "../src/paper-tickets/access.ts";
import { MODULE_DISCLAIMER } from "../src/paper-tickets/copy.ts";
import { evLabel, moneyFromCents, pctFromProb, roiLabel } from "../src/paper-tickets/format.ts";
import { parseAnalyze, parseRace, parseStats, parseStatus } from "../src/paper-tickets/parse.ts";
import { isRacingFanRole, parsePersonas, RACING_FAN_SUMMARY } from "../src/onboarding/racingFan.ts";
import { TERMS_VERSION } from "../src/content/legal.ts";

test("paper-ticket coaching stays hidden unless the backend flag is on and the shell is web", () => {
  assert.equal(paperTicketCoachOpen({ paperTicketCoach: false }, "Mozilla/5.0"), false);
  assert.equal(paperTicketCoachOpen({}, "Mozilla/5.0"), false);
  assert.equal(paperTicketCoachOpen({ paperTicketCoach: true }, "Mozilla/5.0"), true);
  assert.equal(
    paperTicketCoachOpen(
      { paperTicketCoach: true },
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 StayblziOSApp",
    ),
    false,
  );
  assert.equal(
    paperTicketCoachOpen(
      { paperTicketCoach: true },
      "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 StayblzAndroidApp",
    ),
    false,
  );
});

test("missing paper-ticket numbers stay missing and are not recomputed", () => {
  assert.equal(pctFromProb(null), "Missing");
  assert.equal(evLabel(undefined), "Missing");
  assert.equal(roiLabel(null), "Missing");
  assert.equal(moneyFromCents(null), "Missing");
  const race = parseRace({
    race: { date: "2026-12-29", track: "Gulfstream Park", raceNumber: 1 },
    math: {
      runners: [{ program: "4", name: "Overlay Horse", winProb: null, morningLine: null, toteOdds: null, overlay: null, winEv: null }],
      notes: ["Tote odds are not on file."],
    },
  });
  assert.equal(race.runners[0]?.winProb, null);
  assert.equal(race.runners[0]?.morningLine, null);
  assert.equal(race.runners[0]?.winEv, null);
  const analyzed = parseAnalyze({
    betType: "exacta",
    probability: null,
    decimalOdds: null,
    ev: null,
    kelly: { stakeCents: null, reason: "Kelly sizing needs both a model probability and a price." },
    math: { runners: [] },
  });
  assert.equal(analyzed.ev, null);
  assert.equal(analyzed.kelly.stakeCents, null);
  const stats = parseStats({ hitRate: null, roi: null, bankroll: { currentCents: 100000 }, streak: { kind: null, length: 0 } });
  assert.equal(stats.hitRate, null);
  assert.equal(stats.roi, null);
});

test("status, disclaimer, Racing Fan personas, and live Terms stay on the contract", () => {
  const status = parseStatus({ enabled: true, schemaPending: true, ackRequired: true, paperOnly: true });
  assert.equal(status.schemaPending, true);
  assert.match(MODULE_DISCLAIMER, /educational and entertainment purposes only/);
  assert.match(MODULE_DISCLAIMER, /not financial, investment, or gambling advice/);
  assert.match(MODULE_DISCLAIMER, /does not take real-money wagers/);
  assert.match(MODULE_DISCLAIMER, /Estimates are not guaranteed/);
  assert.match(MODULE_DISCLAIMER, /solely responsible/);
  const personas = parsePersonas({
    personas: [
      { id: "owner", label: "Owner", racingRole: "owner", ownsHorses: true, needsBarn: false, needsHorseSetup: true, summary: "Own" },
      { id: "racing_fan", label: "Racing Fan", racingRole: "racing_fan", ownsHorses: false, needsBarn: false, needsHorseSetup: false, summary: "Fan" },
    ],
  });
  assert.equal(personas[0]?.id, "racing_fan");
  assert.equal(personas[0]?.needsHorseSetup, false);
  assert.equal(personas[0]?.summary, RACING_FAN_SUMMARY);
  assert.equal(RACING_FAN_SUMMARY.includes("paper ticket"), false);
  assert.equal(parsePersonas({}).length, 0);
  assert.equal(isRacingFanRole("racing_fan"), true);
  assert.equal(TERMS_VERSION, "2026-12-03");
});

test("Race Detail header files stay free of the paper-ticket coach", () => {
  const dialogs = readFileSync("src/components/stayblz-data/formfavDialogs.tsx", "utf8");
  assert.equal(dialogs.includes("paper-ticket"), false);
  assert.equal(dialogs.includes("paperTicket"), false);
  assert.equal(dialogs.includes("Ticket coach"), false);
});
