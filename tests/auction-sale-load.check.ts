import assert from "node:assert/strict";
import { test } from "node:test";
import {
  HIPS_HYDRATE_IN_FLIGHT,
  catalogHydrateLabel,
  hipsApiPageForIndex,
  runWithConcurrency,
} from "../src/components/auction/hipsPage.ts";

test("remaining hip pages stay at two in flight and keep page order", async () => {
  assert.equal(HIPS_HYDRATE_IN_FLIGHT, 2);
  assert.equal(hipsApiPageForIndex(0), 0);
  assert.equal(hipsApiPageForIndex(1), 2);
  assert.equal(hipsApiPageForIndex(5), 6);

  let inFlight = 0;
  let peak = 0;
  const started: number[] = [];
  const results = await runWithConcurrency(5, HIPS_HYDRATE_IN_FLIGHT, async (index) => {
    started.push(index);
    inFlight += 1;
    peak = Math.max(peak, inFlight);
    await new Promise((resolve) => setTimeout(resolve, 20));
    inFlight -= 1;
    return index + 1;
  });

  assert.deepEqual(results, [1, 2, 3, 4, 5]);
  assert.equal(peak, 2);
  assert.equal(started.length, 5);
});

test("hydrate stops when the sale page unmounts", async () => {
  const controller = new AbortController();
  let started = 0;
  const run = runWithConcurrency(6, HIPS_HYDRATE_IN_FLIGHT, async (index) => {
    started += 1;
    if (index === 0) controller.abort();
    await new Promise((resolve) => setTimeout(resolve, 15));
    return index;
  }, controller.signal);

  await assert.rejects(run, (error: unknown) => error instanceof DOMException && error.name === "AbortError");
  assert.ok(started <= HIPS_HYDRATE_IN_FLIGHT + 1);
});

test("hydrate progress names the hips loaded so far", () => {
  assert.equal(
    catalogHydrateLabel(200, 1052),
    "Loaded 200 of 1,052 hips. Search and filters keep updating as the rest of this catalog arrives.",
  );
  assert.match(catalogHydrateLabel(200, null), /Loaded 200 hips/);
});
