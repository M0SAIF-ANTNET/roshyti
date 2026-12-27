-- The seeded electronic prescription was given a nine-character code, so the
-- dashed display (RX-XXXX-XXXX) fell back to the raw string and the code looked
-- different from every real one. Codes are ten characters: "RX" plus eight.
-- The signature covers the clinical content, not the code, so this rewrite
-- leaves the prescription's signature valid.
UPDATE "prescriptions"
SET "verificationCode" = 'RX4K7Q9M2T'
WHERE "verificationCode" = 'RX4K7Q9M2';
