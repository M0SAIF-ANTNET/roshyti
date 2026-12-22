import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PharmacyStatus, UserStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class AdminUserQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['PATIENT', 'PHARMACY', 'ADMIN'] })
  @IsOptional()
  @IsString()
  role?: string;

  @ApiPropertyOptional({ enum: UserStatus })
  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;

  @ApiPropertyOptional({ description: 'Name, email or phone' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;
}

export class AdminUpdateUserDto {
  @ApiPropertyOptional({ enum: UserStatus })
  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 120)
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class AdminPharmacyQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: PharmacyStatus })
  @IsOptional()
  @IsEnum(PharmacyStatus)
  status?: PharmacyStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;
}

export class SuspendPharmacyDto {
  @ApiProperty({ example: 'شكاوى متكررة من عدم توفر الأدوية' })
  @IsString()
  @MaxLength(300)
  reason!: string;
}

export class AdminOrderQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ description: 'Order number fragment' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  q?: string;
}

export class AdminInventoryQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ description: 'Pass true for rows with five or fewer units' })
  @IsOptional()
  @IsString()
  lowStock?: string;
}

export class AuditLogQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  entityType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  action?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  actorUserId?: string;
}

export class ConfigUpsertDto {
  @ApiProperty({ example: 'cancellationWindowMinutes' })
  @IsString()
  @Length(2, 80)
  key!: string;

  @ApiProperty({ example: 30, description: 'Any JSON scalar, array or object' })
  @IsOptional()
  value!: unknown;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;
}
