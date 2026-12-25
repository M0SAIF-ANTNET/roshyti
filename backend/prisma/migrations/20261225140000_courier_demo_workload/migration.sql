-- Give the courier demo account something to open.
--
-- The fixture orders that are already out for delivery carry delivery tasks, but
-- they are not assigned to anyone, so the courier's own list is empty on a first
-- sign-in. Assigning them makes the role demonstrable end to end: the courier
-- sees the parcels, marks one collected, then delivered, and the last leg
-- completes its order.
--
-- Only tasks that are still unassigned and whose order is out for delivery are
-- touched, and only if the courier account exists.

UPDATE "delivery_tasks" dt
   SET "courierUserId" = u."id",
       "courierName" = u."fullName",
       "courierPhone" = u."phone",
       "claimedAt" = COALESCE(dt."claimedAt", CURRENT_TIMESTAMP),
       "updatedAt" = CURRENT_TIMESTAMP
  FROM "users" u
 WHERE u."email" = 'delivery@roshyti.demo'
   AND dt."courierUserId" IS NULL
   AND dt."orderId" IN (SELECT o."id" FROM "orders" o WHERE o."status" = 'OUT_FOR_DELIVERY');
