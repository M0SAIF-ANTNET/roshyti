# Doctors, electronic prescriptions, prescription-required rules, direct purchase and OCR

This document describes the API surface added for four things: a verified DOCTOR
role with server-signed electronic prescriptions, enforcement of
`Medicine.requiresPrescription`, a direct over-the-counter purchase path, and the
wired-up OCR endpoint. The frontend is rebuilt separately against these shapes.

Everything below is under the existing prefix `/api`.

## 1. Doctor accounts

### Register (public)

`POST /api/auth/register/doctor`

```json
{
  "email": "doctor@roshyti.demo",
  "phone": "01098765432",
  "password": "Doctor@1234",
  "fullName": "د. سلمى فتحي",
  "licenseNumber": "EG-MD-2026-0001",
  "specialty": "باطنة",
  "clinicName": "عيادة الشفاء",
  "clinicAddress": "12 شارع التحرير، الدقي",
  "latitude": 30.0381,
  "longitude": 31.2122
}
```

Response 201 is the same auth payload as patient and pharmacy registration
(`user`, `accessToken`, `refreshToken`, …) with `user.role = "DOCTOR"` and
`user.status = "PENDING"`. The account and its doctor profile start PENDING;
login is refused with `401 "This account is pending approval."` until an
administrator approves it.

