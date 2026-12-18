# Claim Game value on the horse page

The public horse page `/h/:id` reads a saved Claim Game record. Claim Game's Stayblz AI button asks for an explanation of that saved record. This app does not calculate ratios, black type, or vet status. A missing field reads **Not checked**. A missing record stays pending.

Main before this work: `82a78b434946b22250c6d4b6c4dad4844e5397eb`.

## Saved record

`GET /api/public/horses/:id/claim-value`

`:id` is the `/h/:id` segment, including an `ff_` race-data id. The route is public. `200` with `saved: false`, or `404`, means nothing is stored. The page then says the record hasn't been saved and fills nothing in.

```json
{
  "saved": true,
  "updatedAt": "2026-12-18T16:15:00Z",
  "horseName": "Party in the Army",
  "sire": "Army Mule",
  "dam": "Party Like Grandma",
  "damSire": "Desert Party",
  "sex": "colt",
  "age": 3,
  "breedingFuture": "breeding",
  "isGelding": false,
  "claimingPriceUsd": 55000,
  "ownBlackType": { "confirmed": true, "text": "At 3: 3rd Mike Lee S" },
  "firstDam": {
    "name": "Party Like Grandma",
    "blackTypeConfirmed": true,
    "blackTypeText": "At 2: 1st Seeking the Ante S."
  },
  "earningsUsd": 305231,
  "earningsToTag": 5.5,
  "record": "11 sts: 3-5-3",
  "salesChecked": false,
  "salePriceUsd": null,
  "saleToTag": null,
  "salesNote": null,
  "risks": {
    "vetsListChecked": false,
    "vetsListOn": null,
    "scratched": false,
    "alsoEligible": false,
    "layoffChecked": true,
    "longLayoff": false,
    "layoffDays": 29
  },
  "whyValue": "own black type; black-type first dam."
}
```

`breedingFuture` is `breeding`, `gelding`, `ridgling`, or `unverified`. A gelding is shown as **GELDING — NO BREEDING FUTURE**. `earningsToTag` and `saleToTag` are multiples the server already stored. This app does not divide earnings by the tag. `salesChecked: false` or a missing sales block is **Not checked**. `salesChecked: true` with no price is **None listed**.

The same parser accepts Danny's cache record (`identity`, `pedigree`, `sex`, `value_evidence`, `risk_flags`) when the response is that object or `{ "saved": true, "record": { ... } }`.

## Claiming-value AI

`POST /api/ai/claim-value`

Same consent, payment-method, and usage behavior as the other Stayblz AI routes. The body names the horse. It does not send earnings, black type, vet findings, or barn notes.

```json
{
  "horseId": "ff_…",
  "horseName": "Party in the Army",
  "claimEntryId": "value-row id",
  "source": "claim-game"
}
```

`horseId` is the `/h/:id` id when the card has a Stayblz profile path. `claimEntryId` is the value-row id, or the board entry id. The server loads the saved record above and writes the draft from that record only.

```json
{
  "title": "Claiming note",
  "summary": "Earnings are 5.5× the tag on the saved record.",
  "sections": [{ "label": "Risks", "body": "Vet's list was not checked." }],
  "notChecked": ["Vet exam"],
  "usage": { "used": 1, "included": 100, "remaining": 99 }
}
```

`404` with `code: "claim_value_not_saved"` means the route is up and this horse has no saved record. The drawer shows that error and does not generate a note. Any other `404` or `501` means the route is not on the server yet. Claim Game does not fall back to Race Briefing or Sale Hip Analyzer.

There is no schema in this app. Nothing here sends a push notification.
