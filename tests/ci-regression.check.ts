/** CI must keep running the hermetic regression suite on every pull request. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const workflow = readFileSync(".github/workflows/checks.yml", "utf8");
const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> };

const UNIT = [
  "tests/race-sex-restriction.check.ts",
  "tests/horse-pedigree.check.ts",
  "tests/race-payload.check.ts",
  "tests/live-route-speed.check.ts",
  "tests/session-hint.check.ts",
  "tests/stale-build.check.ts",
  "tests/ci-regression.check.ts",
];

const BROWSER = [
  "tests/race-sex-restriction.spec.ts",
  "tests/horse-subtitle.spec.ts",
  "tests/race-payload.spec.ts",
  "tests/startup-budget.spec.ts",
  "tests/startup-session.spec.ts",
  "tests/new-version-banner.spec.ts",
  "tests/horse-ai-fill.spec.ts",
  "tests/claim-game-qa-jan1.spec.ts",
  "tests/claim-game-cache-followup.spec.ts",
  "tests/aqha-docs-qa.spec.ts",
];

test("the pull-request workflow runs the regression unit and browser suites", () => {
  assert.match(workflow, /pull_request:/);
  assert.match(workflow, /npm run test:unit/);
  assert.match(workflow, /npm run test:regression/);
  assert.match(workflow, /tests\/final-three-route-speed\.spec\.ts/);
  assert.match(workflow, /tests\/aqha-registry\.check\.ts/);
  assert.match(workflow, /tests\/aqha-sign-csp\.check\.ts/);
  assert.match(workflow, /tests\/aqha-name-change\.spec\.ts/);
  assert.match(workflow, /tests\/aqha-sign-csp\.spec\.ts/);
  assert.match(workflow, /tests\/stallion-pricing-disclaimer\.check\.ts/);
  assert.match(workflow, /tests\/stallion-pricing-disclaimer\.spec\.ts/);
  assert.match(workflow, /tests\/claim-game-rock-solid\.spec\.ts/);
  assert.match(workflow, /tests\/stayblz-ai-mute\.check\.ts/);
  assert.match(workflow, /tests\/stayblz-ai-mute\.spec\.ts/);
  assert.match(workflow, /tests\/stayblz-ai-stream\.spec\.ts/);
  assert.match(workflow, /tests\/claim-game-list-return\.check\.ts/);
  assert.match(workflow, /tests\/claim-game-list-return\.spec\.ts/);
  assert.match(pkg.scripts["test:unit"] ?? "", /tests\/\*\.check\.ts/);
  for (const file of UNIT) {
    readFileSync(file, "utf8");
  }
  for (const file of BROWSER) {
    assert.match(pkg.scripts["test:regression"] ?? "", new RegExp(file.replaceAll(".", "\\.")));
    readFileSync(file, "utf8");
  }
});

test("regression browser tests stay mocked and do not call the live API host", () => {
  for (const file of BROWSER) {
    const source = readFileSync(file, "utf8");
    assert.doesNotMatch(source, /api\.stayblz-app\.com/);
    assert.doesNotMatch(source, /https:\/\/stayblz-app\.com/);
  }
});

test("key horse surfaces still render the shared pedigree line", () => {
  const surfaces = [
    "src/claim-game/PickCard.tsx",
    "src/claim-game/Board.tsx",
    "src/pages/MyHorses.tsx",
    "src/pages/HorseProfile.tsx",
    "src/components/stayblz-data/ResultsView.tsx",
    "src/components/stayblz-data/HorseProfileBody.tsx",
    "src/components/stayblz-data/runnerSheet.tsx",
  ];
  for (const file of surfaces) {
    const source = readFileSync(file, "utf8");
    assert.match(source, /HorsePedigreeLine|formatHorsePedigree|pedigreeLine/, `${file} lost the pedigree line`);
  }
});