### Admin approval

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/admin/doctors?status=&q=&page=&limit=` | list doctor profiles with `user`, `_count.prescriptions` |
| POST | `/api/admin/doctors/:id/approve` | approve; also sets the user ACTIVE |
| POST | `/api/admin/doctors/:id/reject` | `{ "reason": "..." }`; sets the user SUSPENDED and revokes sessions |
| POST | `/api/admin/doctors/:id/suspend` | `{ "reason": "..." }`; same effect as reject, for an approved doctor |

`:id` is the **doctor profile id**, not the user id.

### Doctor profile

`GET /api/doctor/profile` returns the profile plus
`prescriptionsByStatus: [{status, count}]` and `canIssuePrescriptions: boolean`.

## 2. Electronic prescriptions

### Issue and sign

`POST /api/doctor/prescriptions` (DOCTOR role, approved profile required)

```json
{
  "patientPhone": "01012345678",
  "issuedAt": "2026-12-22",
  "notes": "وصفة إلكترونية",
  "items": [
    { "medicineId": "uuid", "quantity": 2, "dosage": "قرص كل 12 ساعة", "instructions": "بعد الأكل 7 أيام" }
  ]
}
```

Send exactly one of `patientPhone`, `patientEmail`, or `issueClaimCode: true`.

Response 201:

```json
{
  "prescription": {
    "id": "uuid", "patientId": "uuid | null", "status": "CONFIRMED",
    "origin": "ELECTRONIC", "doctorId": "uuid", "doctorName": "د. سلمى فتحي",
    "issuedAt": "2026-12-22T00:00:00.000Z", "signedAt": "…",
    "signature": "64 hex chars", "signaturePayloadHash": "64 hex chars",
    "verificationCode": "RX6Q8V3PPB", "claimCode": null,
    "items": [{ "id": "uuid", "medicineId": "uuid", "rawName": "…", "quantity": 2, "dosage": "…", "instructions": "…", "position": 0 }]
  },
  "signature": { "algorithm": "HMAC-SHA256", "value": "…", "payloadHash": "…", "signedAt": "…" },
  "verification": { "code": "RX-6Q8V-3PPB", "checkAt": "/api/prescriptions/verify/RX-6Q8V-3PPB", "note": "…" },
  "claimCode": { "code": "CLM-7K4P-9Q2M", "expiresAt": "…", "note": "…" } | null
}
```

A prescription issued against a phone or email is created `CONFIRMED`: the
doctor signed it, so the patient does not confirm it again. A prescription issued
against a claim code has `patientId: null` and stays `DRAFT` until claimed.

**What is signed.** The canonical payload is
`{v, prescriptionId, doctor{id,name,licenseNumber}, issuedAt, items[{medicineId, medicineName, quantity, dosage, instructions}]}`
serialised by `canonicalPayload()` in `src/common/prescriptions/signing.ts`, with
a fixed field order and no optional whitespace. The HMAC-SHA256 key is
`PRESCRIPTION_SIGNING_SECRET`. Verification recomputes the payload from the rows
as they are stored, so editing an item, the issue date or the doctor breaks the
signature. The patient's identity is deliberately not part of the payload, which
is what allows a claim-code prescription to be signed before it has a patient.

### List and read (doctor)

`GET /api/doctor/prescriptions?page=&limit=` and
`GET /api/doctor/prescriptions/:id` (includes the patient and the pharmacist
checks).

### Claim (patient)

`POST /api/prescriptions/claim` body `{ "code": "CLM-7K4P-9Q2M" }`

Checks the code exists, is unclaimed, unexpired, and that the signature still
verifies, then sets the patient, `CONFIRMED`, `claimedAt`, and consumes the code.
Response: `{ prescription, claimedAt, verification: { code, note } }`.

### Verify (public, anonymous)

`GET /api/prescriptions/verify/:code` — the code may be sent with or without
dashes and in any case (`rx-6q8v-3ppb` works). Throttled to 30 requests/minute.

```json
{
  "valid": true,
  "status": "VALID",
  "code": "RX-6Q8V-3PPB",
  "doctor": { "name": "د. سلمى فتحي", "licenseNumber": "EG-MD-TEST-10348", "specialty": "باطنة" },
  "issuedAt": "2026-12-22",
  "itemCount": 2,
  "dispensed": false,
  "pharmacistChecked": false,
  "firstCheckedAt": null,
  "algorithm": "HMAC-SHA256",
  "note": "…"
}
```

`status` is `VALID`, `UNKNOWN` (no such code) or `INVALID_SIGNATURE`. On the
last two, the body is only `{valid, status, code, note}`. The endpoint never
returns the patient, the medicine names or the dosage, and it always answers
200 so it cannot be used to enumerate prescriptions quickly.

`dispensed` is true once the prescription is `FULFILLED`. `pharmacistChecked`
reports whether any pharmacy recorded a physical check.

## 3. Prescription-required medicines

The rule lives in `src/common/prescriptions/prescription-rules.ts` and is used by
both paths:

- `POST /api/optimization/requests` refuses to plan a prescription-only medicine
  when the patient has no confirmed prescription covering it;
- `POST /api/orders` checks again at purchase time, because a plan can outlive
  the prescription that justified it.

A prescription counts as confirmed when it belongs to the patient, its status is
`CONFIRMED`, `OPTIMIZING`, `OPTIMIZED` or `ORDERED`, and, for an ELECTRONIC
prescription, its signature still verifies.

The refusal is HTTP 400 with the blocking medicines named:

```json
{
  "statusCode": 400,
  "message": "These medicines require a prescription and no confirmed prescription covers them for this patient: روشيتي-أتورفاستاتين 20 mg",
  "blockingMedicines": [
    { "medicineId": "uuid", "name": "روشيتي-أتورفاستاتين 20 mg", "reason": "NOT_ON_CONFIRMED_PRESCRIPTION" }
  ]
}
```

`reason` is `PRESCRIPTION_REQUIRED` when there is no prescription at all, and
`NOT_ON_CONFIRMED_PRESCRIPTION` when there is one that does not contain the
medicine. The order path also returns `prescriptionCheck` with the coverage
verdict (`MISSING`, `NOT_CONFIRMED`, `BAD_SIGNATURE`, `EMPTY`).

### Pharmacist confirmation

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/pharmacy/orders/:id/prescription-check` | `{ "note": "…" }`; records that this pharmacy checked the document |
| GET | `/api/pharmacy/orders/:id` | now also returns `prescriptionCheck` and `prescriptionRequired` |

