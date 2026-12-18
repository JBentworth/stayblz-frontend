# Claim Game value on a horse profile

Matches backend PR #157 (`docs/claim-value-profile.md` on `cursor/claim-value-profile-b69d`). This app does not recompute a ratio. A fact the saved row does not have reads **Not checked**.

Main before this work: `82a78b434946b22250c6d4b6c4dad4844e5397eb`.

## Horse profile

`GET /api/public/horses/:id/claim-value`

`:id` is the public profile id (`ff_…`, `gallops|name`, or a horse uuid). No sign-in.

A stored horse has `stored: true` and `unavailable: false`, plus `horseName`, `nameLine`, `pedigree`, `sire`, `dam`, `damSire`, `sex`, `sexLine`, `breedingFutureCategory`, `breedingFutureLabel`, `gelding`, `age`, `followPath`, `profilePath`, `updatedAt`, `reportGenerated`, `notChecked`, and `entries[]`.

Each entry includes `id`, `raceDate`, `trackName`, `raceNumber`, `claimingPrice`, `tier`, `ownBlackType`, `firstDamBlackType`, `record`, `earningsUsd`, `earningsToTag`, `earningsComparedWithTag`, `salesHistory`, `saleToTag`, `saleComparedWithTag`, `whyValue`, `riskFlags`, `scratched`, `alsoEligible`, `longLayoff`, `layoffDays`, `vetsList`, and `notChecked`.

`earningsComparedWithTag` and `saleComparedWithTag` are shown as sent. This page does not divide earnings or a sale price by the tag. A gelding uses `breedingFutureLabel` (`GELDING — NO BREEDING FUTURE`) when `gelding` is true.

Nothing stored, and the id is still a horse:

```json
{ "stored": false, "unavailable": false, "horseName": "Value Filly", "breedingFutureLabel": "Not checked", "gelding": null, "entries": [], "notChecked": ["claiming value"] }
```

The page says the record hasn't been saved and fills nothing in. Value tables missing: `stored: false` and `unavailable: true`. The page says claiming value isn't available on this server yet. An id that is not a horse is 404.

## Claiming-value draft

`POST /api/ai/claim-value`

```json
{ "entryId": "uuid of entries[0].id" }
```

`horseId` or `horseName`, with optional `raceDate` and `trackName`, finds the same row. The Claim Game sparkle sends a uuid `entryId` when the card has one, plus `horseId`, `horseName`, `raceDate`, and `trackName`. It does not send earnings, black type, or vet findings.

```json
{
  "draft": true,
  "requiresReview": true,
  "horseName": "Value Filly",
  "nameLine": "Value Filly (Army Mule × Party Like Grandma (Desert Party))",
  "pedigree": "Army Mule × Party Like Grandma (Desert Party)",
  "breedingFutureLabel": "Breeding-future prospect",
  "headline": "Draft for review",
  "explanation": "Own black type against the stored tag.",
  "valueVersusTag": ["Career earnings $246,446 (4.9x the $55,000 tag)"],
  "risks": ["Vet's list: Not checked"],
  "notChecked": ["Vet's list: Not checked"],
  "entryId": "uuid",
  "usage": { "feature": "claiming_value" }
}
```

The drawer shows the name line, explanation, value versus the tag, and risks. The draft stays labeled Draft for review and Not checked. No saved row is 404 `claim_value_not_stored`. Tables unavailable is 503 `claim_value_unavailable`. Nothing is generated in either case.

There is no schema in this app. Nothing here sends a push notification.
