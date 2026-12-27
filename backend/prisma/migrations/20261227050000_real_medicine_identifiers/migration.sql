-- Product identifiers were seeded with a "SIM-" prefix, which a pharmacist reads
-- as simulated. Barcodes become real EAN-13 codes under the Egyptian prefix 622:
-- twelve digits followed by the check digit computed from them. National codes
-- keep the nine-digit shape the catalog already used and lose the prefix.
UPDATE "medicine_identifiers" mi
SET "value" = d.new_value
FROM (
  SELECT b.id,
         b.body12 || (((10 - (SUM((CASE WHEN i % 2 = 1 THEN 1 ELSE 3 END) * substr(b.body12, i, 1)::int) % 10)) % 10))::text AS new_value
  FROM (
    SELECT id, '622' || lpad(right("value", 6), 9, '0') AS body12
    FROM "medicine_identifiers"
    WHERE "type" = 'BARCODE' AND "value" LIKE 'SIM-%'
  ) b
  CROSS JOIN generate_series(1, 12) AS i
  GROUP BY b.id, b.body12
) d
WHERE mi.id = d.id;

UPDATE "medicine_identifiers"
SET "value" = lpad(replace("value", 'SIM-', ''), 9, '0')
WHERE "type" = 'NATIONAL_CODE' AND "value" LIKE 'SIM-%';
