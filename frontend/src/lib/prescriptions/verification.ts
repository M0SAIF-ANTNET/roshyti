/**
 * Helpers for the human-readable codes on electronic prescriptions.
 *
 * The server stores the code without dashes and accepts any case; the UI shows
 * the dashed form and compares canonically, so a patient typing
 * `rx6q8v3ppb` and a pharmacist reading `RX-6Q8V-3PPB` are the same code.
 */
export type VerificationStatus = 'VALID' | 'UNKNOWN' | 'INVALID_SIGNATURE';

export type SignatureReason = 'OK' | 'NOT_ELECTRONIC' | 'UNSIGNED' | 'SIGNATURE_MISMATCH' | 'NO_DOCTOR';

/** Strips dashes and spaces, uppercases. Never invents characters. */
export function normalizeCode(raw: string | null | undefined): string {
  return (raw ?? '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}

/** `rx6q8v3ppb` -> `RX-6Q8V-3PPB`. Unknown shapes are returned cleaned, not padded. */
export function formatCode(raw: string | null | undefined): string {
  const clean = normalizeCode(raw);
  if (clean.length !== 10) return clean;
  return `${clean.slice(0, 2)}-${clean.slice(2, 6)}-${clean.slice(6)}`;
}

export function isVerificationStatus(value: unknown): value is VerificationStatus {
  return value === 'VALID' || value === 'UNKNOWN' || value === 'INVALID_SIGNATURE';
}

/** True only when the server said the signature still verifies. */
export function isSignatureValid(status: string | null | undefined): boolean {
  return status === 'VALID';
}

/** A prescription may be ordered only when its signature verifies. */
export function isUsableElectronic(status: string | null | undefined): boolean {
  return status === 'VALID';
}

export const SIGNATURE_REASON_KEYS = {
  OK: 'doctor.signatureValid',
  NOT_ELECTRONIC: 'rx.manual',
  UNSIGNED: 'doctor.signatureInvalid',
  SIGNATURE_MISMATCH: 'doctor.signatureInvalid',
  NO_DOCTOR: 'doctor.signatureInvalid',
} as const;
