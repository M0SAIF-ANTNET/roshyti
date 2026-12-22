import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { PrescriptionVerificationService } from './prescription-verification.service';

/**
 * Anonymous by design: a pharmacy has to be able to check a code without an
 * account. It is throttled, and the answer is limited to what a pharmacy needs.
 */
@ApiTags('prescriptions')
@Controller('prescriptions/verify')
export class PrescriptionVerificationController {
  constructor(private readonly verification: PrescriptionVerificationService) {}

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get(':code')
  @ApiOperation({
    summary: 'Check an electronic prescription by its verification code',
    description:
      'Returns whether the code is valid, the signing doctor, the issue date, the item count and whether it has been dispensed. ' +
      'It never returns the patient, the medicines or the dosage.',
  })
  verify(@Param('code') code: string) {
    return this.verification.verifyByCode(code);
  }
}
