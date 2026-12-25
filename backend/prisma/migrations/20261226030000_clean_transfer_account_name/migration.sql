-- The manual-transfer account name is admin data, set through the admin screen,
-- not the seed. It carried the build marker in its name, which would print on the
-- checkout the moment a transfer number is configured. Rename it to the brand.
UPDATE "platform_config"
SET "value" = to_jsonb('روشيتي'::text),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "key" = 'transferName'
  AND "value"::text LIKE '%تجريبي%';
