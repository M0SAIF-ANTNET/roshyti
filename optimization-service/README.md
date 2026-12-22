# روشيتي (Roshyti) — Prescription Fulfillment Optimization Service

Part 7 of the روشيتي (Roshyti) specification. A prescription arrives with a list of required
medicines; a set of pharmacies each have some of that stock at their own prices,
delivery fees, distances and delivery times. This service decides **which
pharmacy supplies which medicine, in which quantity**, and returns three
concrete plans: cheapest, fastest, and fewest pharmacies.

FastAPI + Google OR-Tools **CP-SAT** (a constraint/integer programming solver).
The optimizer uses no heuristics, LLM, or medical logic. The separate OCR endpoint
uses Tesseract and conservative catalogue matching for medicine search suggestions.

## The model

Variables, for prescription medicines `m` and eligible pharmacies `p`:

| variable | domain | meaning |
| --- | --- | --- |
| `x[p][m]` | integer `0 .. min(stock, required)` | units of medicine `m` bought from pharmacy `p` |
| `y[p]` | binary | pharmacy `p` is part of the plan |
| `T` | integer `>= 0` | minutes until the last pharmacy delivers |

Constraints:

- `sum_p x[p][m] == required[m]` — every line of the prescription is covered in
  full. There is no "partially fulfilled" plan; an order that cannot be covered
  is reported as infeasible with the missing quantities.
- `x[p][m] <= min(stock[p][m], required[m]) * y[p]` — a pharmacy can never
  allocate more than its available quantity, and cannot allocate anything
  without being counted as used.
- `sum_m x[p][m] >= y[p]` — a pharmacy counted in the plan actually supplies
  something, so delivery fees and the split penalty are never charged for a
  pharmacy that contributes nothing.
- `T >= estimatedDeliveryMinutes[p] * y[p]` and `T <= maxDeliveryMinutes` —
  delivery legs run in parallel, so the plan's time is its slowest leg, and the
  customer's limit is a hard constraint.
- Reserved quantities are **already excluded upstream**: the backend sends
  `availableQuantity` net of active reservations, so the solver never has to
  reason about reservations itself.

Objective, in EGP, minimised:

```
medicineCost + deliveryCost + transportationCost + splitPenalty + timePenalty + uncertaintyPenalty
```

| term | definition |
| --- | --- |
| `medicineCost` | `sum x[p][m] * unitPrice[p][m]` |
| `deliveryCost` | `sum y[p] * deliveryFee[p]` |
| `transportationCost` | `sum y[p] * distanceKm(p, address) * transportPerKm` (haversine, straight-line km) |
| `splitPenalty` | `splitPenaltyWeight * (pharmaciesUsed - 1)` |
| `timePenalty` | `timePenaltyPerMinute * T` |
| `uncertaintyPenalty` | `uncertaintyPerUnit * units sourced from a pharmacy whose stock is unconfirmed` |

`uncertaintyPenalty` is how "unconfirmed inventory must be treated as uncertain"
is implemented. Unconfirmed stock stays usable — refusing it outright would
reject real availability — but it is priced, so at equal prices the confirmed
pharmacy wins, and any plan that leans on unconfirmed stock says so in its
explanation and reports `uncertainUnits`. The weight is a request field, so a
deployment can make it as strict as it likes.

### Three strategies, one model

| strategy | primary objective | tie-break |
| --- | --- | --- |
| `min_cost` | weighted total cost | — |
| `min_time` | `T` (slowest delivery leg) | weighted total cost |
| `min_pharmacies` | number of pharmacies used | weighted total cost |

Lexicographic ordering is encoded as `BIG * primary + total`, where `BIG` is one
more than an upper bound on the weighted total. The primary term therefore can
never be traded for the secondary one, and it is exact rather than approximate.
That is one solve per strategy instead of two.

All three strategies are always returned when the request is feasible. When one
pharmacy dominates completely, the three plans can be identical; they are still
returned under their own strategy names so the backend can look them up
individually.

### Priorities and weights

`priority` picks a default weight set; an explicit `weights` block overrides it
field by field.

| priority | splitPenalty | timePenaltyPerMinute | transportPerKm | uncertaintyPerUnit |
| --- | --- | --- | --- | --- |
| `cost` | 10.00 | 0.00 | 2.00 | 5.00 |
| `speed` | 2.00 | 1.00 | 0.50 | 5.00 |
| `balanced` | 10.00 | 0.25 | 1.50 | 5.00 |

`GET /strategies` returns the same table at runtime.

## API

`POST /solve` — full request/response schema in Swagger (`/docs`, `/openapi.json`).

