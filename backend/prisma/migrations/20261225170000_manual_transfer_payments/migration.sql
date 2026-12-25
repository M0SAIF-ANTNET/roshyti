ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'MANUAL_TRANSFER';

CREATE TABLE "payment_proofs" (
    "id" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "uploadedById" UUID,
    "mimeType" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payment_proofs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "payment_proofs_paymentId_key" ON "payment_proofs"("paymentId");

ALTER TABLE "payment_proofs"
    ADD CONSTRAINT "payment_proofs_paymentId_fkey"
    FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
