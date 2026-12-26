-- Names that still carried a build marker, and one prescription code that read as a
-- fixture. These are visible to the people signed in as those accounts: the doctor
-- portal header prints the doctor's name and clinic, and the pharmacy portal prints
-- the manager's name.

-- Doctor names: "د. أحمد سمير (تجريبي)" -> "د. أحمد سمير"
UPDATE "doctor_profiles"
SET "fullName" = regexp_replace(btrim(replace("fullName", '(تجريبي)', '')), '\s+', ' ', 'g')
WHERE "fullName" LIKE '%(تجريبي)%';

-- One account was seeded with an English placeholder name.
UPDATE "doctor_profiles"
SET "fullName" = 'د. كريم فؤاد'
WHERE "fullName" = 'Dr. Roshyti Demo';

-- Clinics: "عيادة روشيتي التجريبية" -> "عيادة روشيتي"
UPDATE "doctor_profiles"
SET "clinicName" = regexp_replace(btrim(replace("clinicName", 'التجريبية', '')), '\s+', ' ', 'g')
WHERE "clinicName" LIKE '%التجريبية%';

-- Pharmacy manager accounts: "صيدلية النور - الدقي (تجريبية) - مدير" -> "صيدلية النور - الدقي - مدير"
UPDATE "users"
SET "fullName" = regexp_replace(btrim(replace("fullName", '(تجريبية)', '')), '\s+', ' ', 'g')
WHERE "fullName" LIKE '%(تجريبية)%';

UPDATE "users"
SET "fullName" = regexp_replace(btrim(replace("fullName", '(تجريبي)', '')), '\s+', ' ', 'g')
WHERE "fullName" LIKE '%(تجريبي)%';

-- The one prescription code that spelled out where it came from.
UPDATE "prescriptions"
SET "verificationCode" = 'RX4K7Q9M2'
WHERE "verificationCode" = 'RXSEED0001';
