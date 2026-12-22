import {
  canonicalPayload,
  formatCode,
  generateClaimCode,
  generateVerificationCode,
  normalizeCode,
  payloadHash,
  signPayload,
  verifySignature,
  type SignatureInput,
} from './signing';

const SECRET = 'test-secret-do-not-use';
const input = (): SignatureInput => ({
  prescriptionId: '11111111-1111-4111-8111-111111111111',
  doctorId: '22222222-2222-4222-8222-222222222222',
  doctorName: 'د. أحمد سمير',
  doctorLicenseNumber: 'EG-MD-0001',
  issuedAt: '2026-12-22',
  items: [
    { medicineId: 'med-1', medicineName: 'Augmentin 1g', quantity: 2, dosage: 'قرص كل 12 ساعة', instructions: 'بعد الأكل' },
    { medicineId: null, medicineName: 'Panadol 500 mg', quantity: 1, dosage: null, instructions: null },
  ],
});

describe('prescription signing', () => {
  it('produces the same canonical payload for the same content', () => {
    expect(canonicalPayload(input())).toBe(canonicalPayload(input()));
  });

  it('changes the canonical payload when any clinical field changes', () => {
    const base = canonicalPayload(input());
    const tampered = input();
    tampered.items[0].quantity = 3;
    expect(canonicalPayload(tampered)).not.toBe(base);

    const renamed = input();
    renamed.items[1].medicineName = 'Panadol Extra 500 mg';
    expect(canonicalPayload(renamed)).not.toBe(base);

    const reissued = input();
    reissued.issuedAt = '2026-12-23';
    expect(canonicalPayload(reissued)).not.toBe(base);
  });

  it('signs and verifies a payload, and rejects a tampered one', () => {
    const payload = canonicalPayload(input());
    const signature = signPayload(payload, SECRET);
    expect(signature).toMatch(/^[0-9a-f]{64}$/);
    expect(verifySignature(payload, signature, SECRET)).toBe(true);

    const tampered = input();
    tampered.items[0].quantity = 9;
    expect(verifySignature(canonicalPayload(tampered), signature, SECRET)).toBe(false);
  });

  it('rejects a signature made with a different secret, an empty one, or garbage', () => {
    const payload = canonicalPayload(input());
    expect(verifySignature(payload, signPayload(payload, 'another-secret'), SECRET)).toBe(false);
    expect(verifySignature(payload, null, SECRET)).toBe(false);
    expect(verifySignature(payload, 'not-a-signature', SECRET)).toBe(false);
  });

  it('hashes the payload separately from signing it', () => {
    const payload = canonicalPayload(input());
    expect(payloadHash(payload)).toMatch(/^[0-9a-f]{64}$/);
    expect(payloadHash(payload)).not.toBe(signPayload(payload, SECRET));
  });

  it('issues short codes that normalise back to themselves', () => {
    const verification = generateVerificationCode();
    const claim = generateClaimCode();
    expect(verification).toMatch(/^RX[0-9A-HJKMNP-TV-Z]{8}$/);
    expect(claim).toMatch(/^CLM[0-9A-HJKMNP-TV-Z]{8}$/);
    expect(normalizeCode(formatCode(verification))).toBe(verification);
    expect(normalizeCode(formatCode(claim))).toBe(claim);
    expect(normalizeCode(formatCode(verification))).toHaveLength(10);
    expect(formatCode(normalizeCode('rx-7k4p-9q2m'))).toBe('RX-7K4P-9Q2M');
  });

  it('generates a different code each time', () => {
    const codes = new Set(Array.from({ length: 200 }, () => generateVerificationCode()));
    expect(codes.size).toBe(200);
  });
});
