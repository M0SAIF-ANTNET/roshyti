import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { PASSWORD_MESSAGE, PASSWORD_RULE } from './register.dto';

export class RequestPasswordResetDto {
  @ApiProperty({ example: 'patient@roshyti.demo', description: 'Email address or Egyptian mobile number' })
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  identifier!: string;
}

export class ConfirmPasswordResetDto {
  @ApiProperty({ example: 'patient@roshyti.demo' })
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  identifier!: string;

  @ApiProperty({ example: '123456', description: '6-digit code delivered to the account' })
  @Matches(/^\d{6}$/, { message: 'Code must be 6 digits' })
  code!: string;

  @ApiProperty({ example: 'NewPassword@123' })
  @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE })
  newPassword!: string;
}
