import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'patient@roshyti.demo', description: 'Email address or Egyptian mobile number' })
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  identifier!: string;

  @ApiProperty({ example: 'Patient@123' })
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password!: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @MinLength(20)
  refreshToken!: string;
}
