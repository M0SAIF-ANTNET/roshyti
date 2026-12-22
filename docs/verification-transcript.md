# Verification transcript

Everything below was run in this sandbox against a disposable PostgreSQL cluster.
Responses are verbatim except for long tokens, which are shortened where marked.

## Environment

- PostgreSQL 16.16 (Ubuntu 16.16-1.pgdg22.04+1) with PostGIS 3.7, data directory
  `/tmp/pgdata`, unix socket `/tmp/pgsock` port 5432, `listen_addresses = ''`
  (socket only), started as the unprivileged sandbox user from binaries unpacked
  into `/workspace/pg16`. No system packages were installed and no service was
  registered.
- `prisma migrate deploy` applied `20261222000000_init`, `20261222000100_postgis`
  and `20261222120000_doctor_eprescriptions`.
- Seed: `npx ts-node prisma/seed.ts`, three consecutive runs on one fresh
  database, each finishing with every dataset check `PASS` and the same
  `fixtureSha256` (3 doctor profiles, 1 signed electronic prescription,
  4 prescriptions, 16 users, 4 roles).
- Backend: `node dist/main.js` on port 4000, `OPTIMIZATION_SERVICE_URL=http://127.0.0.1:8000`.
- Optimization service: `uvicorn app.main:app` with its own pytest suite (51
  tests) passing, tesseract 4.1.1 with `ara+eng`.

## 1. Doctor account, approval and signing

`POST /api/auth/register/doctor`

```json
{"user":{"id":"720e8f2d-…","email":"doctor-10348@roshyti.demo","phone":"+201088843302","fullName":"د. سلمى فتحي","role":"DOCTOR","status":"PENDING"},"accessToken":"eyJhbGciOiJIUzI1NiIs…","refreshToken":"175fd418-…","accessTokenExpiresIn":"15m"}
```

Login before approval:

```json
{"statusCode":401,"error":"Unauthorized","message":"This account is pending approval.","path":"/api/auth/login"}
```

`POST /api/admin/doctors/020da142-b14c-4fbc-950d-da5a8d09c663/approve` returned the
profile with `"status":"APPROVED"` and `"approvedAt":"2026-12-22T19:59:15.384Z"`,
and the user became `ACTIVE` so the doctor could sign in.

`POST /api/doctor/prescriptions` (patient named by phone, two items)

```json
{"prescription":{"id":"2a4df310-cb21-4c2b-b131-a21486222bbb","patientId":"e8318d57-…-000200000001","status":"CONFIRMED","origin":"ELECTRONIC","doctorName":"د. سلمى فتحي","doctorId":"020da142-…","issuedAt":"2026-12-22T00:00:00.000Z","signature":"b626804a096e89c71c6c0aba26b0067c022db6b4cdc2c0778c9d9603171b154e","signaturePayloadHash":"8fce0157726fbd393b25af5a40a27cbc4409446133ed439d7694c8469b1f76e9","signedAt":"2026-12-22T19:59:15.548Z","verificationCode":"RX6Q8V3PPB","claimCode":null,"items":[{"position":0,"rawName":"روشيتي-أتورفاستاتين 20 mg","quantity":2,"dosage":"قرص كل 12 ساعة","instructions":"بعد الأكل 7 أيام"},{"position":1,"rawName":"روشيتي-أسبرين 81 mg","quantity":1,"dosage":"قرص يومياً","instructions":"قبل النوم"}]},"signature":{"algorithm":"HMAC-SHA256","value":"b626804a…","payloadHash":"8fce0157…","signedAt":"2026-12-22T19:59:15.548Z"},"verification":{"code":"RX-6Q8V-3PPB","checkAt":"/api/prescriptions/verify/RX-6Q8V-3PPB"},"claimCode":null}
```

Claim-code variant (`"issueClaimCode": true`, no patient):

```json
{"prescriptionId":"fe6a08e6-e243-4410-ba12-4410a06ae64b","patientId":null,"status":"DRAFT","origin":"ELECTRONIC","verificationCode":"RX-ZKR2-PT72","claimCode":"CLM-WF9C-FQBT","claimExpires":"2027-01-05T20:08:00.599Z","signature":"d2d31ccfbbcb3d11f01f86e71f468441…"}
```

