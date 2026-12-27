-- Stripping the plus sign from combination generics left names like
-- "Cairovia Amoxicillin  Clavulanic Acid 033" with a double space.
UPDATE "medicines"
SET "brandName" = btrim(regexp_replace("brandName", ' +', ' ', 'g'))
WHERE "brandName" ~ '  ';
