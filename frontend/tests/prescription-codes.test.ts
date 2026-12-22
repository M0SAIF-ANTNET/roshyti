import { describe, expect, it } from 'vitest';
import { formatCode, isSignatureValid, normalizeCode } from '@/lib/prescriptions/verification';
import {
  confidenceBand,
  confidencePercent,
  isApplicableSuggestion,
  isRejected,
  problemKeys,
} from '@/lib/prescriptions/ocr';

describe('verification codes', () => {
  it('normalizes the ways a code is written down', () => {
    expect(normalizeCode('rx-6q8v-3ppb')).toBe('RX6Q8V3PPB');
    expect(normalizeCode('RX 6Q8V 3PPB')).toBe('RX6Q8V3PPB');
    expect(normalizeCode('clm-7k4p-9q2m')).toBe('CLM7K4P9Q2M');
    expect(normalizeCode(null)).toBe('');
  });

  it('formats the stored code into the dashed form', () => {
    expect(formatCode('RX6Q8V3PPB')).toBe('RX-6Q8V-3PPB');
    expect(formatCode('rx-6q8v-3ppb')).toBe('RX-6Q8V-3PPB');
  });

  it('does not invent dashes for a shape it does not know', () => {
    expect(formatCode('RX12')).toBe('RX12');
    expect(formatCode('')).toBe('');
  });

  it('treats only VALID as a verified signature', () => {
    expect(isSignatureValid('VALID')).toBe(true);
    expect(isSignatureValid('INVALID_SIGNATURE')).toBe(false);
    expect(isSignatureValid('UNKNOWN')).toBe(false);
    expect(isSignatureValid(undefined)).toBe(false);
  });
});

describe('OCR quality gate', () => {
  it('maps every documented problem code to Arabic copy', () => {
    expect(problemKeys(['blurry'])).toEqual(['ocr.problemBlurry']);
    expect(problemKeys(['too_small', 'low_contrast', 'no_document_content'])).toEqual([
      'ocr.problemTooSmall',
      'ocr.problemLowContrast',
      'ocr.problemNoDocument',
    ]);
  });

  it('drops codes it has no copy for instead of printing them raw', () => {
    expect(problemKeys(['some_new_code'])).toEqual([]);
    expect(problemKeys(null)).toEqual([]);
  });

  it('treats an unusable image or any problem as a rejection', () => {
    expect(isRejected(true, [])).toBe(false);
    expect(isRejected(false, [])).toBe(true);
    expect(isRejected(true, ['blurry'])).toBe(true);
  });

  it('bands confidence without claiming certainty', () => {
    expect(confidenceBand(0.9)).toBe('high');
    expect(confidenceBand(0.5)).toBe('medium');
    expect(confidenceBand(0.1)).toBe('low');
    expect(confidencePercent(1)).toBe(99);
    expect(confidencePercent(0)).toBe(1);
  });

  it('only applies a suggestion that points at a catalogue medicine', () => {
    expect(isApplicableSuggestion({ medicine: { id: 'a' }, confidence: 0.8 })).toBe(true);
    expect(isApplicableSuggestion({ medicine: null, confidence: 0.8 })).toBe(false);
    expect(isApplicableSuggestion({ medicine: { id: 'a' }, confidence: 0 })).toBe(false);
  });
});
