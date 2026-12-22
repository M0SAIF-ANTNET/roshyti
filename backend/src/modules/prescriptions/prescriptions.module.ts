import { Module } from '@nestjs/common';
import { PrescriptionCoverageService } from './prescription-coverage.service';
import { PrescriptionFilesService } from './prescription-files.service';
import { PrescriptionOcrService } from './prescription-ocr.service';
import { PrescriptionVerificationController } from './prescription-verification.controller';
import { PrescriptionVerificationService } from './prescription-verification.service';
import { PrescriptionsController } from './prescriptions.controller';
import { PrescriptionsService } from './prescriptions.service';
import { OcrClient } from './ocr-client.service';

@Module({
  controllers: [PrescriptionsController, PrescriptionVerificationController],
  providers: [
    PrescriptionsService,
    PrescriptionFilesService,
    PrescriptionVerificationService,
    PrescriptionCoverageService,
    PrescriptionOcrService,
    OcrClient,
  ],
  exports: [PrescriptionsService, PrescriptionFilesService, PrescriptionVerificationService, PrescriptionCoverageService],
})
export class PrescriptionsModule {}
