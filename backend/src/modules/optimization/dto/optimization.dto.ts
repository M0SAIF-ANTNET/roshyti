import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FulfillmentMethod, OptimizationPriority } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class DirectBasketItemDto {
  @ApiProperty({ format: 'uuid', description: 'Catalogue medicine' })
  @IsUUID()
  medicineId!: string;

  @ApiProperty({ example: 2 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(99)
  quantity!: number;
}

export class CreateOptimizationRequestDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'A confirmed prescription. Omit it and send items to buy over-the-counter medicines instead.',
  })
  @IsOptional()
  @IsUUID()
  prescriptionId?: string;

  @ApiPropertyOptional({
    type: [DirectBasketItemDto],
    description: 'Direct purchase basket. Every medicine must be over-the-counter; prescription-only items are refused.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => DirectBasketItemDto)
  items?: DirectBasketItemDto[];

  @ApiPropertyOptional({ format: 'uuid', description: 'Defaults to the customer default address' })
  @IsOptional()
  @IsUUID()
  addressId?: string;

  @ApiProperty({ enum: FulfillmentMethod })
  @IsEnum(FulfillmentMethod)
  fulfillmentMethod!: FulfillmentMethod;

  @ApiPropertyOptional({ example: 120, description: 'Maximum acceptable delivery time in minutes' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(15)
  @Max(1440)
  maxDeliveryMinutes?: number;

  @ApiPropertyOptional({ enum: OptimizationPriority, default: OptimizationPriority.LOWEST_COST })
  @IsOptional()
  @IsEnum(OptimizationPriority)
  priority?: OptimizationPriority;
}