`POST /api/prescriptions/claim` with `CLM-WF9C-FQBT`:

```json
{"patientId":"e8318d57-…-000200000002","status":"CONFIRMED","claimedAt":"2026-12-22T20:08:00.672Z","claimCode":null,"verification":{"code":"RX-ZKR2-PT72","note":"The prescription is signed by the doctor named on it and is now yours. You can request plans for it."}}
```

Redeeming the same code again: `HTTP 404 {"message":"No prescription matches that claim code"}`.

## 2. Verification endpoint

`GET /api/prescriptions/verify/RX-6Q8V-3PPB` (no token):

```json
{"valid":true,"status":"VALID","code":"RX-6Q8V-3PPB","doctor":{"name":"د. سلمى فتحي","licenseNumber":"EG-MD-TEST-10348","specialty":"باطنة"},"issuedAt":"2026-12-22","itemCount":2,"dispensed":false,"pharmacistChecked":false,"firstCheckedAt":null,"algorithm":"HMAC-SHA256","note":"Valid means the clinical content matches the signature of the doctor named above. It is not a dispensing decision; the pharmacist still checks the original document."}
```

Tampering with one item quantity in the database (`update prescription_items set quantity = 9`):

```json
{"valid":false,"status":"INVALID_SIGNATURE","code":"RX-6Q8V-3PPB","note":"The stored clinical content does not match this prescription's signature. Do not dispense on the strength of this code."}
```

Replacing the stored signature with `repeat('0', 64)`:

```json
{"valid":false,"status":"INVALID_SIGNATURE","code":"RX-6Q8V-3PPB","note":"The stored clinical content does not match this prescription's signature. Do not dispense on the strength of this code."}
```

Restoring both, the code validates again with `"valid":true`.

No patient id, medicine name or dosage appears in any of these responses.

## 3. Prescription-required enforcement

Optimization for the signed prescription: `status: "SUCCEEDED"`, three plans,
`LOWEST_COST 419.83 EGP / 1 pharmacy`, `FASTEST 384.45 EGP / 2 pharmacies`.

Order with the prescription confirmed — `HTTP 201`:

```json
{"orderNumber":"RSH-261222-3728","status":"PENDING_CONFIRMATION","origin":"PRESCRIPTION_PLAN","prescriptionId":"2a4df310-…","totalAmount":"419.83"}
```

Prescription moved to `DRAFT` (no longer confirmed for this patient), same order body:

```json
{"statusCode":400,"error":"Bad Request","message":"These medicines require a prescription and no confirmed prescription covers them for this patient: روشيتي-أتورفاستاتين 20 mg","path":"/api/orders"}
```

Prescription set back to `CONFIRMED`, identical body — `HTTP 201`:

```json
{"orderNumber":"RSH-261222-6295","status":"PENDING_CONFIRMATION","origin":"PRESCRIPTION_PLAN","prescriptionId":"2a4df310-…","totalAmount":"384.45"}
```

## 4. Pharmacist confirmation gate

`POST /api/pharmacy/orders/3f66efd3-…/status` with `{"status":"READY_FOR_PICKUP"}` before any check:

```json
{"statusCode":409,"error":"Conflict","message":"Check the prescription document first: POST /api/pharmacy/orders/:id/prescription-check. The order cannot move to ready or completed until this pharmacy has recorded that check.","path":"/api/pharmacy/orders/3f66efd3-…/status"}
```

`POST /api/pharmacy/orders/3f66efd3-…/prescription-check`:

```json
{"check":{"id":"8eea4100-…","prescriptionId":"2a4df310-…","pharmacyId":"e8318d57-…-000500000000","orderId":"3f66efd3-…","checkedByUserId":"e8318d57-…-000200000003","note":"طابقت الوصفة الإلكترونية مع الأصل","checkedAt":"2026-12-22T20:00:58.537Z"},"electronicSignatureValid":true,"signatureReason":"OK"}
```

The same transition afterwards: `HTTP 201 {"status":"READY_FOR_PICKUP"}`.

