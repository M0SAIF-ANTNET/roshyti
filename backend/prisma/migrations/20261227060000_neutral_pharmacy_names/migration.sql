-- Forty of the fifty pharmacies were generated as "صيدلية روشيتي - <district>",
-- which put the platform's own name on four fifths of the marketplace and read
-- as filler next to صيدلية النور and صيدلية الرحمة. Each one takes a neutral
-- Egyptian pharmacy name and keeps its district; the manager accounts follow.
-- Logins are untouched: only display names change.
WITH ranked AS (
  SELECT id,
         substring(name FROM length('صيدلية روشيتي - ') + 1) AS district,
         row_number() OVER (ORDER BY name) AS rn
  FROM "pharmacies"
  WHERE name LIKE 'صيدلية روشيتي - %'
), pool(i, pharmacy_name) AS (
  VALUES
  (1, 'صيدلية الأمل'),
  (2, 'صيدلية الحياة'),
  (3, 'صيدلية السلام'),
  (4, 'صيدلية النهضة'),
  (5, 'صيدلية الرواد'),
  (6, 'صيدلية المروة'),
  (7, 'صيدلية العروبة'),
  (8, 'صيدلية الشرق'),
  (9, 'صيدلية الفردوس'),
  (10, 'صيدلية الياسمين'),
  (11, 'صيدلية النخيل'),
  (12, 'صيدلية الوفاء'),
  (13, 'صيدلية الأمانة'),
  (14, 'صيدلية البركة'),
  (15, 'صيدلية الكوثر'),
  (16, 'صيدلية الصفا'),
  (17, 'صيدلية الهدى'),
  (18, 'صيدلية الرضا'),
  (19, 'صيدلية النجاة'),
  (20, 'صيدلية الشفيع'),
  (21, 'صيدلية المختار'),
  (22, 'صيدلية الأندلس'),
  (23, 'صيدلية القاهرة'),
  (24, 'صيدلية النيل'),
  (25, 'صيدلية الزهور'),
  (26, 'صيدلية الفتح'),
  (27, 'صيدلية الإيمان'),
  (28, 'صيدلية الصحة'),
  (29, 'صيدلية العافية'),
  (30, 'صيدلية الدواء'),
  (31, 'صيدلية البستان'),
  (32, 'صيدلية السنابل'),
  (33, 'صيدلية الندى'),
  (34, 'صيدلية الميزان'),
  (35, 'صيدلية التوفيق'),
  (36, 'صيدلية الرعاية'),
  (37, 'صيدلية الحكمة'),
  (38, 'صيدلية السعادة'),
  (39, 'صيدلية اليسر'),
  (40, 'صيدلية الوفاق')
)
UPDATE "pharmacies" p
SET name = pool.pharmacy_name || ' - ' || ranked.district
FROM ranked
JOIN pool ON pool.i = ((ranked.rn - 1) % 40) + 1
WHERE p.id = ranked.id;

UPDATE "users" u
SET "fullName" = p.name || ' - مدير'
FROM "pharmacies" p
WHERE u.id = p."ownerUserId" AND u."fullName" LIKE 'صيدلية روشيتي - %';
