/**
 * Mapping between the OCR quality gate's problem codes and plain Arabic.
 *
 * The codes come from the optimization service through the API
 * (`too_small`, `blurry`, `low_contrast`, `no_document_content`). The UI never
 * shows the raw code: a patient gets a sentence telling them what to do next.
 */
export type OcrProblemCode = 'too_small' | 'blurry' | 'low_contrast' | 'no_document_content';

const PROBLEM_KEYS = {
  too_small: 'ocr.problemTooSmall',
  blurry: 'ocr.problemBlurry',
  low_contrast: 'ocr.problemLowContrast',
  no_document_content: 'ocr.problemNoDocument',
} as const;

/** Unknown codes are kept out of the UI rather than printed raw. */
export function problemKey(code: string): (typeof PROBLEM_KEYS)[OcrProblemCode] | null {
  return code in PROBLEM_KEYS ? PROBLEM_KEYS[code as OcrProblemCode] : null;
}

export function problemKeys(codes: string[] | null | undefined): (typeof PROBLEM_KEYS)[OcrProblemCode][] {
  return (codes ?? [])
    .map((code) => problemKey(code))
    .filter((key): key is (typeof PROBLEM_KEYS)[OcrProblemCode] => key !== null);
}

/** A suggestion is only worth showing when it points at a real catalogue row. */
export function isApplicableSuggestion(suggestion: { medicine: unknown | null; confidence: number }): boolean {
  return Boolean(suggestion.medicine) && suggestion.confidence > 0;
}

export type ConfidenceBand = 'high' | 'medium' | 'low';

export function confidenceBand(confidence: number): ConfidenceBand {
  if (confidence >= 0.75) return 'high';
  if (confidence >= 0.45) return 'medium';
  return 'low';
}

/** Whole percent for display; never rounds a 0.99 up to "100%" certainty. */
export function confidencePercent(confidence: number): number {
  return Math.min(99, Math.max(1, Math.round(confidence * 100)));
}

/**
 * The quality gate rejected the image when it says it is unusable or reports
 * problems. Both signals are checked because a failed gate always carries
 * problems, but a partial pass may carry them too.
 */
export function isRejected(usable: boolean, problems: string[] | null | undefined): boolean {
  return !usable || (problems ?? []).length > 0;
}
