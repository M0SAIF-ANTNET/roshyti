import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OrderStatus, PaymentMethod } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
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
