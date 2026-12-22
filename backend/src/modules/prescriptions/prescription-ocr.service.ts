import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrescriptionStatus, Prisma } from '@prisma/client';
import { promises as fs } from 'node:fs';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../../common/types';
import { PrescriptionFilesService } from './prescription-files.service';
import { OcrClient, OcrVocabularyEntry } from './ocr-client.service';

const MAX_VOCABULARY = 5000;
const MAX_ALIASES = 8;

/**
 * Prescription photo/PDF analysis.
 *
 * Three rules hold no matter what the OCR service returns:
 *  1. nothing here creates, edits or confirms a prescription item;
 *  2. a suggestion is a search hit, never proof that the document is genuine;
 *  3. unusable quality returns the problem codes and no suggestions at all.
 */
@Injectable()
export class PrescriptionOcrService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly client: OcrClient,
    private readonly files: PrescriptionFilesService,
  ) {}

  async analyze(user: AuthenticatedUser, prescriptionId: string, file: Express.Multer.File) {
    const prescription = await this.prisma.prescription.findFirst({
      where: { id: prescriptionId, patientId: user.id },
      select: { id: true, status: true, origin: true, patientId: true },
    });
    if (!prescription) throw new NotFoundException('Prescription not found');
    if (
      prescription.status === PrescriptionStatus.CANCELLED ||
      prescription.status === PrescriptionStatus.FULFILLED
    ) {
      throw new ConflictException(`Cannot analyse a document for a ${prescription.status} prescription`);
    }

    // The bytes are read before the file is moved into private storage, so the
    // original stays available for the pharmacist who has to check it.
    const bytes = await fs.readFile(file.path);
    const stored = (await this.files.store(prescriptionId, user.id, file)) as { id: string };

    const vocabulary = await this.vocabulary();
    const result = await this.client.extract(bytes, file, vocabulary);

    const catalogueIds = [...new Set(result.candidates.map((candidate) => String(candidate.catalogueId)))];
    const medicines = await this.prisma.medicine.findMany({
      where: { id: { in: catalogueIds } },
      select: {
        id: true,
        brandName: true,
        genericName: true,
        strength: true,
        packSize: true,
        requiresPrescription: true,
      },
    });
    const medicineById = new Map(medicines.map((medicine) => [medicine.id, medicine]));

    // The same photo uploaded twice by the same patient is detectable, whether
    // it is the same prescription or a different one.
    const previous = await this.prisma.prescriptionOcrExtraction.findFirst({
      where: {
        patientId: prescription.patientId,
        duplicateHash: result.duplicateHash,
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true, createdAt: true, prescriptionId: true },
    });

    const extraction = await this.prisma.prescriptionOcrExtraction.create({
      data: {
        prescriptionId,
        patientId: prescription.patientId,
        uploadedById: user.id,
        fileId: stored.id,
        duplicateHash: result.duplicateHash,
        rawText: result.text.slice(0, 20_000),
        quality: result.quality as unknown as Prisma.InputJsonValue,
        tokens: result.tokens.slice(0, 2000) as unknown as Prisma.InputJsonValue,
        candidates: result.candidates as unknown as Prisma.InputJsonValue,
        warnings: result.warnings,
        usable: result.quality.isUsable,
        duplicateOfId: previous?.id ?? null,
      },
    });

    // A patient-entered prescription whose source document has now been scanned
    // is recorded as SCANNED. An ELECTRONIC prescription keeps its origin.
    if (prescription.origin === 'MANUAL') {
      await this.prisma.prescription.update({ where: { id: prescriptionId }, data: { origin: 'SCANNED' } });
    }

    const suggestions = result.quality.isUsable
      ? result.candidates.map((candidate) => {
          const medicine = medicineById.get(String(candidate.catalogueId));
          return {
            catalogueId: String(candidate.catalogueId),
            medicine: medicine ?? null,
            text: candidate.text,
            normalized: candidate.normalized,
            confidence: candidate.confidence,
            score: candidate.score,
            tokenIndices: candidate.tokenIndices,
          };
        })
      : [];

    return {
      extractionId: extraction.id,
      prescriptionId,
      fileId: stored.id,
      usable: result.quality.isUsable,
      quality: result.quality,
      problems: result.quality.problems,
      duplicate: {
        hash: result.duplicateHash,
        seenBefore: Boolean(previous),
        firstSeenAt: previous?.createdAt ?? null,
        previousExtractionId: previous?.id ?? null,
        previousPrescriptionId: previous?.prescriptionId ?? null,
        note: 'Duplicate detection compares this patient\'s own uploads. It is a review signal, not a dispensing decision.',
      },
      suggestions,
      suggestionCount: suggestions.length,
      warnings: result.warnings,
      manualEntryRecommended:
        result.warnings.includes('manual_entry_recommended') || suggestions.length === 0,
      rawText: result.text,
      requiresPharmacistConfirmation: true,
      authenticity:
        'These are search suggestions from an OCR pass. Nothing here proves the prescription is authentic or that it was written by the doctor named on it. A pharmacist confirms the original document before anything is dispensed.',
      next: 'Confirm each suggestion yourself with POST /api/prescriptions/:id/items, or type the medicines manually. Nothing was added for you.',
    };
  }

  /** Catalogue names and aliases the OCR matcher compares against. */
  private async vocabulary(): Promise<OcrVocabularyEntry[]> {
    const medicines = await this.prisma.medicine.findMany({
      where: { isActive: true },
      orderBy: { brandName: 'asc' },
      take: MAX_VOCABULARY,
      select: { id: true, brandName: true, genericName: true, activeIngredient: true },
    });
    return medicines.map((medicine) => {
      // The catalogue brand carries a house prefix and a strength suffix
      // ("روشيتي-أتورفاستاتين 20 mg"), while a prescription is usually written
      // with just the medicine name. The cleaned core is what the OCR matcher
      // actually sees on the page, so it goes in as an alias.
      const core = medicine.brandName
        .replace(/^\s*روشيتي\s*[-–—]?\s*/, '')
        .replace(/\s*\d+(\.\d+)?\s*(mg|ml|g|mcg|iu|%)\b.*$/i, '')
        .trim();
      const aliases = [medicine.genericName, medicine.activeIngredient, core]
        .map((value) => (value ?? '').trim())
        .filter((value, index, all) => value.length > 0 && all.indexOf(value) === index)
        .slice(0, MAX_ALIASES);
      return { id: medicine.id, name: medicine.brandName, aliases };
    });
  }
}
