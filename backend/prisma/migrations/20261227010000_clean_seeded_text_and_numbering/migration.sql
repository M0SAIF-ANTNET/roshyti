-- Seeded rows carried two kinds of text a real visitor could read: a "(simulated)"
-- marker and English fixture sentences written for the seed script. This rewrites
-- them in the language the app speaks, and gives the seeded orders and licences
-- numbers that look like the app's own.
--
-- The fake-looking national codes and barcodes on medicines are deliberately left
-- alone: they are what stops a seeded code from being mistaken for a real drug code.

-- ---------------------------------------------------------------------------
-- 1. Licence numbers
-- ---------------------------------------------------------------------------
UPDATE "pharmacies"
SET "licenseNumber" = 'PH-EG-20' || substring("licenseNumber" from 11)
WHERE "licenseNumber" LIKE 'SIM-EG-PH-%';

UPDATE "doctor_profiles"
SET "licenseNumber" = 'MD-EG-20' || substring("licenseNumber" from 11)
WHERE "licenseNumber" LIKE 'SIM-EG-MD-%';

-- ---------------------------------------------------------------------------
-- 2. Order numbers, and every notification that quoted the old one
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE order_number_map ON COMMIT DROP AS
SELECT
  "id",
  "orderNumber" AS old_number,
  'RSH-' || to_char("placedAt", 'YYMMDD') || '-' || lpad(substring("orderNumber" from 10), 6, '0') AS new_number
FROM "orders"
WHERE "orderNumber" LIKE 'SIM-ROSH-%';

UPDATE "notifications" n
SET "body" = replace(n."body", m.old_number, m.new_number)
FROM order_number_map m
WHERE n."body" LIKE '%' || m.old_number || '%';

UPDATE "notifications" n
SET "data" = jsonb_set(n."data", '{params,orderNumber}', to_jsonb(m.new_number))
FROM order_number_map m
WHERE n."data" IS NOT NULL
  AND n."data" -> 'params' ->> 'orderNumber' = m.old_number;

UPDATE "orders" o
SET "orderNumber" = m.new_number
FROM order_number_map m
WHERE o."id" = m."id";

-- ---------------------------------------------------------------------------
-- 3. Catalogue text
-- ---------------------------------------------------------------------------
UPDATE "medicines"
SET "manufacturer" = replace("manufacturer", ' (simulated)', '')
WHERE "manufacturer" LIKE '% (simulated)%';

UPDATE "medicines"
SET "description" = NULL
WHERE "description" = 'طلب مسجل في النظام.';

UPDATE "orders"
SET "notes" = NULL
WHERE "notes" = 'طلب مسجل في النظام.';

-- ---------------------------------------------------------------------------
-- 4. Notes and reasons written by the seed script
-- ---------------------------------------------------------------------------
UPDATE "orders"
SET "cancellationReason" = 'أُلغي قبل الدفع.'
WHERE "cancellationReason" = 'Cancelled by the simulated patient before checkout';

UPDATE "orders"
SET "cancellationReason" = 'أُلغي بناءً على طلب العميل.'
WHERE "cancellationReason" = 'طلب اختبار';

UPDATE "order_status_events"
SET "note" = 'الطلب اتعمل'
WHERE "note" = 'Simulated checkout created';

UPDATE "order_status_events"
SET "note" = CASE substring("note" from 25)
  WHEN 'PENDING_CONFIRMATION' THEN 'الطلب مستني تأكيد الصيدلية'
  WHEN 'PHARMACY_CONFIRMATION' THEN 'الصيدليات بتأكد الأصناف'
  WHEN 'RESERVED' THEN 'الأدوية اتحجزت'
  WHEN 'PAYMENT_PENDING' THEN 'بانتظار الدفع'
  WHEN 'PROCESSING' THEN 'الصيدلية بتحضّر الطلب'
  WHEN 'READY_FOR_PICKUP' THEN 'الطلب جاهز للاستلام'
  WHEN 'OUT_FOR_DELIVERY' THEN 'الطلب في الطريق'
  WHEN 'COMPLETED' THEN 'الطلب اتسلم'
  WHEN 'CANCELLED' THEN 'الطلب اتلغى'
  WHEN 'PARTIALLY_FULFILLED' THEN 'اتنفذ جزء من الطلب'
  ELSE 'تحديث حالة الطلب'
END
WHERE "note" LIKE 'Simulated transition to %';

UPDATE "payments"
SET "failureReason" = 'الدفع ماكملش.'
WHERE "failureReason" = 'Simulated mock payment did not complete';

UPDATE "pharmacy_order_allocations"
SET "rejectionReason" = 'الصيدلية ماقدرتش توفّر الأصناف.'
WHERE "rejectionReason" = 'Simulated pharmacy rejection';

UPDATE "pharmacies"
SET "suspensionReason" = 'الصيدلية مقفولة.'
WHERE "suspensionReason" = 'Permanently closed (simulated)';

UPDATE "doctor_profiles"
SET "rejectionReason" = 'مش قادرين نتحقق من الترخيص.'
WHERE "rejectionReason" = 'Licence could not be verified (simulated)';

-- ---------------------------------------------------------------------------
-- 5. Existing notifications learn their event, so the app can show them in the
--    reader's language. Rows without a key keep the text they were written with.
-- ---------------------------------------------------------------------------
UPDATE "notifications"
SET "data" = coalesce("data", '{}'::jsonb) || jsonb_build_object(
  'key', 'orderPlaced',
  'params', jsonb_build_object('orderNumber', substring("body" from 'Order ([A-Z0-9-]+)'))
)
WHERE "title" = 'Order placed';

