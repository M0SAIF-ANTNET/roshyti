import { Body, Controller, Get, HttpCode, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { clientMeta } from '../../common/utils/request-meta';
import { AuthenticatedUser } from '../../common/types';
import { AuthService } from './auth.service';
import { LoginDto, RefreshTokenDto } from './dto/login.dto';
import { ConfirmPasswordResetDto, RequestPasswordResetDto } from './dto/password-reset.dto';
import { RegisterCourierDto, RegisterDoctorDto, RegisterPatientDto, RegisterPharmacyDto } from './dto/register.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register')
  @ApiOperation({ summary: 'Register a patient account' })
  @ApiResponse({ status: 201, description: 'Account created, tokens issued' })
  register(@Body() dto: RegisterPatientDto, @Req() req: Request) {
    return this.auth.registerPatient(dto, clientMeta(req));
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register/pharmacy')
  @ApiOperation({ summary: 'Register a pharmacy owner account; the pharmacy starts PENDING until an admin approves it' })
  registerPharmacy(@Body() dto: RegisterPharmacyDto, @Req() req: Request) {
    return this.auth.registerPharmacy(dto, clientMeta(req));
  }


  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register/doctor')
  @ApiOperation({
    summary: 'Register a doctor account; it stays PENDING and cannot sign prescriptions until an administrator approves it',
  })
  registerDoctor(@Body() dto: RegisterDoctorDto, @Req() req: Request) {
    return this.auth.registerDoctor(dto, clientMeta(req));
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register/courier')
  @ApiOperation({ summary: 'Register a courier account; it is active immediately and can take deliveries' })
  @ApiResponse({ status: 201, description: 'Account created, tokens issued' })
  registerCourier(@Body() dto: RegisterCourierDto, @Req() req: Request) {
    return this.auth.registerCourier(dto, clientMeta(req));
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Sign in with email or Egyptian mobile number' })
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.auth.login(dto, clientMeta(req));
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({ summary: 'Rotate a refresh token and issue a new access token' })
  refresh(@Body() dto: RefreshTokenDto, @Req() req: Request) {
    return this.auth.refresh(dto.refreshToken, clientMeta(req));
  }

  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(200)
  @ApiOperation({ summary: 'Revoke the supplied refresh token' })
  logout(@Body() dto: RefreshTokenDto, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.auth.logout(dto.refreshToken, user.id, clientMeta(req));
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('password-reset/request')
  @HttpCode(200)
  @ApiOperation({ summary: 'Create a password reset code (dev mode returns the code in the response)' })
  requestReset(@Body() dto: RequestPasswordResetDto, @Req() req: Request) {
    return this.auth.requestPasswordReset(dto, clientMeta(req));
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('password-reset/confirm')
  @HttpCode(200)
  @ApiOperation({ summary: 'Set a new password using the reset code' })
  confirmReset(@Body() dto: ConfirmPasswordResetDto, @Req() req: Request) {
    return this.auth.confirmPasswordReset(dto, clientMeta(req));
  }

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'Current authenticated user' })
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.auth.me(user.id);
  }
}
