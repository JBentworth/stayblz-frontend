import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  STALLION_PRICING_DISCLAIMER,
  STALLION_PRICING_DISCLAIMER_COMPACT,
} from "../src/components/stallions/stallionPricingDisclaimerRules.ts";

const source = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("the shared stud-fee notice says listed fees are informational and to verify with the farm", () => {
  assert.match(STALLION_PRICING_DISCLAIMER, /informational purposes only/i);
  assert.match(STALLION_PRICING_DISCLAIMER, /may change without notice/i);
  assert.match(STALLION_PRICING_DISCLAIMER, /verify current pricing/i);
  assert.match(STALLION_PRICING_DISCLAIMER, /directly with the farm/i);
  assert.match(STALLION_PRICING_DISCLAIMER_COMPACT, /verify pricing with farm/i);
});

test("every Stallions surface that shows a stud fee still renders the shared pricing disclaimer", () => {
  const surfaces = [
    "src/components/stallions/BreedHome.tsx",
    "src/components/stallions/Directory.tsx",
    "src/components/stallions/StallionCard.tsx",
    "src/components/stallions/StallionPage.tsx",
    "src/components/stallions/RequestDialog.tsx",
    "src/components/stallions/FarmPage.tsx",
    "src/components/stallions/ComparePage.tsx",
    "src/components/stallions/MatingPage.tsx",
    "src/components/stallions/ManagePage.tsx",
    "src/components/horses/AboutTheSire.tsx",
  ];
  for (const path of surfaces) {
    const text = source(path);
    assert.match(text, /StallionPricingDisclaimer/, `${path} must render StallionPricingDisclaimer`);
  }
  const card = source("src/components/stallions/StallionCard.tsx");
  assert.match(card, /s\.fee !== null && <StallionPricingDisclaimer variant="compact"/);
  const component = source("src/components/stallions/StallionPricingDisclaimer.tsx");
  assert.match(component, /STALLION_PRICING_DISCLAIMER/);
  assert.match(component, /STALLION_PRICING_DISCLAIMER_COMPACT/);
});