```json
{
  "priority": "balanced",
  "maxDeliveryMinutes": 90,
  "deliveryAddress": {"lat": 30.0444, "lon": 31.2357},
  "items": [{"prescriptionItemId": "pi-1", "medicineId": "med-1", "medicineName": "Augmentin 1g", "quantity": 2}],
  "pharmacies": [{
    "pharmacyId": "ph-1", "name": "El Ezaby (demo)", "lat": 30.05, "lon": 31.24,
    "deliveryFee": 15, "estimatedDeliveryMinutes": 40, "confirmed": true, "openNow": true,
    "inventory": [{"medicineId": "med-1", "unitPrice": 95.5, "availableQuantity": 6}]
  }],
  "weights": {"splitPenalty": 10, "timePenaltyPerMinute": 0.25, "transportPerKm": 1.5, "uncertaintyPerUnit": 5}
}
```

Response: `status` is `optimal` or `infeasible`. On `optimal`, `plans[]` carries
the three strategies with every cost component broken out, per-pharmacy
allocations (with coordinates, distance and per-item unit prices), and a short
`explanation`. On `infeasible`, `plans` is empty and `missing[]` lists each
short medicine with `required` vs `available`, `reason` explains which filter or
shortage caused it, and `nextSteps` gives logistics options only.

`diagnostics` (extra, not required by the contract) reports which pharmacies were
excluded and why, the solver status per strategy, and the solve time.

`GET /health` and `GET /strategies` are operational endpoints.

Optional request fields beyond the contract: `timeLimitSeconds` (per-request
solver budget, max 120) and `weights.uncertaintyPerUnit`.

## Prescription OCR: `POST /ocr`

Send `multipart/form-data` with a binary `file` part. It accepts a JPEG, a
non-animated PNG, or a PDF (first page only). An optional `vocabulary` text
part holds a JSON array of up to 5,000 entries, each with a string or integer
`id`, a `name`, and up to eight `aliases`. Use name-only aliases in Arabic and
English as appropriate. If multiple IDs represent the same recognized name,
the endpoint will leave an ambiguous match out. With no vocabulary, the
endpoint returns OCR text/tokens but no candidates.

```bash
curl http://localhost:8000/ocr \
  -F 'file=@prescription.jpg' \
  --form-string 'vocabulary=[{"id":"med-1","name":"Paracetamol","aliases":["باراسيتامول"]}]'
```

- `text` is raw OCR output; `language` is the configured `ara+eng`. `tokens`
  stores word text and Tesseract confidence with a one-based `[block, paragraph,
  line]` identifier. No dosages, strengths, quantities, or instructions are
  extracted. Digits may be wrong even when names are correct.
- `candidates` is a ranked list of suggested matches. Each has `text` from the
  OCR, `normalized` matched text, `catalogueId`, `tokenIndices` (zero-based
  indexes into `tokens`), `confidence` (minimum OCR token confidence, 0 to 1),
  and `score` (catalogue string similarity, 0 to 1). Neither score measures
  the probability that the medicine is right. Exact matches require at least
  0.65 token confidence; fuzzy matches require at least 0.80 OCR confidence
  and 0.90 similarity, with a margin over conflicting IDs. The catalogue and
  matching rules can leave valid medicines out, even on a readable photo.
- `quality.resolutionPx` has `width`/`height` after EXIF orientation (or at PDF
  render resolution). The short edge must reach 480 px and the long edge 640 px.
  On the grayscale page (long edge capped at 1800 px), the pixel-intensity
  spread between the 0.5th and 99.5th percentiles must reach 42 out of 255, and
  Laplacian variance must reach 10. `quality.isDocument` only flags visible
  document-like marks; a drawing or altered image can pass. It does not verify
  the document or its provenance. An image failing the gate returns HTTP 200,
  `quality.isUsable: false`, empty text/tokens/candidates, and codes from
  `too_small`, `blurry`, `low_contrast`, and `no_document_content`. Thresholds
  were tried on generated fixtures, not calibrated on patient photos.
- `duplicateHash` fingerprints the normalized grayscale pixels and dimensions
  with SHA-256. It can find identical normalized uploads (including lossless
  re-encodes with unchanged pixels), not photos of the same sheet or arbitrary
  JPEG re-encodes, crops, or rotations. Scope duplicate checks to the same
  patient and use them as a review signal, not a dispensing decision.
- `requiresPharmacistConfirmation` is always `true`. The backend must enforce
  the review step against the original document before any dispensing or order
  creation. Use IDs as optional search suggestions, not as a signed prescription.
  The backend should offer manual entry if OCR finds nothing confidently
  (`manual_entry_recommended`) or leaves out a medicine. Handwriting is
  unreliable. Unmarked sideways photos are not automatically rotated; retake
  or rotate them manually. An OCR timeout returns an empty result with
  `ocr_timeout` plus the manual-entry warning.