The allocation cannot move to `READY_FOR_PICKUP`, `OUT_FOR_DELIVERY` or
`COMPLETED` until the check exists for that pharmacy and prescription; the
attempt returns 409 with the instruction to check first. Over-the-counter orders
have no prescription, so the gate does not apply to them.

The check response reports `electronicSignatureValid` and `signatureReason`
alongside the check, so the portal can show the signature result next to the
human confirmation. The signature result is information for the pharmacist; the
check itself is the pharmacist's own statement.

## 4. Direct over-the-counter purchase

`POST /api/optimization/requests` now accepts either a prescription or a basket:

```json
{ "items": [{ "medicineId": "uuid", "quantity": 2 }], "fulfillmentMethod": "PICKUP", "addressId": "uuid" }
```

Exactly one of `prescriptionId` and `items` is required. The same solver, the
same weights and the same stored money are used; the request row records
`kind: "DIRECT"` and the basket in `directItems`, and `prescriptionId` is null.
A basket containing a prescription-only medicine is refused with the blocking
names (HTTP 400).

`POST /api/orders` works unchanged with a plan from such a request. The order
then has `prescriptionId: null` and `origin: "DIRECT_PURCHASE"`.

## 5. OCR

`POST /api/prescriptions/:id/ocr` (PATIENT, multipart, field `file`: JPEG, PNG or
PDF, up to `MAX_PRESCRIPTION_FILE_MB`). The upload is also stored as a
prescription file, so the pharmacist can check the original later.

The backend builds the vocabulary from the active catalogue (brand name as
`name`; generic name, active ingredient and the brand core without the house
prefix and strength as `aliases`, at most 5,000 entries) and calls the
optimization service's `POST /ocr`.

Response 201:

```json
{
  "extractionId": "uuid",
  "prescriptionId": "uuid",
  "fileId": "uuid",
  "usable": true,
  "quality": { "isDocument": true, "blurScore": 491.17, "contrastScore": 232,
               "resolutionPx": {"width": 1240, "height": 1754}, "isUsable": true, "problems": [] },
  "problems": [],
  "duplicate": { "hash": "…", "seenBefore": false, "firstSeenAt": null,
                 "previousExtractionId": null, "previousPrescriptionId": null, "note": "…" },
  "suggestions": [
    { "catalogueId": "uuid",
      "medicine": { "id": "uuid", "brandName": "…", "genericName": "…", "strength": "20 mg",
                    "packSize": "…", "requiresPrescription": true },
      "text": "|أتورفاستاتين", "normalized": "…", "confidence": 0.9, "score": 1, "tokenIndices": [7] }
  ],
  "suggestionCount": 1,
  "warnings": [],
  "manualEntryRecommended": false,
  "rawText": "…",
  "requiresPharmacistConfirmation": true,
  "authenticity": "These are search suggestions from an OCR pass. Nothing here proves the prescription is authentic…",
  "next": "Confirm each suggestion yourself with POST /api/prescriptions/:id/items, or type the medicines manually. Nothing was added for you."
}
```

Rules this endpoint keeps:

- it never creates, edits or confirms an item — the patient applies a suggestion
  through the existing `POST /api/prescriptions/:id/items`;
- when the quality gate fails, `usable` is false, `problems` carries the codes
  (`too_small`, `blurry`, `low_contrast`, `no_document_content`) and
  `suggestions` is empty, so the frontend falls back to manual entry;
- the raw text, the quality report, the candidates and the duplicate hash are
  stored per patient in `prescription_ocr_extractions`, and uploading the same
  image again reports `duplicate.seenBefore` with the first upload's time;
- a MANUAL prescription that gets a document analysed becomes `SCANNED`;
- nothing in the response or the database says the document is authentic. The
  pharmacist check is the only verification that counts.

OCR failures map to: 400 for an unreadable file or a rejected upload, 413 for an
oversized image, 503 when the OCR service is busy or unreachable (with a message
telling the patient to enter the medicines manually).
