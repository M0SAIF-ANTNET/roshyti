-- Delivery (courier) role: a fifth role that can pick up the delivery tasks of
-- an order and mark them delivered. The enum value is added here on its own, so
-- the rows that use it can be written by the next migration.

-- AlterEnum
ALTER TYPE "RoleName" ADD VALUE IF NOT EXISTS 'DELIVERY';

-- AlterTable
ALTER TABLE "delivery_tasks" ADD COLUMN IF NOT EXISTS "courierUserId" UUID,
ADD COLUMN IF NOT EXISTS "claimedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "delivery_tasks_courierUserId_idx" ON "delivery_tasks"("courierUserId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'delivery_tasks_courierUserId_fkey') THEN
    ALTER TABLE "delivery_tasks" ADD CONSTRAINT "delivery_tasks_courierUserId_fkey"
      FOREIGN KEY ("courierUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
