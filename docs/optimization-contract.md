# Optimization contract (backend <-> optimization service)

Single source of truth for the wire format between the NestJS backend and the
Python optimization service. The TypeScript side lives in
`backend/src/modules/optimization/optimization-contract.ts`; the Python side owns
`optimization-service/`.

Transport: `POST {OPTIMIZATION_SERVICE_URL}/solve`, `Content-Type: application/json`.
The service also exposes `GET /health`, `GET /strategies` and Swagger at `/docs`.

## Who owns what

* The **backend** owns delivery-time estimation and `openNow`. It sends
  `estimatedDeliveryMinutes` per pharmacy (preparation time + travel time) and
  `openNow` computed from `PharmacyOperatingHours`. The engine never invents
  either value.
* The **backend** sends `availableQuantity` already net of active reservations
  (`quantity - reservedQuantity`). The engine does not subtract reservations.
* The **engine** chooses the allocation. The **backend** recomputes every money
  figure from database prices before persisting a plan or showing it to a
  customer; the engine's numbers are kept in `OptimizationRequest.responsePayload`
  for traceability but are never authoritative for charging.

## Request

```jsonc
{
  "priority": "cost",                 // "cost" | "speed" | "balanced"
  "maxDeliveryMinutes": 90,           // optional int
  "deliveryAddress": { "lat": 30.0381, "lon": 31.2122 },
  "items": [
    { "prescriptionItemId": "uuid", "medicineId": "uuid", "medicineName": "Panadol 500 mg", "quantity": 2 }
  ],
  "pharmacies": [
    {
      "pharmacyId": "uuid",
      "name": "صيدلية النور",
      "lat": 30.0381,
      "lon": 31.2122,
      "deliveryFee": 25.0,
      "estimatedDeliveryMinutes": 45,
      "confirmed": true,
      "openNow": true,
      "inventory": [
        { "medicineId": "uuid", "unitPrice": 47.5, "availableQuantity": 12 }
      ]
    }
  ],
  "weights": {                        // every field optional, per-field fallback
    "splitPenalty": 20.0,
    "timePenaltyPerMinute": 0.5,
    "transportPerKm": 6.0,
    "uncertaintyPerUnit": 5.0
  },
  "timeLimitSeconds": 5               // optional, max 120
}
```

`requestId` and other unknown top-level keys are ignored, not rejected.

## Response

```jsonc
{
  "status": "optimal",                // "optimal" | "infeasible"
  "plans": [
    {
      "strategy": "min_cost",         // "min_cost" | "min_time" | "min_pharmacies"
      "medicineCost": 190.0,
      "deliveryCost": 25.0,
      "transportationCost": 0.0,
      "splitPenalty": 0.0,
      "timePenalty": 22.5,
      "uncertaintyPenalty": 0.0,
      "totalCost": 237.5,
      "pharmaciesUsed": 1,
      "estimatedDeliveryMinutes": 45,
      "uncertainUnits": 0,
      "allocations": [
        {
          "pharmacyId": "uuid",
          "pharmacyName": "صيدلية النور",
          "lat": 30.0381,
          "lon": 31.2122,
          "medicineSubtotal": 190.0,
          "deliveryFee": 25.0,
          "distanceKm": 1.8,
          "confirmed": true,
          "estimatedDeliveryMinutes": 45,
          "items": [
            { "medicineId": "uuid", "medicineName": "Panadol 500 mg", "quantity": 2, "unitPrice": 95.0 }
          ]
        }
      ],
      "unfulfilled": [ { "medicineId": "uuid", "medicineName": "Augmentin 1g", "missingQuantity": 1 } ],
      "explanation": "One pharmacy covers the whole prescription at the lowest verified total."
    }
  ],
  "missing": [ { "medicineId": "uuid", "medicineName": "Augmentin 1g", "required": 1, "available": 0 } ],
  "reason": "No eligible pharmacy combination can fulfil every item.",
  "nextSteps": ["..."],
  "diagnostics": {
    "eligiblePharmacies": 7,
    "excluded": [],
    "solverStatus": "OPTIMAL",
    "provenOptimal": true,
    "solveTimeMs": 41,
    "weights": {}
  }
}
```

Notes that the backend relies on:

* Plan money fields are `medicineCost`, `deliveryCost`, `transportationCost`,
  `splitPenalty`, `timePenalty`, `uncertaintyPenalty`, `totalCost`. There is no
  `totalMedicineCost` and no `pharmacyCount`; the count is `pharmaciesUsed`.
* An allocation carries `medicineSubtotal` plus its own `deliveryFee`.
* When `status` is `optimal`, all three plans are present, so the backend looks a
  plan up by `strategy` without null checks.
* Infeasible is HTTP 200 with `status: "infeasible"`, `missing[]` and `reason`.
* Invalid payloads (quantity <= 0, empty items, out-of-range lat, negative price)
  return HTTP 422.

## Priority mapping

| Backend `OptimizationPriority` | Solver `priority` | Extra weights |
| --- | --- | --- |
| `LOWEST_COST` | `cost` | defaults |
| `FASTEST` | `speed` | defaults |
| `MINIMUM_PHARMACIES` | `balanced` | `splitPenalty` tripled |
| `BALANCED` | `balanced` | defaults |

| Solver `strategy` | Stored `PlanKind` |
| --- | --- |
| `min_cost` | `LOWEST_COST` |
| `min_time` | `FASTEST` |
| `min_pharmacies` | `MINIMUM_PHARMACIES` |

## Backend-side formulas

* `estimatedDeliveryMinutes(pharmacy)` = `avgPreparationMinutes` +
  `ceil(distanceKm / 20 * 60)` (20 km/h assumed for Greater Cairo traffic).
* Delivery candidates are limited to pharmacies whose distance is within
  `deliveryRadiusKm`; pickup candidates are not radius-limited.
* For `PICKUP` requests the backend sends `deliveryFee: 0` so the engine's
  objective matches what the patient actually pays (pickup has no delivery fee).
