# Optimization methodology

The solver is a separate Python/FastAPI service using Google OR-Tools (see
`docs/optimization-contract.md` for the exact wire format). This document covers
what the platform optimises, who computes what, and how the result is checked
before money is involved.

## Objective

Minimise, in EGP:

```
total = Σ medicine prices
      + Σ delivery fees            (delivery orders only)
      + transportation cost        (pickup orders: distance × 2 × EGP/km)
      + split penalty × (pharmacies − 1)
      + time penalty × estimated minutes
      + uncertainty penalty × unconfirmed units
```

Weights are configurable per request and fall back, field by field, to presets
derived from the priority:

| Priority | Solver priority | Effect |
| --- | --- | --- |
| `LOWEST_COST` | `cost` | default weights |
| `FASTEST` | `speed` | time penalty ×3 |
| `MINIMUM_PHARMACIES` | `balanced` | split penalty ×3 |
| `BALANCED` | `balanced` | default weights |

Defaults: split penalty 20 EGP, time penalty 0.5 EGP/minute, transport 6 EGP/km,
uncertainty 5 EGP per unconfirmed unit. They live in `.env` and can be changed at
runtime through `PUT /api/admin/config`.

## Constraints

* Every prescription item must be fulfilled, in full quantity.
* A pharmacy can only supply what its inventory row says is unreserved.
* Only exact catalogue matches are eligible — `PrescriptionItem.medicineId`. No
  substitution, no "similar product" logic, ever.
* Delivery orders only consider pharmacies whose distance is inside their own
  `deliveryRadiusKm`; pickup orders are not radius-limited.
* `maxDeliveryMinutes`, when supplied, filters out slower combinations.
* Pharmacy opening hours are respected through `openNow`: a pharmacy that opens
  in twenty minutes is treated as closed and carries a waiting penalty.
* Unconfirmed inventory (not updated by the pharmacy in the last 24 hours) is
  allowed but penalised, so a verified plan wins ties.

## Three plans

The solver returns, when feasible, three strategies for the same prescription:

1. `min_cost` → stored as `LOWEST_COST`
2. `min_time` → stored as `FASTEST`
3. `min_pharmacies` → stored as `MINIMUM_PHARMACIES`

Each carries an `explanation` written by the solver, its per-pharmacy
allocations, any unfulfilled items, and its own totals. The backend stores all
three, ranked, and the customer picks one.

## What the backend owns, and why

The optimizer chooses *what to buy where*. It does not own any number a customer
pays:

| Value | Computed by | Reason |
| --- | --- | --- |
| `availableQuantity` | backend (`quantity − reservedQuantity`) | the solver must not have to know about reservations |
| `openNow` | backend, from `PharmacyOperatingHours` | the solver treats it as a plain boolean |
| `estimatedDeliveryMinutes` | backend (`avgPreparationMinutes + ceil(km / 20 × 60)`) | delivery time depends on live data the solver does not hold |
| prices and totals | backend, from `Inventory.price`, via `pricePlan()` | a stale or manipulated solver response must never set an amount |

After the solver answers, the backend rebuilds every plan line from its own
inventory rows and recomputes the totals. The raw solver response is kept in
`OptimizationRequest.responsePayload` for traceability, and the recomputed
figures are what is stored in `FulfillmentPlan` and charged in `Order`. If the
solver allocated a medicine at a pharmacy that has no matching inventory row, the
line is dropped with a warning rather than trusted.

## Failure behaviour

* Solver unreachable or timing out → `503` with a message naming the URL, request
  row marked `FAILED`. No invented plan, ever.
* Solver says `infeasible` → `200` with `status: "INFEASIBLE"`, the `missing[]`
  list (medicine, required, available) and `reason`. The UI shows what is
  missing; the platform makes no medical suggestion.
* Solver rejects the payload (`422`) → `400`, logged, request marked `FAILED`.
* No eligible pharmacy at all → `409` before the solver is even called.

## Test coverage of the specification's scenarios

| # | Scenario | Where it is covered |
| --- | --- | --- |
| 1 | One pharmacy has the whole prescription | e2e flow test; solver returns a single-allocation plan |
| 2 | Several pharmacies fulfil together | e2e flow test confirms every allocation with its own pharmacy account |
| 3 | Cheapest individual items cost more overall | solver test suite (owned by the Python service); backend recomputes and ranks the same plans |
| 4 | Closest pharmacy is not the cheapest | solver test suite |
| 5 | One item unavailable | `status: "infeasible"` path, `missing[]` persisted |
| 6 | Inventory changes during checkout | `reserveLines` re-reads locked stock inside the order transaction |
| 7 | Two users reserve the same stock | `test/app.e2e-spec.ts` last-unit race; `inventory.service.spec.ts` oversell test |
| 8 | A pharmacy rejects an order | `POST /pharmacy/orders/:id/reject` releases the hold and re-derives order status |
| 9 | A reservation expires | `InventoryService.expireStaleReservations`, sweep every 60 s |
| 10 | No feasible plan | infeasible response with `missing[]` and `reason` |
