import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthenticatedUser } from '../../common/types';
import { PaymentsService } from './payments.service';

@ApiTags('payments')
@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Public()
  @Get('payments/config')
  // Modes and the transfer details: the same for everyone, and read on every
  // checkout. Five minutes at the CDN costs nothing and saves the invocation.
  @Header('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600')
  @ApiOperation({ summary: 'Which payment modes the platform currently offers (test or live)' })
  config() {
    return this.payments.config();
  }

  @ApiBearerAuth()
  @Roles(RoleName.PATIENT)
  @Post('orders/:id/payment/start')
  @ApiOperation({ summary: 'Start a hosted card or wallet checkout for an unpaid order' })
  start(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.payments.startCheckout(user.id, id);
  }

  @ApiBearerAuth()
  @Roles(RoleName.PATIENT)
  @Post('orders/:id/payment/proof')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiOperation({ summary: 'Attach a transfer screenshot to a manual transfer order' })
  uploadProof(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('Attach the transfer screenshot');
    if (!file.mimetype.startsWith('image/')) throw new BadRequestException('The screenshot must be an image');
    return this.payments.submitTransferProof(user.id, id, file);
  }

  @ApiBearerAuth()
  @Get('payments/:id/proof')
  @ApiOperation({ summary: 'The transfer screenshot, for its patient, its pharmacy or an admin' })
  async proof(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Res() response: Response,
  ) {
    const file = await this.payments.proofFor({ id: user.id, role: user.role }, id);
    response.setHeader('Content-Type', file.mimeType);
    response.setHeader('Cache-Control', 'private, max-age=60');
    response.setHeader('Content-Disposition', `inline; filename="${file.filename.replace(/[^a-zA-Z0-9._-]/g, '_')}"`);
    response.send(file.data);
  }

  @ApiBearerAuth()
  @Roles(RoleName.PHARMACY)
  @Post('pharmacy/orders/:id/payment/confirm')
  @ApiOperation({ summary: 'The pharmacy confirms the transfer arrived' })
  confirmTransfer(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.payments.confirmTransfer(user.id, id);
  }

  @ApiBearerAuth()
  @Roles(RoleName.PHARMACY)
  @Post('pharmacy/orders/:id/payment/reject')
  @ApiOperation({ summary: 'The pharmacy says the transfer did not arrive' })
  rejectTransfer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: { reason?: string },
  ) {
    const reason = (body?.reason ?? '').trim();
    if (reason.length < 3) throw new BadRequestException('Say why the transfer was not confirmed');
    return this.payments.rejectTransfer(user.id, id, reason);
  }

  @Public()
  @Post('payments/paymob/callback')
  @ApiOperation({ summary: 'Paymob transaction callback (HMAC verified)' })
  callback(@Body() body: Record<string, unknown>, @Query('hmac') hmac?: string) {
    return this.payments.handleCallback(body, hmac);
  }

  @Public()
  @Get('payments/paymob/callback')
  @ApiOperation({ summary: 'Paymob browser redirect (HMAC verified)' })
  redirect(@Query() query: Record<string, string>) {
    return this.payments.handleCallback(query, query.hmac);
  }
}
