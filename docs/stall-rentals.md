# Stall rentals

Matches backend PR #195 (`docs/stall-rentals.md` on `cursor/stall-rentals-97bf`).

Hidden unless `GET /api/features` sends `stallRentals: true`. The API sets that only when `FEATURE_STALL_RENTALS` is exactly `on`. A missing key stays off. While the flag is off, signed-in calls get 404 `route_not_found`.

Any signed-in member can be a landlord, a renter, or both. The monthly price is stored on each rental. `$150` is only an example.

Stayblz does not move money and does not create Stripe charges. A payment records money that already changed hands. Either the landlord or the linked renter can record it.

## List

`GET /api/stall-rentals`

```json
{
  "rentals": [Rental],
  "asLandlord": [Rental],
  "asRenter": [Rental]
}
```

Each rental includes `role` (`landlord` or `renter`), `landlordUserId`, `landlordName`, `renterUserId`, `renterName`, `stallCount`, `priceCentsPerStall`, `monthlyAmountCents`, `startOn`, `endOn`, `notes`, and `totals`.

## Detail

`GET /api/stall-rentals/:id` returns `{ rental, charges, payments, totals }`.

A charge is one calendar month:

```json
{
  "id": "uuid",
  "periodStart": "2026-12-01",
  "periodEnd": "2026-12-31",
  "stallCount": 4,
  "priceCentsPerStall": 15000,
  "amountCents": 60000
}
```

`totals.balanceCents` is charges minus payments to the landlord, plus any amount returned to the renter. A positive balance is still owed to the landlord.

## Create

`POST /api/stall-rentals`

```json
{
  "renterUserId": "uuid",
  "renterName": "Canales Racing Stables",
  "stallCount": 4,
  "priceCentsPerStall": 15000,
  "startOn": "2026-12-21",
  "notes": ""
}
```

The signed-in member is the landlord. The answer is 201 with the detail payload.

## Edit

`PATCH /api/stall-rentals/:id` accepts `stallCount`, `priceCentsPerStall`, `notes`, and `renterName`. Only the landlord can change a rental.

## Record a payment

`POST /api/stall-rentals/:id/payments`

```json
{
  "amountCents": 30000,
  "paidOn": "2026-12-05",
  "method": "check",
  "direction": "renter_to_landlord",
  "note": "Partial December"
}
```

`method` is `cash`, `check`, `bank_transfer`, or `other`. The page shows `bank_transfer` as Bank transfer. There is no card field.

## Lookup

`GET /api/stall-rentals/lookup?email=` returns `{ id, displayName }` for an exact active member. The add-rental sheet finds members with the existing community search and sends `renterUserId`.
