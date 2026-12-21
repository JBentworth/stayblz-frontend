# Stall rentals

Hidden unless `GET /api/features` sends `stallRentals` true or `"on"` (or `FEATURE_STALL_RENTALS`). A missing key stays off.

Stayblz does not collect these payments. Either the landlord or the renter records a payment that already happened. Both sides read the same ledger.

Live `GET /api/stall-rentals` currently answers 404. Until those routes exist, the signed-in page uses this same contract in a preview ledger on the device and says so.

## List

`GET /api/stall-rentals`

```json
{
  "asLandlord": [Rental],
  "asRenter": [Rental]
}
```

A bare `{ "rentals": [Rental] }` is also read. Each rental is then split by whether the signed-in member is the landlord or the renter.

## One rental

`GET /api/stall-rentals/:id` answers `{ "rental": Rental }` or the rental itself.

```json
{
  "id": "uuid",
  "landlord": { "id": "uuid", "name": "Jason Berry" },
  "renter": { "id": "uuid", "name": "Canales Racing Stables" },
  "stallCount": 4,
  "monthlyPricePerStallCents": 17500,
  "monthlyChargeCents": 70000,
  "barnName": "Canales Racing Stables",
  "note": "",
  "status": "active",
  "balanceCents": 40000,
  "charges": [
    {
      "id": "uuid",
      "period": "2026-12",
      "amountCents": 70000,
      "stallCount": 4,
      "monthlyPricePerStallCents": 17500,
      "createdAt": "2026-12-01T12:00:00.000Z"
    }
  ],
  "payments": [
    {
      "id": "uuid",
      "amountCents": 30000,
      "paidOn": "2026-12-05",
      "method": "check",
      "note": "Partial December",
      "recordedBy": { "id": "uuid", "name": "Jason Berry" },
      "recordedAt": "2026-12-05T18:00:00.000Z"
    }
  ]
}
```

`monthlyPricePerStallCents` is set on each rental. It is not a fixed $150.

`monthlyChargeCents` is `stallCount * monthlyPricePerStallCents` when the server omits it.

`balanceCents` is charges minus payments. Positive means the renter still owes the landlord. The page recomputes it from the ledger when the field is missing.

Snake_case names are accepted.

## Create

`POST /api/stall-rentals`

```json
{
  "renterId": "uuid",
  "stallCount": 4,
  "monthlyPricePerStallCents": 17500,
  "barnName": "Canales Racing Stables",
  "note": ""
}
```

The signed-in member is the landlord. The current month's charge is added.

## Edit

`PATCH /api/stall-rentals/:id`

```json
{
  "stallCount": 5,
  "monthlyPricePerStallCents": 16000,
  "barnName": "Canales Racing Stables",
  "note": ""
}
```

Only the landlord edits stall count and the monthly price per stall.

## Monthly charge

`POST /api/stall-rentals/:id/charges`

```json
{ "period": "2026-12" }
```

`period` is `YYYY-MM`. Omit it to use the current month. A second charge for the same period is ignored.

## Record a payment

`POST /api/stall-rentals/:id/payments`

```json
{
  "amountCents": 70000,
  "paidOn": "2026-12-01",
  "method": "check",
  "note": "December rent"
}
```

`method` is `cash`, `check`, `transfer`, or `other`. Either party may record it. There is no card field.
