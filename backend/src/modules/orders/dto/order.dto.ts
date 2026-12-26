import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AllocationStatus, FulfillmentMethod, OrderStatus, PaymentMethod } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class CreateOrderDto {
  @ApiProperty({ format: 'uuid', description: 'A fulfillment plan returned by the optimizer' })
  @IsUUID()
  planId!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Defaults to the address used for the optimization request' })
  @IsOptional()
  @IsUUID()
  addressId?: string;

  @ApiProperty({ enum: PaymentMethod, default: PaymentMethod.CASH_ON_DELIVERY })
  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class StoreOrderItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  medicineId!: string;

  @ApiProperty({ example: 1, minimum: 1, maximum: 99 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(99)
  quantity!: number;
}

/**
 * An order placed from one pharmacy's public store page: no optimizer, no plan,
 * one pharmacy and the lines the patient picked there.
 */
export class CreateStoreOrderDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  pharmacyId!: string;

  @ApiProperty({ type: [StoreOrderItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => StoreOrderItemDto)
  items!: StoreOrderItemDto[];

  @ApiProperty({ enum: FulfillmentMethod })
  @IsEnum(FulfillmentMethod)
  fulfillmentMethod!: FulfillmentMethod;

  @ApiPropertyOptional({ format: 'uuid', description: 'Required when the order is delivered' })
  @IsOptional()
  @IsUUID()
  addressId?: string;

  @ApiProperty({ enum: PaymentMethod, default: PaymentMethod.CASH_ON_DELIVERY })
  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class OrderListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: OrderStatus })
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;
}

export class CancelOrderDto {
  @ApiPropertyOptional({ example: 'غيّرت رأيي' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class PharmacyOrderListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: OrderStatus })
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  /** Filter by what this pharmacy's own allocation is doing, which is what the portal lists. */
  @ApiPropertyOptional({ enum: AllocationStatus })
  @IsOptional()
  @IsEnum(AllocationStatus)
  allocationStatus?: AllocationStatus;
}

export class RejectAllocationDto {
  @ApiProperty({ example: 'الكمية غير متوفرة فعلياً' })
  @IsString()
  @MaxLength(300)
  reason!: string;
}

export class CheckPrescriptionDto {
  @ApiPropertyOptional({ example: 'طابقت الوصفة الورقية مع الأصل' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class UpdatePharmacyOrderStatusDto {
  @ApiProperty({
    enum: [OrderStatus.PROCESSING, OrderStatus.READY_FOR_PICKUP, OrderStatus.OUT_FOR_DELIVERY, OrderStatus.COMPLETED],
  })
  @IsEnum(OrderStatus)
  status!: OrderStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}
