-- The generated part of the catalog was built from the first eight letters of
-- the generic name, so a pharmacy read "SahraLab Amlodipi 102" and "DeltaVia
-- Ranitidi 170" in its own inventory. The full generic is already stored on the
-- same row, so the brand name can be rebuilt from it. Only rows whose middle
-- word is exactly that eight-letter stub are touched.
UPDATE "medicines" m
SET "brandName" = split_part(m."brandName", ' ', 1)
  || ' ' || regexp_replace(m."genericName", '[^a-zA-Z ]', '', 'g')
  || ' ' || split_part(m."brandName", ' ', 3)
WHERE m."brandName" ~ '^[A-Za-z]+ [A-Za-z]+ [0-9]{3}$'
  AND split_part(m."brandName", ' ', 2) = left(regexp_replace(m."genericName", '[^a-zA-Z]', '', 'g'), 8);
