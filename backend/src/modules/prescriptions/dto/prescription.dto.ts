import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { DosageForm } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class PrescriptionItemInputDto {
  @ApiProperty({ example: 'Panadol 500 mg' })
  @IsString()
  @Length(2, 160)
  rawName!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Catalog medicine matched by the patient' })
  @IsOptional()
  @IsUUID()
  medicineId?: string;

  @ApiPropertyOptional({ example: '500 mg' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  strength?: string;

  @ApiPropertyOptional({ enum: DosageForm })
  @IsOptional()
  @IsEnum(DosageForm)
  dosageForm?: DosageForm;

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

  @ApiPropertyOptional({ example: 'مرتين يومياً بعد الأكل' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class CreatePrescriptionDto {
  @ApiPropertyOptional({ example: 'د. أحمد سمير' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  doctorName?: string;

  @ApiPropertyOptional({ example: '2026-12-20' })
  @IsOptional()
  @IsDateString()
  issuedAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(600)
  notes?: string;

  @ApiProperty({ type: [PrescriptionItemInputDto], description: 'Manual entry: OCR is not part of V1' })
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => PrescriptionItemInputDto)
  items!: PrescriptionItemInputDto[];
}

export class UpdatePrescriptionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  doctorName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  issuedAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(600)
  notes?: string;
}

export class UpdatePrescriptionItemDto extends PartialType(PrescriptionItemInputDto) {}

export class PrescriptionListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['DRAFT', 'CONFIRMED', 'OPTIMIZING', 'OPTIMIZED', 'ORDERED', 'FULFILLED', 'CANCELLED'] })
  @IsOptional()
  @IsString()
  status?: string;
}