UPDATE "notifications"
SET "data" = coalesce("data", '{}'::jsonb) || jsonb_build_object(
  'key', 'orderToConfirm',
  'params', jsonb_build_object('orderNumber', substring("body" from 'Order ([A-Z0-9-]+)'))
)
WHERE "title" = 'New order to confirm';

UPDATE "notifications"
SET "data" = coalesce("data", '{}'::jsonb) || jsonb_build_object(
  'key', 'orderCancelled',
  'params', jsonb_build_object('orderNumber', substring("body" from 'Order ([A-Z0-9-]+)'))
)
WHERE "title" = 'Order cancelled';

UPDATE "notifications"
SET "data" = coalesce("data", '{}'::jsonb) || jsonb_build_object(
  'key', 'plansReady',
  'params', jsonb_build_object('count', substring("body" from '^([0-9]+)'))
)
WHERE "title" = 'Fulfillment plans are ready';

UPDATE "notifications"
SET "data" = coalesce("data", '{}'::jsonb) || jsonb_build_object('key', 'planInfeasible', 'params', '{}'::jsonb)
WHERE "title" = 'No feasible plan yet';

UPDATE "notifications"
SET "data" = coalesce("data", '{}'::jsonb) || jsonb_build_object(
  'key', 'transferProof',
  'params', jsonb_build_object('orderNumber', substring("body" from 'Order ([A-Z0-9-]+)'))
)
WHERE "title" = 'Transfer proof to check';

UPDATE "notifications"
SET "data" = coalesce("data", '{}'::jsonb) || jsonb_build_object(
  'key', 'transferConfirmed',
  'params', jsonb_build_object(
    'pharmacy', split_part("body", ' confirmed receiving', 1),
    'orderNumber', substring("body" from 'order ([A-Z0-9-]+)')
  )
)
WHERE "title" = 'Transfer confirmed';

UPDATE "notifications"
SET "data" = coalesce("data", '{}'::jsonb) || jsonb_build_object(
  'key', 'transferRejected',
  'params', jsonb_build_object(
    'pharmacy', split_part("body", ' could not confirm', 1),
    'orderNumber', substring("body" from 'order ([A-Z0-9-]+)'),
    'reason', substring("body" from ': (.*)$')
  )
)
WHERE "title" = 'Transfer not confirmed';

UPDATE "notifications"
SET "data" = coalesce("data", '{}'::jsonb) || jsonb_build_object(
  'key', 'prescriptionIssued',
  'params', jsonb_build_object(
    'doctor', split_part("body", ' issued an electronic', 1),
    'count', substring("body" from 'with ([0-9]+) medicine')
  )
)
WHERE "title" = 'New electronic prescription';

UPDATE "notifications"
SET "data" = coalesce("data", '{}'::jsonb) || jsonb_build_object('key', 'accountUpdated', 'params', '{}'::jsonb)
WHERE "title" = 'Account updated';

UPDATE "notifications"
SET "data" = coalesce("data", '{}'::jsonb) || jsonb_build_object(
  'key', 'allocationConfirmed',
  'params', '{}'::jsonb
)
WHERE "title" = 'Pharmacy confirmed your order';

UPDATE "notifications"
SET "data" = coalesce("data", '{}'::jsonb) || jsonb_build_object(
  'key', 'allocationRejected',
  'params', jsonb_build_object('pharmacy', split_part("body", ' could not fulfil', 1))
)
WHERE "title" = 'Part of your order was rejected';

UPDATE "notifications"
SET "data" = coalesce("data", '{}'::jsonb) || jsonb_build_object(
  'key', 'orderStatus',
  'params', jsonb_build_object('status', substring("body" from 'now ([A-Z_]+)'))
)
WHERE "title" = 'Order updated';

UPDATE "notifications"
SET "data" = coalesce("data", '{}'::jsonb) || jsonb_build_object(
  'key', 'prescriptionChecked',
  'params', jsonb_build_object('pharmacy', split_part("body", ' recorded that', 1))
)
WHERE "title" = 'Pharmacy checked your prescription';

UPDATE "notifications"
SET "data" = coalesce("data", '{}'::jsonb) || jsonb_build_object('key', 'doctorApproved', 'params', '{}'::jsonb)
WHERE "title" = 'Doctor account approved';

UPDATE "notifications"
SET "data" = coalesce("data", '{}'::jsonb) || jsonb_build_object('key', 'pharmacyApproved', 'params', '{}'::jsonb)
WHERE "title" = 'Pharmacy approved';

UPDATE "notifications"
SET "data" = coalesce("data", '{}'::jsonb) || jsonb_build_object(
  'key', 'pharmacyStatus',
  'params', jsonb_build_object('status', upper(substring("title" from '^Pharmacy (.*)$')), 'reason', '')
)
WHERE "title" LIKE 'Pharmacy %' AND "title" <> 'Pharmacy approved';

UPDATE "notifications"
SET "data" = coalesce("data", '{}'::jsonb) || jsonb_build_object(
  'key', 'doctorStatus',
  'params', jsonb_build_object('status', upper(substring("title" from '^Doctor account (.*)$')), 'reason', '')
)
WHERE "title" LIKE 'Doctor account %' AND "title" <> 'Doctor account approved';
