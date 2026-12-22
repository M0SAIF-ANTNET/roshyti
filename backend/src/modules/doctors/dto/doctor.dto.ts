import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { EGYPT_PHONE_REGEX } from '../../../common/utils/phone';

export class DoctorPrescriptionItemDto {
  @ApiProperty({ format: 'uuid', description: 'Catalogue medicine' })
  @IsUUID()
  medicineId!: string;

  @ApiProperty({ example: 2 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(99)
  quantity!: number;

  @ApiPropertyOptional({ example: 'قرص كل 12 ساعة' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  dosage?: string;

  @ApiPropertyOptional({ example: 'بعد الأكل لمدة 7 أيام' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  instructions?: string;
}

export class CreateElectronicPrescriptionDto {
  @ApiPropertyOptional({ example: '01012345678', description: 'Patient mobile number, when the doctor knows it' })
  @IsOptional()
  @Matches(EGYPT_PHONE_REGEX, { message: 'Phone must be a valid Egyptian mobile number' })
  patientPhone?: string;

  @ApiPropertyOptional({ example: 'patient@roshyti.demo', description: 'Patient email, when the doctor knows it' })
  @IsOptional()
  @IsEmail()
  patientEmail?: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Issue a claim code instead of naming the patient; the patient redeems it in their account',
  })
  @IsOptional()
  @IsBoolean()
  issueClaimCode?: boolean;

  @ApiPropertyOptional({ example: '2026-12-22' })
  @IsOptional()
  @IsDateString()
  issuedAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(600)
  notes?: string;

  @ApiProperty({ type: [DoctorPrescriptionItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => DoctorPrescriptionItemDto)
  items!: DoctorPrescriptionItemDto[];
}

export class ClaimPrescriptionDto {
  @ApiProperty({ example: 'CLM-7K4P-9Q2M' })
  @IsString()
  @Length(8, 24)
  code!: string;
}

export class DoctorPrescriptionListQueryDto extends PaginationQueryDto {}

export class AdminDoctorQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'] })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ description: 'Name, licence number, specialty or clinic' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;
}

export class DoctorDecisionDto {
  @ApiPropertyOptional({ example: 'Licence could not be verified with the medical syndicate' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}
