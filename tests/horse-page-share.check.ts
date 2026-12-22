import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canonicalHorseShareUrl,
  cleanHorseShareUrl,
  horseShareChatBody,
  horseShareEmailBody,
  horseShareEmailHref,
  horseShareEmailSubject,
  horseShareFacebookHref,
  horseShareLoginPath,
  horseShareSmsBody,
  horseShareSmsHref,
} from "../src/share/horseShare.ts";
import {
  buildHorseShareMeta,
  mergeHorseOg,
  parseHorseShareForOg,
  previewHorseFromShareId,
} from "../src/share/horseOg.ts";

const CHIRINGO =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJDaGlyaW5nbyIsImJyZWVkIjoiIiwidHJhaW5lciI6IiIsInN0YXJ0cyI6bnVsbCwid2lucyI6bnVsbCwicGxhY2VzIjpudWxsLCJsb2ciOm51bGx9";

const horse = {
  id: CHIRINGO,
  name: "Chiringo",
  breed: "Thoroughbred",
  trainer: "A Trainer",
  starts: 4,
  wins: 1,
  sex: "",
  age: "",
};

test("canonical horse share URLs drop promptFollow and other query values", () => {
  assert.equal(canonicalHorseShareUrl(CHIRINGO), `https://stayblz-app.com/h/${CHIRINGO}`);
  assert.equal(
    cleanHorseShareUrl(`https://stayblz-app.com/h/${CHIRINGO}?promptFollow=1&utm_source=copy`),
    `https://stayblz-app.com/h/${CHIRINGO}`,
  );
  assert.equal(cleanHorseShareUrl("/h/not a horse", CHIRINGO), `https://stayblz-app.com/h/${CHIRINGO}`);
});

test("text, email, Facebook, and chat bodies use the clean horse URL", () => {
  const url = canonicalHorseShareUrl(CHIRINGO);
  assert.equal(horseShareSmsBody(horse), `Chiringo on Stayblz ${url}`);
  assert.match(horseShareSmsHref(horse), /^sms:\?&body=/);
  assert.equal(decodeURIComponent(horseShareSmsHref(horse).slice("sms:?&body=".length)), horseShareSmsBody(horse));
  assert.equal(horseShareEmailSubject("Chiringo"), "Check out Chiringo on Stayblz");
  assert.match(horseShareEmailBody(horse), /Chiringo/);
  assert.match(horseShareEmailBody(horse), /Trainer A Trainer/);
  assert.match(horseShareEmailBody(horse), /4 starts, 1 win/);
  assert.ok(horseShareEmailBody(horse).includes(url));
  assert.ok(!horseShareEmailBody(horse).includes("promptFollow"));
  assert.match(horseShareEmailHref(horse), /^mailto:\?subject=/);
  assert.equal(
    horseShareFacebookHref(CHIRINGO),
    `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
  );
  assert.equal(horseShareChatBody(horse, "Look at this"), `Look at this\n\nChiringo on Stayblz\n${url}`);
  assert.equal(horseShareLoginPath(CHIRINGO), `/login?returnTo=${encodeURIComponent(`/h/${CHIRINGO}`)}`);
});

test("ff_ horse ids decode on the server and fill Open Graph tags", () => {
  const local = previewHorseFromShareId(CHIRINGO);
  assert.equal(local?.name, "Chiringo");
  assert.equal(local?.code, "gallops");
  assert.equal(previewHorseFromShareId("ff_not-valid"), null);
  const remote = parseHorseShareForOg(CHIRINGO, {
    horse: {
      name: "Chiringo",
      breed: "Thoroughbred",
      trainer: "A Trainer",
      starts: 4,
      wins: 1,
      photoUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a0/example.jpg/960px-example.jpg",
    },
  });
  const merged = mergeHorseOg(local, remote);
  const meta = buildHorseShareMeta(merged, CHIRINGO);
  assert.equal(meta.title, "Chiringo on Stayblz");
  assert.match(meta.description, /Thoroughbred/);
  assert.match(meta.description, /Trainer A Trainer/);
  assert.equal(meta.url, `https://stayblz-app.com/h/${CHIRINGO}`);
  assert.equal(meta.ogType, "website");
  assert.equal(meta.image, "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a0/example.jpg/960px-example.jpg");

  const fallback = buildHorseShareMeta(local, CHIRINGO);
  assert.equal(fallback.image, "https://stayblz-app.com/share/stayblz-og.png");
  assert.equal(fallback.ogType, "website");
  assert.equal(fallback.title, "Chiringo on Stayblz");
});