- Uploads are capped at 10 MiB, raster images at 20 megapixels, and one OCR request
  can run per process. There is an 8-second limit for PDF rendering and a 12-second
  Tesseract timeout. HTTP 400 means malformed multipart; 413 size limit; 415
  unsupported format; 422 invalid input (including unreadable PDFs); 503 busy
  or Tesseract unavailable. `ocr_busy` includes a `Retry-After` header.

OCR runs locally; it does not call a cloud OCR provider or store prescription
images or results durably. Its temporary OCR artifacts are removed at request
end. Keep this service private behind the authenticated backend, enforce upload
and rate limits there, and avoid recording the upload or OCR contents in logs.
It is not an authentication service for prescriptions.

## Run it

```bash
cd optimization-service
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
# Swagger: http://localhost:8000/docs
```

For local OCR on Linux, install the `tesseract-ocr` executable; the pinned
Arabic and English models already ship in `tessdata/`. The app sets
`TESSDATA_PREFIX` to that directory for Tesseract unless the environment
explicitly overrides it. To run the generated Arabic OCR fixtures, install
`fonts-noto-core` (Noto Naskh Arabic) and use Pillow with libraqm enabled.

Docker (the Dockerfile is written and reviewed but was **not** executed here —
this build environment has no Docker daemon):

```bash
docker build -t roshyti-optimization-service .
docker run --rm -p 8000:8000 roshyti-optimization-service
```

In the root `docker-compose.yml` the backend reaches it at
`http://optimization-service:8000/solve`.

## Tests

```bash
.venv/bin/python -m pytest          # optimizer and OCR tests
.venv/bin/python scripts/baseline_report.py
```

Covered: one pharmacy covers everything; two pharmacies together cover it; a
stock cap forces a split; the cheapest-per-item route loses once delivery is
counted; the nearest pharmacy is not the cheapest; `min_time` and `min_cost`
pick different pharmacies; `min_pharmacies` trades money for fewer stops; a
cheap far pharmacy is excluded by the delivery window; closed pharmacies and
zero-stock lines are excluded; unconfirmed stock loses at equal price and is
flagged when used; one unavailable item, and no eligible pharmacy at all, return
infeasible with the missing quantities; duplicate prescription lines are
aggregated; duplicate pharmacy records cannot invent stock; every plan fulfils
every line and its components add up to its total; solving is deterministic; a
10-pharmacy / 50-stock-line instance solves well inside the test budget; and the
HTTP contract (camelCase keys, validation, OpenAPI) is asserted directly.

### Optimizer vs naive strategies

From `scripts/baseline_report.py`, all figures EGP, identical cost function for
every column:

```
scenario                            engine  pharm   min       nearest cheapest/item
-----------------------------------------------------------------------------------
bundled beats per-item          210.00 EGP      1    30        210.00        260.00
nearest is not cheapest         390.29 EGP      1    30        620.21        390.29
nearest cannot split            170.00 EGP      2    30 cannot fulfil        170.00
stock cap splits order          300.00 EGP      2    30        310.00 cannot fulfil
speed vs cost                   100.00 EGP      1    60        200.00        100.00
default cost preset             162.50 EGP      1    35        162.50        165.50
```

## Assumptions and known limitations

- **Distance is straight-line (haversine).** No road network, no traffic. A
  `transportPerKm` weight converts it to money. Real routing would replace
  `app/costing.py:haversine_km` and nothing else.
- **Delivery time is supplied, not computed.** The backend owns
  `estimatedDeliveryMinutes` per pharmacy; the engine treats it as given.
- **Delivery legs are assumed parallel.** The plan's time is the slowest single
  pharmacy, not the sum.
- **Operating hours are a boolean.** The backend resolves `openNow` from
  `PharmacyOperatingHours`; the engine does not model future opening times, so a
  pharmacy that opens in 20 minutes is currently treated as closed.
- **Reservations are excluded upstream.** If the backend ever sends gross stock,
  the solver will oversell. That contract is stated in the schema docstrings.
- **No substitutes, ever.** A medicine is only sourced from inventory records
  with the exact `medicineId` in the request. There is no generic/brand matching
  and no dose-equivalence logic here, by design.
- **Integer money.** Costs are scaled to piastres for CP-SAT; reported totals are
  rounded to two decimals, so a component sum can differ from the reported total
  by at most one piastre per line.
- **The solver can hit its time limit** on pathological instances (hundreds of
  medicines). It then returns a valid plan that is not proven optimal, flagged in
  `diagnostics.provenOptimal` and in the plan explanation.
- **No medical advice.** Infeasible responses list missing medicines and
  logistics options only. The service never suggests a different medicine, a
  different dose, or a substitute.
