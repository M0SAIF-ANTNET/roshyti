-- Doctor accounts, electronic prescriptions, prescription-required enforcement,
-- direct over-the-counter purchase and OCR extraction records.
--
-- The PostGIS `geom` columns and their indexes are created by the earlier
-- postgis migration and are not modelled in Prisma, so this migration leaves
-- them alone.

-- CreateEnum
CREATE TYPE "DoctorStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "PrescriptionOrigin" AS ENUM ('MANUAL', 'SCANNED', 'ELECTRONIC');

-- CreateEnum
CREATE TYPE "OptimizationKind" AS ENUM ('PRESCRIPTION', 'DIRECT');

-- CreateEnum
CREATE TYPE "OrderOrigin" AS ENUM ('PRESCRIPTION_PLAN', 'DIRECT_PURCHASE');

-- AlterEnum
ALTER TYPE "RoleName" ADD VALUE 'DOCTOR';

-- DropForeignKey
ALTER TABLE "orders" DROP CONSTRAINT "orders_prescriptionId_fkey";

-- DropIndex
-- DropIndex
-- AlterTable
-- AlterTable
ALTER TABLE "optimization_requests" ADD COLUMN     "directItems" JSONB,
ADD COLUMN     "kind" "OptimizationKind" NOT NULL DEFAULT 'PRESCRIPTION',
ALTER COLUMN "prescriptionId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "origin" "OrderOrigin" NOT NULL DEFAULT 'PRESCRIPTION_PLAN',
ALTER COLUMN "prescriptionId" DROP NOT NULL;

-- AlterTable
-- AlterTable
ALTER TABLE "prescription_items" ADD COLUMN     "dosage" TEXT,
ADD COLUMN     "instructions" TEXT;

-- AlterTable
ALTER TABLE "prescriptions" ADD COLUMN     "claimCode" TEXT,
ADD COLUMN     "claimCodeExpiresAt" TIMESTAMP(3),
ADD COLUMN     "claimedAt" TIMESTAMP(3),
ADD COLUMN     "doctorId" UUID,
ADD COLUMN     "origin" "PrescriptionOrigin" NOT NULL DEFAULT 'MANUAL',
ADD COLUMN     "signature" TEXT,
ADD COLUMN     "signaturePayloadHash" TEXT,
ADD COLUMN     "signedAt" TIMESTAMP(3),
ADD COLUMN     "verificationCode" TEXT,
ALTER COLUMN "patientId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "doctor_profiles" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "fullName" TEXT NOT NULL,
    "licenseNumber" TEXT NOT NULL,
    "specialty" TEXT NOT NULL,
    "clinicName" TEXT NOT NULL,
    "clinicAddress" TEXT NOT NULL,
    "latitude" DECIMAL(9,6) NOT NULL,
    "longitude" DECIMAL(9,6) NOT NULL,
    "phone" TEXT NOT NULL,
    "status" "DoctorStatus" NOT NULL DEFAULT 'PENDING',
    "approvedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "isSimulated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "doctor_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescription_dispensing_checks" (
    "id" UUID NOT NULL,
    "prescriptionId" UUID NOT NULL,
    "pharmacyId" UUID NOT NULL,
    "orderId" UUID,
    "checkedByUserId" UUID NOT NULL,
    "note" TEXT,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prescription_dispensing_checks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescription_ocr_extractions" (
    "id" UUID NOT NULL,
    "prescriptionId" UUID NOT NULL,
    "patientId" UUID,
    "uploadedById" UUID NOT NULL,
    "fileId" UUID,
    "duplicateHash" TEXT NOT NULL,
    "rawText" TEXT NOT NULL DEFAULT '',
    "quality" JSONB NOT NULL,
    "tokens" JSONB,
    "candidates" JSONB,
    "warnings" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "usable" BOOLEAN NOT NULL DEFAULT true,
    "duplicateOfId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prescription_ocr_extractions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "doctor_profiles_userId_key" ON "doctor_profiles"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "doctor_profiles_licenseNumber_key" ON "doctor_profiles"("licenseNumber");

-- CreateIndex
CREATE INDEX "doctor_profiles_status_idx" ON "doctor_profiles"("status");

-- CreateIndex
CREATE INDEX "prescription_dispensing_checks_orderId_idx" ON "prescription_dispensing_checks"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "prescription_dispensing_checks_prescriptionId_pharmacyId_key" ON "prescription_dispensing_checks"("prescriptionId", "pharmacyId");

-- CreateIndex
CREATE INDEX "prescription_ocr_extractions_patientId_duplicateHash_idx" ON "prescription_ocr_extractions"("patientId", "duplicateHash");

-- CreateIndex
CREATE INDEX "prescription_ocr_extractions_prescriptionId_createdAt_idx" ON "prescription_ocr_extractions"("prescriptionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "prescriptions_verificationCode_key" ON "prescriptions"("verificationCode");

-- CreateIndex
CREATE UNIQUE INDEX "prescriptions_claimCode_key" ON "prescriptions"("claimCode");

-- CreateIndex
CREATE INDEX "prescriptions_doctorId_idx" ON "prescriptions"("doctorId");

-- AddForeignKey
ALTER TABLE "doctor_profiles" ADD CONSTRAINT "doctor_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "doctor_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_dispensing_checks" ADD CONSTRAINT "prescription_dispensing_checks_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "prescriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_dispensing_checks" ADD CONSTRAINT "prescription_dispensing_checks_pharmacyId_fkey" FOREIGN KEY ("pharmacyId") REFERENCES "pharmacies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_dispensing_checks" ADD CONSTRAINT "prescription_dispensing_checks_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_dispensing_checks" ADD CONSTRAINT "prescription_dispensing_checks_checkedByUserId_fkey" FOREIGN KEY ("checkedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_ocr_extractions" ADD CONSTRAINT "prescription_ocr_extractions_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "prescriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_ocr_extractions" ADD CONSTRAINT "prescription_ocr_extractions_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_ocr_extractions" ADD CONSTRAINT "prescription_ocr_extractions_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_ocr_extractions" ADD CONSTRAINT "prescription_ocr_extractions_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "prescription_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "prescriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

