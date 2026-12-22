import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '../../config/env';

/**
 * Server-side signing for electronic prescriptions.
 *
 * The signature covers the clinical content and the issuing doctor, not the
 * patient's identity: a prescription issued against a claim code has no patient
 * yet. The canonical form is defined by `canonicalPayload` itself, with a fixed
 * field order and no optional whitespace, so the same rows always produce the
 * same bytes. Verification recomputes the payload from the stored rows, which
 * means an edited item no longer matches its signature.
 */
export const SIGNATURE_VERSION = 1;

export interface SignedItem {
  medicineId: string | null;
  medicineName: string;
  quantity: number;
  dosage: string | null;
  instructions: string | null;
}

export interface SignatureInput {
  prescriptionId: string;
  doctorId: string;
  doctorName: string;
  doctorLicenseNumber: string;
  /** Calendar day the prescription was issued, as yyyy-mm-dd. */
  issuedAt: string;
  items: SignedItem[];
}

/** Crockford base32 alphabet: no I, L, O or U, so a code cannot be misread. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function signingSecret(): string {
  return env('PRESCRIPTION_SIGNING_SECRET', 'dev-only-change-me-prescription-signing');
}

export function canonicalPayload(input: SignatureInput): string {
  return JSON.stringify({
    v: SIGNATURE_VERSION,
    prescriptionId: input.prescriptionId,
    doctor: {
      id: input.doctorId,
      name: input.doctorName,
      licenseNumber: input.doctorLicenseNumber,
    },
    issuedAt: input.issuedAt,
    items: input.items.map((item) => ({
      medicineId: item.medicineId ?? null,
      medicineName: item.medicineName,
      quantity: item.quantity,
      dosage: item.dosage ?? null,
      instructions: item.instructions ?? null,
    })),
  });
}

export function signPayload(payload: string, secret: string = signingSecret()): string {
  return createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
}

export function payloadHash(payload: string): string {
  return createHash('sha256').update(payload, 'utf8').digest('hex');
}

/** Constant-time comparison; a malformed stored signature is simply invalid. */
export function verifySignature(
  payload: string,
  signature: string | null | undefined,
  secret: string = signingSecret(),
): boolean {
  if (!signature || !/^[0-9a-f]{64}$/.test(signature)) return false;
  const expected = Buffer.from(signPayload(payload, secret), 'hex');
  const actual = Buffer.from(signature, 'hex');
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

function randomCode(length: number): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

/** Short code a pharmacy types in to check a prescription. */
export function generateVerificationCode(): string {
  return `RX${randomCode(8)}`;
}

/** Short code a patient redeems to attach an e-prescription to their account. */
export function generateClaimCode(): string {
  return `CLM${randomCode(8)}`;
}

/** Uppercase and strip separators, so "rx-7k4p-9q2m" finds "RX7K4P9Q2M". */
export function normalizeCode(code: string): string {
  return code.toUpperCase().replace(/[^0-9A-Z]/g, '');
}

export function formatCode(code: string): string {
  const compact = normalizeCode(code);
  if (compact.startsWith('RX') && compact.length === 10) return `RX-${compact.slice(2, 6)}-${compact.slice(6)}`;
  if (compact.startsWith('CLM') && compact.length === 11) return `CLM-${compact.slice(3, 7)}-${compact.slice(7)}`;
  return compact;
}
