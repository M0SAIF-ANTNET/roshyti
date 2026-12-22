import { z } from 'zod';
import { EGYPT_PHONE_PATTERN } from '@/lib/format/phone';

const phone = z
  .string()
  .trim()
  .regex(EGYPT_PHONE_PATTERN, 'invalidPhone');

const password = z
  .string()
  .min(8, 'passwordRule')
  .max(72, 'passwordRule')
  .regex(/[A-Za-z]/, 'passwordRule')
  .regex(/\d/, 'passwordRule');

export const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'required').max(160),
  password: z.string().min(1, 'required').max(72),
});

export const patientRegisterSchema = z.object({
  fullName: z.string().trim().min(2, 'required').max(120),
  email: z.string().trim().email('invalidEmail'),
  phone,
  password,
});

export const pharmacyRegisterSchema = patientRegisterSchema.extend({
  pharmacyName: z.string().trim().min(2, 'required').max(160),
  licenseNumber: z.string().trim().min(3, 'required').max(60),
  addressLine: z.string().trim().min(5, 'required').max(240),
  district: z.string().trim().min(1, 'required'),
  city: z.string().trim().min(2, 'required').max(120),
  governorate: z.string().trim().min(2, 'required').max(120),
  latitude: z.number().min(22).max(32),
  longitude: z.number().min(24).max(37),
  deliveryFee: z.number().min(0).max(1000).optional(),
  deliveryRadiusKm: z.number().min(0.5).max(100).optional(),
});

export const doctorRegisterSchema = patientRegisterSchema.extend({
  licenseNumber: z.string().trim().min(3, 'required').max(60),
  specialty: z.string().trim().min(2, 'required').max(120),
  clinicName: z.string().trim().min(2, 'required').max(160),
  clinicAddress: z.string().trim().min(5, 'required').max(240),
  latitude: z.number().min(22).max(32),
  longitude: z.number().min(24).max(37),
});

export const claimCodeSchema = z.object({
  code: z.string().trim().min(8, 'required').max(24),
});

export const resetRequestSchema = z.object({
  identifier: z.string().trim().min(3, 'required').max(160),
});

export const resetConfirmSchema = z.object({
  identifier: z.string().trim().min(3, 'required').max(160),
  code: z.string().regex(/^\d{6}$/, 'codeRule'),
  newPassword: password,
});

export const addressSchema = z.object({
  label: z.string().trim().min(1, 'required').max(60),
  recipientName: z.string().trim().min(2, 'required').max(120),
  phone,
  line1: z.string().trim().min(5, 'required').max(240),
  line2: z.string().trim().max(240).optional(),
  district: z.string().trim().max(120).optional(),
  city: z.string().trim().min(2, 'required').max(120),
  governorate: z.string().trim().min(2, 'required').max(120),
  postalCode: z.string().trim().max(12).optional(),
  latitude: z.number().min(22).max(32),
  longitude: z.number().min(24).max(37),
  isDefault: z.boolean().optional(),
});

export const prescriptionSchema = z.object({
  doctorName: z.string().trim().max(120).optional(),
  issuedAt: z.string().optional(),
  notes: z.string().trim().max(600).optional(),
});

export const prescriptionItemSchema = z.object({
  rawName: z.string().trim().min(2, 'required').max(160),
  medicineId: z.string().uuid().optional(),
  strength: z.string().trim().max(60).optional(),
  quantity: z.coerce.number().int().min(1).max(99),
  notes: z.string().trim().max(300).optional(),
});

export const inventoryRowSchema = z.object({
  medicineId: z.string().uuid('required'),
  quantity: z.coerce.number().int().min(0).max(100000),
  price: z.coerce.number().min(0).max(1000000),
  batchNumber: z.string().trim().max(60).optional(),
  expiresAt: z.string().optional(),
});

export const medicineSchema = z.object({
  brandName: z.string().trim().min(1, 'required').max(120),
  genericName: z.string().trim().min(2, 'required').max(120),
  activeIngredient: z.string().trim().min(2, 'required').max(160),
  strength: z.string().trim().min(1, 'required').max(60),
  dosageForm: z.string().min(1, 'required'),
  packSize: z.string().trim().min(1, 'required').max(60),
  manufacturer: z.string().trim().min(1, 'required').max(120),
  requiresPrescription: z.boolean(),
  isControlled: z.boolean(),
  description: z.string().trim().max(600).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type PatientRegisterInput = z.infer<typeof patientRegisterSchema>;
export type PharmacyRegisterInput = z.infer<typeof pharmacyRegisterSchema>;
export type DoctorRegisterInput = z.infer<typeof doctorRegisterSchema>;
export type ClaimCodeInput = z.infer<typeof claimCodeSchema>;
export type AddressFormInput = z.infer<typeof addressSchema>;
export type MedicineFormInput = z.infer<typeof medicineSchema>;
