import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { appConfig } from '../../config/env';

export interface OcrQuality {
  isDocument: boolean;
  blurScore: number;
  resolutionPx: { width: number; height: number };
  contrastScore: number;
  isUsable: boolean;
  problems: Array<'too_small' | 'blurry' | 'low_contrast' | 'no_document_content'>;
}

export interface OcrToken {
  text: string;
  confidence: number;
  line: [number, number, number];
}

export interface OcrCandidate {
  text: string;
  normalized: string;
  confidence: number;
  score: number;
  catalogueId: string | number;
  tokenIndices: number[];
}

export interface OcrResult {
  text: string;
  language: 'ara+eng';
  quality: OcrQuality;
  duplicateHash: string;
  tokens: OcrToken[];
  candidates: OcrCandidate[];
  requiresPharmacistConfirmation: true;
  warnings: Array<'manual_entry_recommended' | 'ocr_timeout'>;
}

export interface OcrVocabularyEntry {
  id: string;
  name: string;
  aliases: string[];
}

/**
 * HTTP client for the optimization service's `POST /ocr` endpoint.
 *
 * The service is the only thing that reads pixels and text; this client never
 * interprets a candidate as a prescription line. A failure is surfaced as 503
 * with the reason, never papered over with an empty success.
 */
@Injectable()
export class OcrClient {
  private readonly logger = new Logger(OcrClient.name);

  get baseUrl(): string {
    return appConfig.optimizationServiceUrl.replace(/\/+$/, '');
  }

  async extract(
    bytes: Buffer,
    file: { originalname: string; mimetype: string },
    vocabulary: OcrVocabularyEntry[],
  ): Promise<OcrResult> {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(bytes)], { type: file.mimetype }), file.originalname || 'prescription');
    if (vocabulary.length > 0) form.append('vocabulary', JSON.stringify(vocabulary));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), appConfig.ocrTimeoutMs);
    try {
      const res = await fetch(`${this.baseUrl}/ocr`, {
        method: 'POST',
        body: form,
        signal: controller.signal,
        headers: { accept: 'application/json' },
      });
      const bodyText = await res.text();

      if (res.status === 413) throw new BadRequestException('The image is larger than the OCR service accepts');
      if (res.status === 415) {
        throw new BadRequestException('The OCR service only accepts a JPEG, a non-animated PNG or a PDF');
      }
      if (res.status === 422) throw new BadRequestException('The OCR service could not read that file');
      if (res.status === 503) {
        throw new ServiceUnavailableException(
          'The OCR service is busy or its engine is unavailable. Enter the medicines manually and try again later.',
        );
      }
      if (!res.ok) {
        this.logger.error(`OCR service returned ${res.status}: ${bodyText.slice(0, 400)}`);
        throw new ServiceUnavailableException(`The OCR service returned HTTP ${res.status}. No suggestions were produced.`);
      }

      let parsed: OcrResult;
      try {
        parsed = JSON.parse(bodyText) as OcrResult;
      } catch {
        throw new ServiceUnavailableException('The OCR service returned a malformed response');
      }
      if (!parsed || typeof parsed.duplicateHash !== 'string' || !parsed.quality) {
        throw new ServiceUnavailableException('The OCR service returned an unexpected response');
      }
      return parsed;
    } catch (error) {
      if (error instanceof BadRequestException || error instanceof ServiceUnavailableException) throw error;
      if (error instanceof Error && error.name === 'AbortError') {
        throw new ServiceUnavailableException(
          `The OCR service did not answer within ${appConfig.ocrTimeoutMs} ms. Enter the medicines manually.`,
        );
      }
      this.logger.error(
        `OCR service unreachable at ${this.baseUrl}: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException(
        `The OCR service is unreachable at ${this.baseUrl}. Start it with docker compose or uvicorn in optimization-service/.`,
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
