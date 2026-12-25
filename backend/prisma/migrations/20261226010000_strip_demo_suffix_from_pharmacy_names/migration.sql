-- The seeded pharmacy names carried a "(تجريبية)" suffix as a build-time marker.
-- Nothing reads it; it only showed up in the name a patient sees. Strip it from
-- every row, and keep the statement idempotent so a re-run is a no-op.
UPDATE "pharmacies"
SET "name" = btrim(regexp_replace("name", '\s*\(\s*(تجريبية|تجريبي|ديمو|demo|test)\s*\)\s*$', '', 'i'))
WHERE "name" ~* '\(\s*(تجريبية|تجريبي|ديمو|demo|test)\s*\)\s*$';
