import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthenticatedUser } from '../../common/types';
import { DoctorsService } from './doctors.service';
import { CreateElectronicPrescriptionDto, DoctorPrescriptionListQueryDto } from './dto/doctor.dto';

@ApiTags('doctor')
@ApiBearerAuth()
@Roles(RoleName.DOCTOR)
@Controller('doctor')
export class DoctorsController {
  constructor(private readonly doctors: DoctorsService) {}

  @Get('profile')
  @ApiOperation({ summary: 'My doctor profile and approval state' })
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.doctors.me(user.id);
  }

  @Post('prescriptions')
  @ApiOperation({
    summary: 'Issue and sign an electronic prescription',
    description:
      'Either name the patient (patientPhone or patientEmail) or set issueClaimCode for a short code the patient redeems. ' +
      'The clinical content is signed server-side with HMAC-SHA256 and gets a short verification code.',
  })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateElectronicPrescriptionDto) {
    return this.doctors.createPrescription(user, dto);
  }

  @Get('prescriptions')
  @ApiOperation({ summary: 'Prescriptions I issued' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: DoctorPrescriptionListQueryDto) {
    return this.doctors.listPrescriptions(user, query);
  }

  @Get('prescriptions/:id')
  @ApiOperation({ summary: 'One prescription I issued, with pharmacist checks' })
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.doctors.getPrescription(user, id);
  }
}
