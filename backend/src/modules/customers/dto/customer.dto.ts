import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { EGYPT_PHONE_REGEX } from '../../../common/utils/phone';

export class UpdateCustomerProfileDto {
  @ApiPropertyOptional({ example: 'منى عبد الرحمن' })
  @IsOptional()
  @IsString()
  @Length(2, 120)
  fullName?: string;

  @ApiPropertyOptional({ example: '1994-04-18' })
  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @ApiPropertyOptional({ enum: ['male', 'female', 'unspecified'] })
  @IsOptional()
  @IsIn(['male', 'female', 'unspecified'])
  gender?: string;
}

export class CreateAddressDto {
  @ApiProperty({ example: 'المنزل' })
  @IsString()
  @Length(1, 60)
  label!: string;

  @ApiProperty({ example: 'منى عبد الرحمن' })
  @IsString()
  @Length(2, 120)
  recipientName!: string;

  @ApiProperty({ example: '01012345678' })
  @Matches(EGYPT_PHONE_REGEX, { message: 'Phone must be a valid Egyptian mobile number' })
  phone!: string;

  @ApiProperty({ example: 'شارع التحرير 12، الدور الثالث' })
  @IsString()
  @Length(5, 240)
  line1!: string;

  @ApiPropertyOptional({ example: 'أمام صيدلية العزبي' })
  @IsOptional()
  @IsString()
  @MaxLength(240)
  line2?: string;

  @ApiPropertyOptional({ example: 'الدقي' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  district?: string;

  @ApiProperty({ example: 'الجيزة' })
  @IsString()
  @Length(2, 120)
  city!: string;

  @ApiProperty({ example: 'الجيزة' })
  @IsString()
  @Length(2, 120)
  governorate!: string;

  @ApiPropertyOptional({ example: '12611' })
  @IsOptional()
  @IsString()
  @MaxLength(12)
  postalCode?: string;

  @ApiProperty({ example: 30.0381 })
  @Type(() => Number)
  @IsLatitude()
  latitude!: number;

  @ApiProperty({ example: 31.2122 })
  @Type(() => Number)
  @IsLongitude()
  longitude!: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class UpdateAddressDto extends PartialType(CreateAddressDto) {}
