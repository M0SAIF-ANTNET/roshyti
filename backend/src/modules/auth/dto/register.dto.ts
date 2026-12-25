import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { EGYPT_PHONE_REGEX } from '../../../common/utils/phone';

export const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/;
export const PASSWORD_MESSAGE =
  'Password must be 8-72 characters and contain at least one letter and one number';

export class RegisterPatientDto {
  @ApiProperty({ example: 'patient@roshyti.demo' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: '01012345678', description: 'Egyptian mobile number' })
  @Matches(EGYPT_PHONE_REGEX, { message: 'Phone must be a valid Egyptian mobile number' })
  phone!: string;

  @ApiProperty({ example: 'Patient@123', minLength: 8 })
  @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE })
  password!: string;

  @ApiProperty({ example: 'منى عبد الرحمن' })
  @IsString()
  @Length(2, 120)
  fullName!: string;
}

/** A courier signs up with the same four fields; only the role differs. */
export class RegisterCourierDto extends RegisterPatientDto {}

export class RegisterPharmacyDto extends RegisterPatientDto {
  @ApiProperty({ example: 'صيدلية النور' })
  @IsString()
  @Length(2, 160)
  pharmacyName!: string;

  @ApiProperty({ example: 'EG-PH-2026-0001' })
  @IsString()
  @Length(3, 60)
  licenseNumber!: string;

  @ApiProperty({ example: 'شارع التحرير 12' })
  @IsString()
  @Length(5, 240)
  addressLine!: string;

  @ApiProperty({ example: 'الدقي' })
  @IsString()
  district!: string;

  @ApiProperty({ example: 'الجيزة' })
  @IsString()
  city!: string;

  @ApiProperty({ example: 'الجيزة' })
  @IsString()
  governorate!: string;

  @ApiProperty({ example: 30.0381 })
  @Type(() => Number)
  @IsLatitude()
  latitude!: number;

  @ApiProperty({ example: 31.2122 })
  @Type(() => Number)
  @IsLongitude()
  longitude!: number;

  @ApiPropertyOptional({ example: 25 })
  @IsOptional()
  @Type(() => Number)
  deliveryFee?: number;

  @ApiPropertyOptional({ example: 8 })
  @IsOptional()
  @Type(() => Number)
  deliveryRadiusKm?: number;
}

export class RegisterDoctorDto extends RegisterPatientDto {
  @ApiProperty({ example: 'EG-MD-2026-0001', description: 'Medical licence number; must be unique' })
  @IsString()
  @Length(3, 60)
  licenseNumber!: string;

  @ApiProperty({ example: 'باطنة' })
  @IsString()
  @Length(2, 120)
  specialty!: string;

  @ApiProperty({ example: 'عيادة النيل' })
  @IsString()
  @Length(2, 160)
  clinicName!: string;

  @ApiProperty({ example: 'شارع التحرير 12، الدقي' })
  @IsString()
  @Length(5, 240)
  clinicAddress!: string;

  @ApiPropertyOptional({ example: 30.0381, description: 'Clinic latitude; defaults to central Giza' })
  @IsOptional()
  @Type(() => Number)
  @IsLatitude()
  latitude?: number;

  @ApiPropertyOptional({ example: 31.2122, description: 'Clinic longitude; defaults to central Giza' })
  @IsOptional()
  @Type(() => Number)
  @IsLongitude()
  longitude?: number;
}
