-- The fifty base catalogue entries were branded "روشيتي-<generic>", which made
-- the platform the house brand of its own entire catalogue. Each takes one of the
-- invented brands the generated entries already use, rotating so no single brand
-- owns the catalogue, and keeps its generic name and strength.
WITH base AS (
  SELECT id,
         "genericName",
         strength,
         row_number() OVER (ORDER BY id) AS rn
  FROM "medicines"
  WHERE "brandName" LIKE 'روشيتي-%'
), brand(i, brand_name) AS (
  VALUES (1, 'Nileva'), (2, 'DeltaVia'), (3, 'Cairovia'),
         (4, 'Gizamed'), (5, 'Misrlina'), (6, 'SahraLab')
)
UPDATE "medicines" m
SET "brandName" = brand.brand_name || ' ' || regexp_replace(base."genericName", '[^a-zA-Z ]', '', 'g') || ' ' || base.strength
FROM base
JOIN brand ON brand.i = ((base.rn - 1) % 6) + 1
WHERE m.id = base.id;
