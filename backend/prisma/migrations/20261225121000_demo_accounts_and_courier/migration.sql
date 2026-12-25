-- Demo accounts: make the documented password work again, and add the delivery
-- (courier) demo account.
--
-- Why a data migration: the deployed database was loaded by an earlier seed
-- whose demo users kept the password hash they already had, so every account
-- documented in the README answered "Invalid credentials" to the documented
-- password. The seed itself refuses to reset an existing user's password, which
-- is right for a shared database and is why the fix belongs here, once, next to
-- the schema it depends on.
--
-- Only @roshyti.demo accounts are touched. Every row in this database is
-- simulated demo data (isSimulated = true).

-- 1. The documented demo password (Roshyti@1234), bcrypt cost 10.
UPDATE "users"
   SET "passwordHash" = '$2a$10$NuLiVtB5pFA7zv5kJ/deM.gv4Ik2XGyDlEGEj1JnAO5M99rKbl1iS',
       "failedLoginAttempts" = 0,
       "lockedUntil" = NULL,
       "updatedAt" = CURRENT_TIMESTAMP
 WHERE "email" LIKE '%@roshyti.demo'
   AND "email" NOT LIKE 'patient-fixture-%'
   AND "email" <> 'audit-check@roshyti.demo';

-- 2. The DELIVERY role row.
INSERT INTO "roles" ("id", "name", "description", "createdAt")
VALUES ('e8318d57-7a5c-4f67-a7f0-000000000005'::uuid, 'DELIVERY', 'Delivery courier who carries orders to the patient', CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO NOTHING;

-- 3. The courier demo account: delivery@roshyti.demo / Roshyti@1234.
INSERT INTO "users" ("id", "email", "phone", "passwordHash", "fullName", "status", "roleId", "createdAt", "updatedAt")
SELECT 'e8318d57-7a5c-4f67-a7f0-000200000098'::uuid,
       'delivery@roshyti.demo',
       '+201000000098',
       '$2a$10$NuLiVtB5pFA7zv5kJ/deM.gv4Ik2XGyDlEGEj1JnAO5M99rKbl1iS',
       'كابتن توصيل (تجريبي)',
       'ACTIVE',
       r."id",
       CURRENT_TIMESTAMP,
       CURRENT_TIMESTAMP
  FROM "roles" r
 WHERE r."name" = 'DELIVERY'
ON CONFLICT ("email") DO NOTHING;

-- 4. Give the courier the delivery tasks that are already in flight, so the
--    account has something to open on its first sign-in.
UPDATE "delivery_tasks" dt
   SET "courierUserId" = u."id",
       "claimedAt" = COALESCE(dt."claimedAt", CURRENT_TIMESTAMP),
       "updatedAt" = CURRENT_TIMESTAMP
  FROM "users" u
 WHERE u."email" = 'delivery@roshyti.demo'
   AND dt."courierUserId" IS NULL
   AND dt."status" IN ('PENDING', 'ASSIGNED')
   AND dt."orderId" IN (SELECT o."id" FROM "orders" o WHERE o."status" = 'OUT_FOR_DELIVERY');
