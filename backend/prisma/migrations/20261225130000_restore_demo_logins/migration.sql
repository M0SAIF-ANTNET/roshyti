-- Restore the documented demo logins.
--
-- The demo people exist in this database, but every one of them is SUSPENDED
-- and several do not carry the documented email address, so the README's
-- sign-in lines answer "Invalid credentials" (wrong email) or "This account is
-- suspended" (right phone, right password). Both are wrong for accounts whose
-- only purpose is a demo: nothing in the product suspended them on purpose.
--
-- This migration only touches the ten demo people the README hands out, matched
-- by the phone number each one was seeded with, and it never overwrites an email
-- that another account already holds.

UPDATE "users"
   SET "status" = 'ACTIVE',
       "failedLoginAttempts" = 0,
       "lockedUntil" = NULL,
       "updatedAt" = CURRENT_TIMESTAMP
 WHERE "phone" IN (
   '+201000000001', -- admin
   '+201000000002', -- patient
   '+201000000003', -- patient2
   '+201000000004', -- doctor
   '+201000000098', -- delivery
   '+201000000101', '+201000000102', '+201000000103', '+201000000104', '+201000000105',
   '+201000000106', '+201000000107', '+201000000108', '+201000000109', '+201000000110'
 );

DO $$
DECLARE
  entry record;
BEGIN
  FOR entry IN
    SELECT * FROM (VALUES
      ('+201000000001', 'admin@roshyti.demo'),
      ('+201000000002', 'patient@roshyti.demo'),
      ('+201000000003', 'patient2@roshyti.demo'),
      ('+201000000004', 'doctor@roshyti.demo'),
      ('+201000000098', 'delivery@roshyti.demo'),
      ('+201000000101', 'pharmacy@roshyti.demo'),
      ('+201000000102', 'pharmacy2@roshyti.demo'),
      ('+201000000103', 'pharmacy3@roshyti.demo'),
      ('+201000000104', 'pharmacy4@roshyti.demo'),
      ('+201000000105', 'pharmacy5@roshyti.demo'),
      ('+201000000106', 'pharmacy6@roshyti.demo'),
      ('+201000000107', 'pharmacy7@roshyti.demo'),
      ('+201000000108', 'pharmacy8@roshyti.demo'),
      ('+201000000109', 'pharmacy9@roshyti.demo'),
      ('+201000000110', 'pharmacy10@roshyti.demo')
    ) AS t(phone, email)
  LOOP
    -- Only when the address is free: never steal an email from another account.
    IF NOT EXISTS (SELECT 1 FROM "users" WHERE "email" = entry.email) THEN
      UPDATE "users"
         SET "email" = entry.email,
             "updatedAt" = CURRENT_TIMESTAMP
       WHERE "phone" = entry.phone;
    END IF;
  END LOOP;
END $$;
