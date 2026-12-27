import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class CreateInventoryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  medicineId!: string;

  @ApiProperty({ example: 40 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  quantity!: number;

  @ApiProperty({ example: 47.5, description: 'Selling price in EGP' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price!: number;

  @ApiPropertyOptional({ example: 'BATCH-2026-04' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  batchNumber?: string;

  @ApiPropertyOptional({ example: '2027-04-30' })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

export class UpdateInventoryDto extends PartialType(CreateInventoryDto) {}

export class InventoryListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Filter by medicine name' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @ApiPropertyOptional({ description: 'Only rows with 5 or fewer units on hand' })
  @IsOptional()
  // Reads the raw query value: implicit conversion turns the string 'false'
  // into true, which silently filtered every list to low stock.
  @Transform(({ obj, key }) => {
    const raw = (obj as Record<string, unknown>)[key];
    if (typeof raw === 'boolean') return raw;
    if (typeof raw === 'string') return raw.toLowerCase() === 'true';
    return raw;
  })
  @IsBoolean()
  lowStock?: boolean;
}

export class ImportInventoryCsvDto {
  @ApiProperty({
    description:
      'CSV text. Header row required. Columns: medicineId or brandName, quantity, price, optional batchNumber and expiresAt.',
    example: 'brandName,quantity,price\nPanadol,40,47.50\nAugmentin,12,96.00',
  })
  @IsString()
  @Length(5, 500000)
  csv!: string;
}
