import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { DosageForm, IdentifierType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class MedicineIdentifierDto {
  @ApiProperty({ enum: IdentifierType })
  @IsEnum(IdentifierType)
  type!: IdentifierType;

  @ApiProperty({ example: '6221039010023' })
  @IsString()
  @Length(3, 64)
  value!: string;
}

export class CreateMedicineDto {
  @ApiProperty({ example: 'Paracetamol' })
  @IsString()
  @Length(2, 120)
  genericName!: string;

  @ApiProperty({ example: 'Panadol' })
  @IsString()
  @Length(1, 120)
  brandName!: string;

  @ApiProperty({ example: 'Paracetamol' })
  @IsString()
  @Length(2, 160)
  activeIngredient!: string;

  @ApiProperty({ example: '500 mg' })
  @IsString()
  @Length(1, 60)
  strength!: string;

  @ApiProperty({ enum: DosageForm })
  @IsEnum(DosageForm)
  dosageForm!: DosageForm;

  @ApiProperty({ example: '20 tablets' })
  @IsString()
  @Length(1, 60)
  packSize!: string;

  @ApiProperty({ example: 'GSK' })
  @IsString()
  @Length(1, 120)
  manufacturer!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  requiresPrescription?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isControlled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(600)
  description?: string;

  @ApiPropertyOptional({ type: [MedicineIdentifierDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MedicineIdentifierDto)
  identifiers?: MedicineIdentifierDto[];
}

export class UpdateMedicineDto extends PartialType(CreateMedicineDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class MedicineSearchQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Free text over brand, generic name, ingredient, manufacturer or identifier' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @ApiPropertyOptional({ enum: DosageForm })
  @IsOptional()
  @IsEnum(DosageForm)
  dosageForm?: DosageForm;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (value === 'true' || value === true ? true : value === 'false' || value === false ? false : value))
  @IsBoolean()
  requiresPrescription?: boolean;
}
