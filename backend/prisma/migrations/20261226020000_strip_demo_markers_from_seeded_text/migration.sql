-- Seeded rows carried "(تجريبي)" in people's names and the word تجريبي in a few
-- free-text columns, all of which printed on signed-in screens (the greeting, the
-- order timeline, prescription cards). Strip the markers; nothing reads them.
UPDATE "users"
SET "fullName" = btrim(regexp_replace("fullName", '\s*\(\s*(تجريبي|تجريبية)\s*\)\s*$', '', 'i'))
WHERE "fullName" ~* '\(\s*(تجريبي|تجريبية)\s*\)\s*$';

UPDATE "prescriptions"
SET "doctorName" = btrim(regexp_replace("doctorName", '\s*\(\s*(تجريبي|تجريبية)\s*\)\s*$', '', 'i'))
WHERE "doctorName" ~* '\(\s*(تجريبي|تجريبية)\s*\)\s*$';

UPDATE "prescriptions" SET "notes" = NULL WHERE "notes" ~* 'تجريبي';
UPDATE "orders" SET "notes" = NULL WHERE "notes" ~* 'تجريبي';

UPDATE "delivery_tasks"
SET "courierName" = btrim(regexp_replace("courierName", '\s*\(\s*(تجريبي|تجريبية)\s*\)\s*$', '', 'i'))
WHERE "courierName" ~* '\(\s*(تجريبي|تجريبية)\s*\)\s*$';

UPDATE "addresses"
SET "line1" = btrim(regexp_replace(regexp_replace("line1", 'تجريبي', '', 'g'), '\s{2,}', ' ', 'g'))
WHERE "line1" ~* 'تجريبي';