The public code then reports `"pharmacistChecked":true,"firstCheckedAt":"2026-12-22T20:00:58.537Z"`.

## 5. Direct over-the-counter purchase

`POST /api/optimization/requests` with `{"items":[{"medicineId":"<otc>","quantity":2}],"fulfillmentMethod":"PICKUP"}`:

```json
{"status":"SUCCEEDED","plans":[{"kind":"LOWEST_COST","total":"169.68","pharmacies":1},{"kind":"FASTEST","total":"169.68","pharmacies":1},{"kind":"MINIMUM_PHARMACIES","total":"169.68","pharmacies":1}]}
```

`POST /api/orders` for that plan — `HTTP 201`:

```json
{"orderNumber":"RSH-261222-9406","status":"PENDING_CONFIRMATION","origin":"DIRECT_PURCHASE","prescriptionId":null,"totalAmount":"169.68","items":[["روشيتي-أسبرين 81 mg (30 tablets)",2]]}
```

The same call with a prescription-only medicine in the basket:

```json
{"statusCode":400,"error":"Bad Request","message":"These medicines require a prescription and cannot be bought directly: روشيتي-أتورفاستاتين 20 mg","path":"/api/optimization/requests"}
```

## 6. OCR

`POST /api/prescriptions/:id/ocr` with a printed Arabic page (1240×1754, Noto
Naskh Arabic, RTL) containing the catalogue names:

```json
{"usable":true,"problems":[],"quality":{"isUsable":true,"isDocument":true,"blurScore":491.17,"contrastScore":232,"resolutionPx":{"width":1240,"height":1754}},"suggestionCount":1,"duplicate":{"seenBefore":false},"warnings":[],"manualEntryRecommended":false,"requiresPharmacistConfirmation":true,"rawText":"وصفة طبية إلكترونية\n\nد. سلمى فتحي || أخصائية باطنة\n\nالمريض: منى عبد الرحمن\n\nروشيتي | |أتورفاستاتين [] قرص كل 12 ساعة\nروشيتي | |أزيئرومايسين 1 قرص يومياً بعد الأكل\nالتاريخ: 22][12][","suggestions":[{"medicine":{"brandName":"روشيتي-أتورفاستاتين","strength":"20 mg","requiresPrescription":true},"text":"|أتورفاستاتين","confidence":0.9,"score":1}]}
```

The second printed medicine was not matched: OCR read `أزيئرومايسين` where the
catalogue has `أزيثرومايسين`, and the fuzzy rule requires 0.90 similarity. The
endpoint says so by leaving it out; it does not guess.

Same image again: `"duplicate":{"seenBefore":true,"firstSeenAt":"2026-12-22T20:08:01.227Z","previousExtractionId":"8e93e617-…"}`.

Blurred page (Gaussian radius 14):

```json
{"usable":false,"problems":["blurry","low_contrast"],"quality":{"isUsable":false,"isDocument":true,"blurScore":0.18,"contrastScore":40},"suggestionCount":0,"warnings":["manual_entry_recommended"],"manualEntryRecommended":true,"requiresPharmacistConfirmation":true,"rawText":""}
```

After three OCR uploads the prescription still had exactly the one item the
patient typed by hand (`origin` had moved from `MANUAL` to `SCANNED`), and the
stored rows were:

```
9ee94750a1db6560e8283b39186aa17b07cac83006341d87dc3061fbada584cb|t|f|184
9ee94750a1db6560e8283b39186aa17b07cac83006341d87dc3061fbada584cb|t|f|184
410aaa4b9cbf7e9a50deba91f664f83092e2ac0c7cf81887bbbcd000982ff22c|f|f|0
```

(`duplicateHash | usable | duplicateOfId set | raw text length`)

## 7. Static checks

```
prisma validate   -> The schema at prisma/schema.prisma is valid
prisma generate   -> Generated Prisma Client (v6.19.3)
npm run build     -> tsc -p tsconfig.build.json && tsc -p tsconfig.seed.json, no output
jest              -> Test Suites: 9 passed, Tests: 43 passed
optimization-service: python3 -m pytest -> 51 passed
```
